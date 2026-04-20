"""
Forecast routes for DOOH Planning Tool
"""
from fastapi import APIRouter, Depends
from typing import Optional
from datetime import datetime, timezone, timedelta

from core.database import db
from core.auth import get_current_user

router = APIRouter(prefix="/forecast", tags=["Forecast"])


@router.get("/filter-options")
async def get_forecast_filter_options(
    country_id: Optional[str] = None,
    state: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get cascading filter options for forecast page"""
    store_query = {}
    if country_id:
        store_query["country_id"] = country_id
    if state:
        store_query["state"] = state
    
    stores = await db.stores.find(store_query, {"_id": 0, "country_id": 1, "state": 1, "city": 1, "network": 1}).to_list(10000)
    
    countries = await db.countries.find({}, {"_id": 0}).to_list(100)
    states = sorted(list(set(s.get("state", "") for s in stores if s.get("state"))))
    cities = sorted(list(set(s.get("city", "") for s in stores if s.get("city"))))
    networks = sorted(list(set(s.get("network", "TV Department") for s in stores if s.get("network"))))
    
    return {
        "countries": [{"id": c["id"], "name": c["name"]} for c in countries],
        "states": states,
        "cities": cities,
        "networks": networks
    }


@router.get("/summary")
async def get_forecast_summary(
    country_id: Optional[str] = None,
    state: Optional[str] = None,
    city: Optional[str] = None,
    store_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get forecast summary based on ACTUAL campaigns with status booked/reserved"""
    store_query = {}
    if country_id:
        store_query["country_id"] = country_id
    if state:
        store_query["state"] = state
    if city:
        store_query["city"] = {"$regex": city, "$options": "i"}
    if store_id:
        store_query["id"] = store_id
    
    stores = await db.stores.find(store_query, {"_id": 0}).to_list(10000)
    store_ids = [s["id"] for s in stores]
    
    if not store_ids:
        return {
            "total_inventory": 0, "booked_inventory": 0, "reserved_inventory": 0,
            "remaining_inventory": 0, "fill_rate": 0, "revenue_potential": 0, 
            "revenue_booked": 0, "stores_count": 0
        }
    
    total_weekly_impressions = sum(s.get("weekly_impressions", 0) for s in stores)
    
    cpm_settings = await db.cpm_settings.find_one({"country_id": country_id} if country_id else {}, {"_id": 0})
    base_cpm = cpm_settings.get("base_cpm_q1q3", cpm_settings.get("base_cpm_10s", 10.0)) if cpm_settings else 10.0
    
    campaign_query = {
        "status": {"$in": ["booked", "reserved", "confirmed"]},
        "is_archived": {"$ne": True}
    }
    
    campaigns = await db.campaigns.find(campaign_query, {"_id": 0, "id": 1, "status": 1, "start_date": 1, "end_date": 1}).to_list(10000)
    
    if start_date or end_date:
        filtered_campaigns = []
        for c in campaigns:
            c_start = c.get("start_date", "")
            c_end = c.get("end_date", "")
            if start_date and c_end < start_date:
                continue
            if end_date and c_start > end_date:
                continue
            filtered_campaigns.append(c)
        campaigns = filtered_campaigns
    
    campaign_ids = [c["id"] for c in campaigns]
    campaign_status_map = {c["id"]: c.get("status", "draft") for c in campaigns}
    
    booked_impressions = 0
    reserved_impressions = 0
    booked_revenue = 0
    reserved_revenue = 0
    
    if campaign_ids:
        line_items = await db.line_items.find({"campaign_id": {"$in": campaign_ids}}, {"_id": 0}).to_list(10000)
        
        for li in line_items:
            li_stores = set(li.get("selected_stores", []))
            if not li_stores or li_stores.intersection(set(store_ids)):
                status = campaign_status_map.get(li["campaign_id"], "draft")
                impressions = li.get("impressions", 0)
                revenue = li.get("gross_price", 0)
                
                if status == "booked":
                    booked_impressions += impressions
                    booked_revenue += revenue
                elif status in ["reserved", "confirmed"]:
                    reserved_impressions += impressions
                    reserved_revenue += revenue
    
    remaining = max(0, total_weekly_impressions - booked_impressions - reserved_impressions)
    fill_rate = ((booked_impressions + reserved_impressions) / total_weekly_impressions * 100) if total_weekly_impressions > 0 else 0
    revenue_potential = (remaining / 1000) * base_cpm
    
    return {
        "total_inventory": total_weekly_impressions,
        "booked_inventory": booked_impressions,
        "reserved_inventory": reserved_impressions,
        "remaining_inventory": remaining,
        "fill_rate": round(fill_rate, 1),
        "revenue_potential": round(revenue_potential, 2),
        "revenue_booked": round(booked_revenue, 2),
        "revenue_reserved": round(reserved_revenue, 2),
        "stores_count": len(stores)
    }


@router.get("/time-series")
async def get_forecast_time_series(country_id: Optional[str] = None, days: int = 30, user: dict = Depends(get_current_user)):
    """Get time series forecast based on ACTUAL campaign bookings"""
    data = []
    base_date = datetime.now(timezone.utc)
    
    campaign_query = {
        "status": {"$in": ["booked", "reserved", "confirmed"]},
        "is_archived": {"$ne": True}
    }
    if country_id:
        campaign_query["country_id"] = country_id
    
    campaigns = await db.campaigns.find(campaign_query, {"_id": 0, "id": 1}).to_list(10000)
    campaign_ids = [c["id"] for c in campaigns]
    
    line_items = []
    if campaign_ids:
        line_items = await db.line_items.find({"campaign_id": {"$in": campaign_ids}}, {"_id": 0}).to_list(10000)
    
    store_query = {"country_id": country_id} if country_id else {}
    stores = await db.stores.find(store_query, {"_id": 0}).to_list(10000)
    daily_inventory = sum(s.get("weekly_impressions", 0) for s in stores) / 7
    
    for i in range(days):
        date = base_date + timedelta(days=i)
        date_str = date.strftime("%Y-%m-%d")
        
        booked_for_date = 0
        for li in line_items:
            try:
                start = datetime.fromisoformat(li["start_date"].replace('Z', '+00:00') if 'Z' in li["start_date"] else li["start_date"])
                end = datetime.fromisoformat(li["end_date"].replace('Z', '+00:00') if 'Z' in li["end_date"] else li["end_date"])
                
                if start.date() <= date.date() <= end.date():
                    total_days = max(1, (end - start).days + 1)
                    daily_impressions = li.get("impressions", 0) / total_days
                    booked_for_date += daily_impressions
            except:
                continue
        
        total = int(daily_inventory)
        booked = int(booked_for_date)
        
        data.append({
            "date": date_str,
            "total": total,
            "booked": booked,
            "fill_rate": round(booked / total * 100, 1) if total > 0 else 0,
            "revenue": round(booked * 0.001 * 10, 2)
        })
    
    return data


@router.get("/heatmap")
async def get_forecast_heatmap(
    country_id: Optional[str] = None,
    state: Optional[str] = None,
    city: Optional[str] = None,
    network: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get heatmap data showing ACTUAL fill rate from reserved/booked campaigns"""
    query = {}
    if country_id:
        query["country_id"] = country_id
    if state:
        query["state"] = state
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    if network:
        query["network"] = network
    
    stores = await db.stores.find(query, {"_id": 0}).to_list(100)
    
    campaign_query = {"status": {"$in": ["reserved", "booked"]}}
    blocking_campaigns = await db.campaigns.find(campaign_query, {"_id": 0, "id": 1, "status": 1, "start_date": 1, "end_date": 1}).to_list(10000)
    
    if start_date or end_date:
        filtered = []
        for c in blocking_campaigns:
            c_start = c.get("start_date", "")
            c_end = c.get("end_date", "")
            if start_date and c_end < start_date:
                continue
            if end_date and c_start > end_date:
                continue
            filtered.append(c)
        blocking_campaigns = filtered
    
    blocking_campaign_ids = [c["id"] for c in blocking_campaigns]
    campaign_status_map = {c["id"]: c.get("status", "reserved") for c in blocking_campaigns}
    
    blocking_line_items = []
    if blocking_campaign_ids:
        blocking_line_items = await db.line_items.find(
            {"campaign_id": {"$in": blocking_campaign_ids}},
            {"_id": 0, "campaign_id": 1, "selected_stores": 1, "filter_countries": 1, "selected_days": 1, "selected_hours": 1, "playouts": 1}
        ).to_list(10000)
    
    data = []
    days = ["1", "2", "3", "4", "5", "6", "0"]
    day_names = {"1": "Mo", "2": "Di", "3": "Mi", "4": "Do", "5": "Fr", "6": "Sa", "0": "So"}
    hours = list(range(8, 21))
    
    for store in stores[:50]:
        store_id = store["id"]
        amc_data = store.get("amc_data", {})
        requests_per_hour = store.get("requests_per_hour", 48)
        
        store_data = {
            "store_id": store_id,
            "store_name": store["name"],
            "city": store.get("city", ""),
            "state": store.get("state", ""),
            "brand": store.get("brand", ""),
            "weekly_impressions": store.get("weekly_impressions", 0),
            "days": []
        }
        
        for day in days:
            day_data = {"day": day, "day_name": day_names.get(day, day), "hours": []}
            
            for hour in hours:
                amc_val = 0
                if day in amc_data and isinstance(amc_data[day], list):
                    if hour < len(amc_data[day]):
                        amc_val = float(amc_data[day][hour] or 0)
                
                booked_slots = 0
                reserved_slots = 0
                
                for li in blocking_line_items:
                    li_stores = li.get("selected_stores", [])
                    li_countries = li.get("filter_countries", [])
                    li_days = li.get("selected_days", list(range(0, 7)))
                    li_hours = li.get("selected_hours", list(range(8, 21)))
                    
                    store_affected = False
                    if li_stores and store_id in li_stores:
                        store_affected = True
                    elif not li_stores and li_countries and store.get("country_id") in li_countries:
                        store_affected = True
                    elif not li_stores and not li_countries:
                        store_affected = True
                    
                    day_int = int(day)
                    if store_affected and day_int in li_days and hour in li_hours:
                        li_playouts = li.get("playouts", 0)
                        li_stores_count = max(1, len(li_stores) if li_stores else 100)
                        li_days_count = max(1, len(li_days))
                        li_hours_count = max(1, len(li_hours))
                        slots_per_store_day_hour = li_playouts / (li_stores_count * li_days_count * li_hours_count)
                        
                        campaign_status = campaign_status_map.get(li["campaign_id"], "reserved")
                        if campaign_status == "booked":
                            booked_slots += slots_per_store_day_hour
                        else:
                            reserved_slots += slots_per_store_day_hour
                
                available_slots = requests_per_hour
                total_blocked = booked_slots + reserved_slots
                fill_rate = min(100, int((total_blocked / available_slots) * 100)) if available_slots > 0 else 0
                
                status = "available" if fill_rate < 60 else ("limited" if fill_rate < 80 else "full")
                
                day_data["hours"].append({
                    "hour": hour,
                    "amc": round(amc_val, 2),
                    "available_slots": available_slots,
                    "booked_slots": round(booked_slots, 1),
                    "reserved_slots": round(reserved_slots, 1),
                    "fill_rate": fill_rate,
                    "status": status
                })
            
            store_data["days"].append(day_data)
        
        total_booked = sum(h["booked_slots"] for d in store_data["days"] for h in d["hours"])
        total_reserved = sum(h["reserved_slots"] for d in store_data["days"] for h in d["hours"])
        total_available = sum(h["available_slots"] for d in store_data["days"] for h in d["hours"])
        store_data["overall_fill_rate"] = round((total_booked + total_reserved) / total_available * 100, 1) if total_available > 0 else 0
        store_data["total_booked"] = round(total_booked, 1)
        store_data["total_reserved"] = round(total_reserved, 1)
        
        data.append(store_data)
    
    return data


@router.get("/country-comparison")
async def get_country_comparison(user: dict = Depends(get_current_user)):
    countries = await db.countries.find({}, {"_id": 0}).to_list(100)
    
    data = []
    for country in countries:
        stores = await db.stores.count_documents({"country_id": country["id"]})
        store_list = await db.stores.find({"country_id": country["id"]}, {"_id": 0, "weekly_impressions": 1, "id": 1}).to_list(10000)
        total_impressions = sum(s.get("weekly_impressions", 0) for s in store_list)
        store_ids = [s["id"] for s in store_list]
        
        booked_impressions = 0
        if store_ids:
            campaigns = await db.campaigns.find({
                "country_id": country["id"],
                "status": {"$in": ["booked", "reserved", "confirmed"]},
                "is_archived": {"$ne": True}
            }, {"_id": 0, "id": 1}).to_list(10000)
            campaign_ids = [c["id"] for c in campaigns]
            
            if campaign_ids:
                line_items = await db.line_items.find({"campaign_id": {"$in": campaign_ids}}, {"_id": 0, "impressions": 1}).to_list(10000)
                booked_impressions = sum(li.get("impressions", 0) for li in line_items)
        
        fill_rate = (booked_impressions / total_impressions * 100) if total_impressions > 0 else 0
        
        data.append({
            "country": country["name"],
            "country_id": country["id"],
            "stores": stores,
            "total_inventory": total_impressions,
            "booked": booked_impressions,
            "fill_rate": round(fill_rate, 1),
            "revenue": round(booked_impressions * 0.001 * 10, 2)
        })
    
    return data

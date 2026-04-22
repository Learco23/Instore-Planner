"""
Pricing calculation services for DOOH Planning Tool
"""
from datetime import datetime, timezone, timedelta, date
from typing import List, Optional, Dict, Set
from collections import Counter

from core.database import db
from services.holidays import get_holidays_in_date_range, get_store_region_code


async def get_blocked_inventory(
    start_date: str,
    end_date: str,
    store_ids: List[str],
    selected_days: List[int],
    selected_hours: List[int],
    exclude_campaign_id: Optional[str] = None
) -> dict:
    """
    Calculate already blocked inventory from reserved/booked campaigns.
    Returns dict with total blocked playouts per store for the given time period.
    
    Only 'reserved' and 'booked' campaigns block inventory.
    'draft' (planned) and 'archived' campaigns do NOT block inventory.
    """
    blocking_statuses = ["reserved", "booked"]
    
    campaign_query = {"status": {"$in": blocking_statuses}}
    if exclude_campaign_id:
        campaign_query["id"] = {"$ne": exclude_campaign_id}
    
    blocking_campaigns = await db.campaigns.find(
        campaign_query, 
        {"_id": 0, "id": 1, "start_date": 1, "end_date": 1}
    ).to_list(1000)
    blocking_campaign_ids = [c["id"] for c in blocking_campaigns]
    
    if not blocking_campaign_ids:
        return {"total_blocked_playouts": 0, "blocked_by_store": {}}
    
    line_items = await db.line_items.find(
        {"campaign_id": {"$in": blocking_campaign_ids}},
        {"_id": 0}
    ).to_list(10000)
    
    req_start = datetime.fromisoformat(start_date.replace('Z', '+00:00') if 'Z' in start_date else start_date)
    req_end = datetime.fromisoformat(end_date.replace('Z', '+00:00') if 'Z' in end_date else end_date)
    
    total_blocked = 0
    blocked_by_store = {}
    
    for li in line_items:
        li_start = datetime.fromisoformat(li["start_date"].replace('Z', '+00:00') if 'Z' in li["start_date"] else li["start_date"])
        li_end = datetime.fromisoformat(li["end_date"].replace('Z', '+00:00') if 'Z' in li["end_date"] else li["end_date"])
        
        if li_end < req_start or li_start > req_end:
            continue
        
        li_stores = li.get("selected_stores", [])
        li_countries = li.get("filter_countries", [])
        
        if not li_stores and li_countries:
            stores_cursor = await db.stores.find(
                {"country_id": {"$in": li_countries}}, 
                {"_id": 0, "id": 1}
            ).to_list(10000)
            li_stores = [s["id"] for s in stores_cursor]
        
        overlapping_stores = set(li_stores) & set(store_ids) if store_ids else set(li_stores)
        
        if not overlapping_stores:
            continue
        
        li_days = set(li.get("selected_days", [1,2,3,4,5,6,7]))
        li_hours = set(li.get("selected_hours", list(range(8, 22))))
        
        overlapping_days = li_days & set(selected_days)
        overlapping_hours = li_hours & set(selected_hours)
        
        if not overlapping_days or not overlapping_hours:
            continue
        
        li_playouts = li.get("playouts", 0)
        if li_playouts > 0:
            overlap_ratio = (len(overlapping_stores) / len(li_stores)) if li_stores else 1
            overlap_ratio *= (len(overlapping_days) / len(li_days)) if li_days else 1
            overlap_ratio *= (len(overlapping_hours) / len(li_hours)) if li_hours else 1
            
            blocked = int(li_playouts * overlap_ratio)
            total_blocked += blocked
            
            for store_id in overlapping_stores:
                blocked_by_store[store_id] = blocked_by_store.get(store_id, 0) + int(blocked / len(overlapping_stores))
    
    return {
        "total_blocked_playouts": total_blocked,
        "blocked_by_store": blocked_by_store,
        "blocking_campaigns_count": len(blocking_campaign_ids)
    }


async def calculate_line_item_pricing(
    country_id: Optional[str],
    start_date: str,
    end_date: str,
    spot_length: int,
    selected_stores: List[str],
    selected_days: List[int],
    selected_hours: List[int],
    selected_surcharges: List[str] = [],
    filter_countries: List[str] = [],
    exclude_campaign_id: Optional[str] = None,
    target_sov: float = 100.0
) -> dict:
    """
    Calculate playouts, impressions, CPM, and gross price
    
    FORMULA MAPPING (as per user specification):
    - Playouts = Number of ad plays (slot-based calculation)
    - Impressions = AMC (Audience Measurement Count) × Playouts = Contacts/Reichweite
    - CPM = Cost per 1000 Impressions (calculated on Impressions, not Playouts)
    - Gross Price = (Impressions / 1000) × CPM
    """
    
    # Determine which countries to use for CPM calculation
    countries_for_cpm = []
    if filter_countries:
        countries_for_cpm = filter_countries
    elif country_id:
        countries_for_cpm = [country_id]
    elif selected_stores:
        stores_data = await db.stores.find(
            {"id": {"$in": selected_stores}}, 
            {"_id": 0, "country_id": 1}
        ).to_list(10000)
        countries_for_cpm = list(set(s["country_id"] for s in stores_data if s.get("country_id")))
    
    # Get loop settings
    primary_country = countries_for_cpm[0] if countries_for_cpm else None
    loop_settings = await db.loop_settings.find_one(
        {"country_id": primary_country}, {"_id": 0}
    ) if primary_country else None
    loop_length_seconds = loop_settings["loop_length_seconds"] if loop_settings else 600
    ad_share_percentage = loop_settings["ad_share_percentage"] if loop_settings else 20.0
    
    # Calculate weighted average CPM if multiple countries
    if len(countries_for_cpm) > 1:
        all_cpm_settings = await db.cpm_settings.find(
            {"country_id": {"$in": countries_for_cpm}}, {"_id": 0}
        ).to_list(100)
        cpm_by_country = {s["country_id"]: s for s in all_cpm_settings}
        
        if selected_stores:
            stores_in_countries = await db.stores.find(
                {"id": {"$in": selected_stores}}, {"_id": 0, "country_id": 1}
            ).to_list(10000)
        else:
            stores_in_countries = await db.stores.find(
                {"country_id": {"$in": countries_for_cpm}}, {"_id": 0, "country_id": 1}
            ).to_list(10000)
        
        country_store_counts = Counter(s["country_id"] for s in stores_in_countries)
        total_stores = sum(country_store_counts.values())
        
        weighted_cpm_q1q3 = 0
        weighted_cpm_q4 = 0
        weighted_time_surcharge = 0
        weighted_store_surcharge = 0
        
        for cid in countries_for_cpm:
            weight = country_store_counts.get(cid, 0) / total_stores if total_stores > 0 else 1 / len(countries_for_cpm)
            settings = cpm_by_country.get(cid, {})
            weighted_cpm_q1q3 += settings.get("base_cpm_q1q3", 10.0) * weight
            weighted_cpm_q4 += settings.get("base_cpm_q4", 11.0) * weight
            weighted_time_surcharge += settings.get("time_surcharge", 1.0) * weight
            weighted_store_surcharge += settings.get("store_surcharge", 1.0) * weight
        
        base_cpm_q1q3 = weighted_cpm_q1q3
        base_cpm_q4 = weighted_cpm_q4
        time_surcharge = weighted_time_surcharge
        store_surcharge = weighted_store_surcharge
    else:
        cpm_settings = await db.cpm_settings.find_one(
            {"country_id": primary_country}, {"_id": 0}
        ) if primary_country else None
        
        base_cpm_q1q3 = cpm_settings.get("base_cpm_q1q3", 10.0) if cpm_settings else 10.0
        base_cpm_q4 = cpm_settings.get("base_cpm_q4", 11.0) if cpm_settings else 11.0
        time_surcharge = cpm_settings.get("time_surcharge", 1.0) if cpm_settings else 1.0
        store_surcharge = cpm_settings.get("store_surcharge", 1.0) if cpm_settings else 1.0
    
    # Parse dates
    start = datetime.fromisoformat(start_date.replace('Z', '+00:00') if 'Z' in start_date else start_date)
    end = datetime.fromisoformat(end_date.replace('Z', '+00:00') if 'Z' in end_date else end_date)
    
    # Calculate Q4 ratio
    def calculate_q4_ratio(start_dt, end_dt):
        days_in_q4 = 0
        days_outside_q4 = 0
        current = start_dt
        while current <= end_dt:
            if current.month in [10, 11, 12]:
                days_in_q4 += 1
            else:
                days_outside_q4 += 1
            current += timedelta(days=1)
        total_days = days_in_q4 + days_outside_q4
        return (days_in_q4 / total_days) if total_days > 0 else 0, days_in_q4, days_outside_q4
    
    q4_ratio, days_in_q4, days_outside_q4 = calculate_q4_ratio(start, end)
    is_q4 = days_in_q4 > 0
    is_full_q4 = days_outside_q4 == 0
    is_mixed = days_in_q4 > 0 and days_outside_q4 > 0
    
    # Calculate base CPM
    if is_mixed:
        base_cpm_10s = (base_cpm_q4 * q4_ratio) + (base_cpm_q1q3 * (1 - q4_ratio))
    elif is_full_q4:
        base_cpm_10s = base_cpm_q4
    else:
        base_cpm_10s = base_cpm_q1q3
    
    # Adjust for spot length
    cpm = base_cpm_10s * (spot_length / 10)
    
    applied_surcharges = []
    
    # Get stores for analysis
    if selected_stores:
        store_query = {"id": {"$in": selected_stores}}
    elif filter_countries:
        store_query = {"country_id": {"$in": filter_countries}}
    elif country_id:
        store_query = {"country_id": country_id}
    else:
        store_query = {}
    
    analysis_stores = await db.stores.find(store_query, {"_id": 0, "amc_data": 1}).to_list(1000)
    
    # Determine available hours from AMC data
    available_hours = set()
    for store in analysis_stores:
        amc_data = store.get('amc_data', {})
        if amc_data:
            for day_key in amc_data:
                hourly = amc_data.get(day_key, [])
                if isinstance(hourly, list):
                    for hour, value in enumerate(hourly):
                        if value and float(value) > 0:
                            available_hours.add(hour)
    
    if not available_hours:
        available_hours = set(range(9, 21))
    
    # AUTO SURCHARGE 1: Time targeting
    # Full selection = 7 days (Mo-So) AND all available hours (typically 8-21 = 13 hours)
    # Time surcharge only applies when user actively restricts below full availability
    full_days = 7
    full_hours = len(available_hours) if available_hours else 13  # Default 13 hours (8-20)
    selected_available_hours = [h for h in selected_hours if h in available_hours] if available_hours else selected_hours
    
    # Check if this is actually a restriction vs default selection
    # Default frontend selection: 7 days, hours 8-20 (or country opening hours)
    is_days_restricted = len(selected_days) < full_days
    is_hours_restricted = len(selected_available_hours) < full_hours
    
    # Only add surcharge if there's an ACTUAL restriction (not just default values)
    has_time_restriction = is_days_restricted or is_hours_restricted
    
    if has_time_restriction:
        cpm += time_surcharge
        applied_surcharges.append({
            "type": "time", 
            "value": time_surcharge, 
            "reason": f"Zeit-Einschränkung ({len(selected_days)}/{full_days} Tage, {len(selected_available_hours)}/{full_hours} Stunden)"
        })
    
    # AUTO SURCHARGE 2: Store targeting
    has_store_restriction = False
    
    if selected_stores and len(selected_stores) > 0:
        if filter_countries and len(filter_countries) > 0:
            total_stores_in_countries = await db.stores.count_documents({"country_id": {"$in": filter_countries}})
            has_store_restriction = len(selected_stores) < total_stores_in_countries
        elif country_id:
            total_stores_in_country = await db.stores.count_documents({"country_id": country_id})
            has_store_restriction = len(selected_stores) < total_stores_in_country
        else:
            total_stores_available = await db.stores.count_documents({})
            has_store_restriction = len(selected_stores) < total_stores_available
    
    if has_store_restriction:
        cpm += store_surcharge
        applied_surcharges.append({
            "type": "store", 
            "value": store_surcharge, 
            "reason": "Store-Einschränkung (nicht alle Stores im Land)"
        })
    
    # SELECTABLE SURCHARGES
    flat_surcharges = []
    
    if selected_surcharges:
        optional_surcharges = await db.surcharges.find(
            {"id": {"$in": selected_surcharges}, "active": True}, 
            {"_id": 0}
        ).to_list(100)
        
        for surcharge in optional_surcharges:
            surcharge_value = surcharge.get("value", 0)
            surcharge_type = surcharge.get("type", "fixed")
            surcharge_name = surcharge.get("name", "Aufschlag")
            
            if surcharge_type == "fixed":
                cpm += surcharge_value
                applied_surcharges.append({
                    "type": "optional",
                    "id": surcharge.get("id"),
                    "name": surcharge_name,
                    "value": surcharge_value,
                    "surcharge_type": "fixed",
                    "reason": f"Wählbarer Aufschlag: {surcharge_name} (+€{surcharge_value} CPM)"
                })
            elif surcharge_type == "percentage":
                percentage_value = cpm * (surcharge_value / 100)
                cpm += percentage_value
                applied_surcharges.append({
                    "type": "optional",
                    "id": surcharge.get("id"),
                    "name": surcharge_name,
                    "value": percentage_value,
                    "percentage": surcharge_value,
                    "surcharge_type": "percentage",
                    "reason": f"Wählbarer Aufschlag: {surcharge_name} (+{surcharge_value}%)"
                })
            elif surcharge_type == "flat":
                flat_surcharges.append({
                    "type": "optional",
                    "id": surcharge.get("id"),
                    "name": surcharge_name,
                    "value": surcharge_value,
                    "surcharge_type": "flat",
                    "reason": f"Fester Aufschlag: {surcharge_name} (+€{surcharge_value})"
                })
    
    # Calculate duration
    days = max(1, (end - start).days + 1)
    
    # Get stores first to determine countries/regions for holiday check
    if selected_stores:
        store_query = {"id": {"$in": selected_stores}}
    elif filter_countries:
        store_query = {"country_id": {"$in": filter_countries}}
    elif country_id:
        store_query = {"country_id": country_id}
    else:
        store_query = {}
    
    stores = await db.stores.find(store_query, {"_id": 0}).to_list(10000)
    num_stores = len(stores) if stores else 1
    
    # Build country -> stores mapping and get country codes
    country_stores_map: Dict[str, List[dict]] = {}
    for store in stores:
        cid = store.get("country_id", "")
        if cid not in country_stores_map:
            country_stores_map[cid] = []
        country_stores_map[cid].append(store)
    
    # Get country codes for holiday lookup
    country_ids = list(country_stores_map.keys())
    countries_data = await db.countries.find(
        {"id": {"$in": country_ids}}, 
        {"_id": 0, "id": 1, "code": 1}
    ).to_list(100)
    country_id_to_code = {c["id"]: c.get("code", "") for c in countries_data}
    
    # Get holidays for all relevant countries
    start_date_obj = start.date() if hasattr(start, 'date') else date(start.year, start.month, start.day)
    end_date_obj = end.date() if hasattr(end, 'date') else date(end.year, end.month, end.day)
    
    country_holidays: Dict[str, Set[date]] = {}
    for country_id, code in country_id_to_code.items():
        if code:
            holidays_dict = get_holidays_in_date_range(code, start_date_obj, end_date_obj)
            country_holidays[country_id] = set(holidays_dict.keys())
    
    # Count targeting days PER DATE (not just weekday counts) to handle holidays properly
    targeting_dates: List[date] = []
    current = start
    while current <= end:
        weekday = current.isoweekday()
        if weekday in selected_days:
            current_date = current.date() if hasattr(current, 'date') else date(current.year, current.month, current.day)
            targeting_dates.append(current_date)
        current += timedelta(days=1)
    
    targeting_days_count = len(targeting_dates)
    hours_per_day = len(selected_hours)
    
    # Calculate PLAYOUTS
    slots_per_loop = (loop_length_seconds * (ad_share_percentage / 100)) / spot_length
    slots_per_hour = 3600 / loop_length_seconds * slots_per_loop
    
    # Calculate IMPRESSIONS using AMC values, accounting for holidays
    total_impressions = 0
    total_playouts_recalc = 0
    total_holiday_days = 0
    holidays_found = []
    
    for store in stores:
        amc_data = store.get("amc_data") or {}
        store_requests_per_hour = store.get("requests_per_hour") or 48
        store_country_id = store.get("country_id", "")
        store_state = store.get("state", "")
        store_country_code = country_id_to_code.get(store_country_id, "")
        
        # Get regional holidays for this store if available
        store_region = await get_store_region_code(store) if store_state else None
        if store_region and store_country_code:
            regional_holidays = get_holidays_in_date_range(
                store_country_code, start_date_obj, end_date_obj, store_region
            )
            store_holidays = set(regional_holidays.keys())
        else:
            # Use national holidays for this country
            store_holidays = country_holidays.get(store_country_id, set())
        
        store_impressions = 0
        store_playouts = 0
        store_holiday_days = 0
        
        # Calculate per-date to handle holidays
        for target_date in targeting_dates:
            weekday = target_date.isoweekday()
            
            # Check if this date is a holiday for this store's location
            if target_date in store_holidays:
                store_holiday_days += 1
                # Holiday = store closed = 0 impressions
                continue
            
            # Normal business day - calculate impressions
            day_key = str(weekday)
            if amc_data and day_key in amc_data:
                hourly_data = amc_data[day_key]
                if isinstance(hourly_data, list):
                    for hour in selected_hours:
                        if 0 <= hour < len(hourly_data):
                            amc_multiplier = float(hourly_data[hour]) if hourly_data[hour] else 0.0
                            slot_playouts = store_requests_per_hour
                            store_playouts += slot_playouts
                            store_impressions += amc_multiplier * slot_playouts
            else:
                # No AMC data - use 1:1 ratio
                store_playouts += store_requests_per_hour * hours_per_day
                store_impressions += store_requests_per_hour * hours_per_day
        
        total_impressions += store_impressions
        total_playouts_recalc += store_playouts
        total_holiday_days += store_holiday_days
    
    if total_playouts_recalc > 0:
        total_playouts = int(total_playouts_recalc)
    else:
        # Fallback calculation without holiday adjustment
        total_playouts = int(slots_per_hour * hours_per_day * targeting_days_count * num_stores)
    
    # Apply target SOV
    effective_sov = max(1.0, min(100.0, target_sov))
    sov_factor = effective_sov / 100.0
    
    total_playouts = int(total_playouts * sov_factor)
    total_impressions = int(total_impressions * sov_factor)
    total_impressions = max(int(total_impressions), total_playouts)
    
    # Apply impression reduction
    system_settings = await db.system_settings.find_one({"id": "global"}, {"_id": 0})
    impression_reduction_percent = 3.0
    if system_settings and "impression_reduction_percent" in system_settings:
        impression_reduction_percent = system_settings["impression_reduction_percent"]
    
    reduction_factor = 1.0 - (impression_reduction_percent / 100.0)
    total_impressions = int(total_impressions * reduction_factor)
    
    # Gross price
    gross_price = round((total_impressions / 1000) * cpm, 2)
    
    # Add flat surcharges
    flat_surcharge_total = 0
    for fs in flat_surcharges:
        flat_surcharge_total += fs["value"]
        applied_surcharges.append(fs)
    if flat_surcharge_total > 0:
        gross_price = round(gross_price + flat_surcharge_total, 2)
    
    # Calculate Share of Voice
    total_ad_requests = 0
    for store in stores:
        store_requests_per_hour = store.get("requests_per_hour") or 48
        store_total_requests = store_requests_per_hour * len(available_hours) * days
        total_ad_requests += store_total_requests
    
    store_ids_for_blocking = [s["id"] for s in stores]
    blocked_inventory = await get_blocked_inventory(
        start_date=start_date,
        end_date=end_date,
        store_ids=store_ids_for_blocking,
        selected_days=selected_days,
        selected_hours=selected_hours,
        exclude_campaign_id=exclude_campaign_id
    )
    
    blocked_playouts = blocked_inventory["total_blocked_playouts"]
    available_slots = max(0, total_ad_requests - blocked_playouts)
    
    if available_slots > 0:
        share_of_voice = round((total_playouts / available_slots) * 100, 1)
        share_of_voice = min(share_of_voice, 100.0)
    else:
        share_of_voice = 100.0 if total_playouts > 0 else 0.0
    
    fillrate = round((blocked_playouts / total_ad_requests) * 100, 1) if total_ad_requests > 0 else 0.0
    
    return {
        "playouts": int(total_playouts),
        "impressions": int(total_impressions),
        "cpm": round(cpm, 2),
        "gross_price": gross_price,
        "share_of_voice": share_of_voice,
        "target_sov": effective_sov,
        "days": days,
        "targeting_days": targeting_days_count,
        "hours_per_day": hours_per_day,
        "num_stores": num_stores,
        "applied_surcharges": applied_surcharges,
        "is_q4": is_q4,
        "q4_ratio": round(q4_ratio, 2),
        "days_in_q4": days_in_q4,
        "days_outside_q4": days_outside_q4,
        "is_mixed_cpm": is_mixed,
        "total_ad_requests": total_ad_requests,
        "blocked_playouts": blocked_playouts,
        "available_slots": available_slots,
        "fillrate": fillrate,
        "holiday_days_excluded": total_holiday_days,
        "working_days": targeting_days_count * num_stores - total_holiday_days
    }

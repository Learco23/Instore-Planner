"""
Stats routes for DOOH Planning Tool
"""
from fastapi import APIRouter, Depends

from core.database import db
from core.auth import get_current_user

router = APIRouter(prefix="/stats", tags=["Statistics"])


@router.get("/overview")
async def get_stats_overview(user: dict = Depends(get_current_user)):
    countries_count = await db.countries.count_documents({})
    stores_count = await db.stores.count_documents({})
    customers_count = await db.customers.count_documents({})
    
    campaigns_draft = await db.campaigns.count_documents({"status": "draft"})
    campaigns_reserved = await db.campaigns.count_documents({"status": "reserved"})
    campaigns_booked = await db.campaigns.count_documents({"status": "booked"})
    campaigns_archived = await db.campaigns.count_documents({"status": "archived"})
    
    campaigns_active = campaigns_reserved + campaigns_booked
    
    reserved_booked_campaigns = await db.campaigns.find({"status": {"$in": ["reserved", "booked"]}}, {"_id": 0, "id": 1}).to_list(10000)
    reserved_booked_ids = [c["id"] for c in reserved_booked_campaigns]
    
    draft_campaigns = await db.campaigns.find({"status": "draft"}, {"_id": 0, "id": 1}).to_list(10000)
    draft_ids = [c["id"] for c in draft_campaigns]
    
    active_line_items = await db.line_items.find(
        {"campaign_id": {"$in": reserved_booked_ids}}, 
        {"_id": 0, "impressions": 1, "gross_price": 1, "playouts": 1}
    ).to_list(10000)
    
    draft_line_items = await db.line_items.find(
        {"campaign_id": {"$in": draft_ids}}, 
        {"_id": 0, "impressions": 1, "gross_price": 1, "playouts": 1}
    ).to_list(10000)
    
    active_impressions = sum(li.get("impressions", 0) for li in active_line_items)
    active_revenue = sum(li.get("gross_price", 0) for li in active_line_items)
    active_playouts = sum(li.get("playouts", 0) for li in active_line_items)
    
    draft_impressions = sum(li.get("impressions", 0) for li in draft_line_items)
    draft_revenue = sum(li.get("gross_price", 0) for li in draft_line_items)
    draft_playouts = sum(li.get("playouts", 0) for li in draft_line_items)
    
    stores = await db.stores.find({"requests_per_hour": {"$exists": True}}, {"_id": 0, "requests_per_hour": 1}).to_list(10000)
    total_requests_per_hour = sum(s.get("requests_per_hour", 48) for s in stores)
    annual_capacity = total_requests_per_hour * 14 * 365
    
    fillrate = round((active_playouts / annual_capacity) * 100, 2) if annual_capacity > 0 else 0.0
    
    return {
        "countries": countries_count,
        "stores": stores_count,
        "customers": customers_count,
        "campaigns_active": campaigns_active,
        "campaigns_draft": campaigns_draft,
        "campaigns_reserved": campaigns_reserved,
        "campaigns_booked": campaigns_booked,
        "campaigns_archived": campaigns_archived,
        "total_impressions": active_impressions,
        "total_revenue": round(active_revenue, 2),
        "total_playouts": active_playouts,
        "draft_impressions": draft_impressions,
        "draft_revenue": round(draft_revenue, 2),
        "draft_playouts": draft_playouts,
        "fillrate": fillrate,
        "annual_capacity": annual_capacity
    }

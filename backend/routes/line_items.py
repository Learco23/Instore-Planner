"""
Line Items routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import LineItemCreate, LineItemResponse
from services.pricing import calculate_line_item_pricing

router = APIRouter(prefix="/line-items", tags=["Line Items"])


def apply_line_item_defaults(li: dict) -> dict:
    """Apply default values to line item for response"""
    li.setdefault("sku", "")
    li.setdefault("selected_days", [1,2,3,4,5,6])
    li.setdefault("selected_hours", list(range(9, 20)))
    li.setdefault("filter_countries", [])
    li.setdefault("filter_cities", [])
    li.setdefault("filter_states", [])
    li.setdefault("filter_zips", [])
    li.setdefault("filter_brands", [])
    li.setdefault("filter_networks", [])
    li.setdefault("filter_contact_classes", [])
    li.setdefault("share_of_voice", 100.0)
    li.setdefault("discount_percent", 0.0)
    li.setdefault("ae_percent", 0.0)
    gross = li.get("gross_price", 0)
    discount = li.get("discount_percent", 0)
    ae = li.get("ae_percent", 0)
    li.setdefault("net_price", round(gross * (1 - discount / 100), 2))
    li.setdefault("net_net_price", round(li["net_price"] * (1 - ae / 100), 2))
    li.setdefault("calculation_mode", "auto")
    li.setdefault("manual_frequency", None)
    li.setdefault("target_budget", None)
    li.setdefault("target_sov", 100.0)
    li.setdefault("selected_surcharges", [])
    li.setdefault("applied_surcharges", [])
    li.pop("contacts", None)
    return li


async def get_stores_for_line_item(line_item: LineItemCreate) -> List[str]:
    """Get store IDs based on line item filters"""
    store_ids = line_item.selected_stores
    filter_networks = getattr(line_item, 'filter_networks', [])
    
    if not store_ids and (line_item.filter_countries or line_item.filter_cities or 
                          line_item.filter_states or line_item.filter_zips or 
                          line_item.filter_brands or filter_networks or line_item.filter_contact_classes):
        query = {}
        if line_item.filter_countries:
            query["country_id"] = {"$in": line_item.filter_countries}
        if line_item.filter_cities:
            query["city"] = {"$in": line_item.filter_cities}
        if line_item.filter_states:
            query["state"] = {"$in": line_item.filter_states}
        if line_item.filter_zips:
            query["zip"] = {"$in": line_item.filter_zips}
        if line_item.filter_brands:
            query["brand"] = {"$in": line_item.filter_brands}
        if filter_networks:
            query["network"] = {"$in": filter_networks}
        if line_item.filter_contact_classes:
            query["contact_class"] = {"$in": line_item.filter_contact_classes}
        
        stores = await db.stores.find(query, {"_id": 0, "id": 1}).to_list(10000)
        store_ids = [s["id"] for s in stores]
    
    return store_ids


async def calculate_line_item_values(line_item: LineItemCreate, campaign: dict, store_ids: List[str]):
    """Calculate all pricing and playout values for a line item"""
    target_sov = line_item.target_sov if hasattr(line_item, 'target_sov') and line_item.target_sov else 100.0
    
    pricing = await calculate_line_item_pricing(
        campaign.get("country_id"),
        line_item.start_date,
        line_item.end_date,
        line_item.spot_length,
        store_ids,
        line_item.selected_days,
        line_item.selected_hours,
        line_item.selected_surcharges,
        line_item.filter_countries,
        None,
        target_sov
    )
    
    cpm = pricing["cpm"]
    auto_playouts = pricing["playouts"]
    auto_impressions = pricing["impressions"]
    applied_surcharges = pricing.get("applied_surcharges", [])
    
    amc_ratio = auto_impressions / auto_playouts if auto_playouts > 0 else 1.0
    
    num_stores = pricing["num_stores"]
    hours_per_day = pricing["hours_per_day"]
    targeting_days = pricing["targeting_days"]
    total_store_hours = num_stores * hours_per_day * targeting_days
    
    calculation_mode = line_item.calculation_mode or "auto"
    
    if calculation_mode == "manual_frequency" and line_item.manual_frequency:
        frequency = line_item.manual_frequency
        playouts = frequency * total_store_hours
        impressions = int(playouts * amc_ratio)
        gross_price = round((impressions / 1000) * cpm, 2)
    elif calculation_mode == "target_budget" and line_item.target_budget:
        gross_price = line_item.target_budget
        impressions = int((gross_price / cpm) * 1000) if cpm > 0 else 0
        playouts = int(impressions / amc_ratio) if amc_ratio > 0 else 0
    else:
        playouts = auto_playouts
        impressions = auto_impressions
        gross_price = pricing["gross_price"]
    
    discount_percent = line_item.discount_percent
    ae_percent = line_item.ae_percent
    
    net_price = round(gross_price * (1 - discount_percent / 100), 2)
    net_net_price = round(net_price * (1 - ae_percent / 100), 2)
    
    share_of_voice = pricing["share_of_voice"]
    if calculation_mode != "auto" and auto_playouts > 0:
        share_of_voice = round((playouts / auto_playouts) * pricing["share_of_voice"], 1)
    
    return {
        "playouts": playouts,
        "impressions": impressions,
        "cpm": cpm,
        "gross_price": gross_price,
        "share_of_voice": share_of_voice,
        "days": pricing["days"],
        "targeting_days": targeting_days,
        "hours_per_day": hours_per_day,
        "num_stores": num_stores,
        "discount_percent": discount_percent,
        "net_price": net_price,
        "ae_percent": ae_percent,
        "net_net_price": net_net_price,
        "calculation_mode": calculation_mode,
        "applied_surcharges": applied_surcharges
    }


@router.post("", response_model=LineItemResponse)
async def create_line_item(line_item: LineItemCreate, user: dict = Depends(get_current_user)):
    campaign = await db.campaigns.find_one({"id": line_item.campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    store_ids = await get_stores_for_line_item(line_item)
    values = await calculate_line_item_values(line_item, campaign, store_ids)
    
    line_item_id = str(uuid.uuid4())
    doc = {
        "id": line_item_id,
        **line_item.model_dump(),
        "selected_stores": store_ids,
        **values,
        "manual_frequency": line_item.manual_frequency,
        "target_budget": line_item.target_budget,
        "status": "draft"
    }
    await db.line_items.insert_one(doc)
    return LineItemResponse(**doc)


@router.get("", response_model=List[LineItemResponse])
async def get_line_items(campaign_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"campaign_id": campaign_id} if campaign_id else {}
    line_items = await db.line_items.find(query, {"_id": 0}).to_list(1000)
    result = []
    for li in line_items:
        li = apply_line_item_defaults(li)
        result.append(LineItemResponse(**li))
    return result


@router.get("/{line_item_id}", response_model=LineItemResponse)
async def get_line_item(line_item_id: str, user: dict = Depends(get_current_user)):
    line_item = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    if not line_item:
        raise HTTPException(status_code=404, detail="Line item not found")
    line_item = apply_line_item_defaults(line_item)
    return LineItemResponse(**line_item)


@router.put("/{line_item_id}", response_model=LineItemResponse)
async def update_line_item(line_item_id: str, line_item: LineItemCreate, user: dict = Depends(get_current_user)):
    existing = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Line item not found")
    
    campaign = await db.campaigns.find_one({"id": line_item.campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    store_ids = await get_stores_for_line_item(line_item)
    values = await calculate_line_item_values(line_item, campaign, store_ids)
    
    update_data = {
        **line_item.model_dump(), 
        "selected_stores": store_ids,
        **values,
        "manual_frequency": line_item.manual_frequency,
        "target_budget": line_item.target_budget,
    }
    await db.line_items.update_one({"id": line_item_id}, {"$set": update_data})
    
    updated = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    updated = apply_line_item_defaults(updated)
    return LineItemResponse(**updated)


@router.post("/{line_item_id}/duplicate")
async def duplicate_line_item(line_item_id: str, user: dict = Depends(get_current_user)):
    """Duplicate a line item within the same campaign"""
    line_item = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    if not line_item:
        raise HTTPException(status_code=404, detail="Line item not found")
    
    new_li_id = str(uuid.uuid4())
    new_line_item = {
        **line_item,
        "id": new_li_id,
        "name": f"{line_item['name']} (Kopie)",
        "status": "active"
    }
    
    await db.line_items.insert_one(new_line_item)
    
    created = await db.line_items.find_one({"id": new_li_id}, {"_id": 0})
    created = apply_line_item_defaults(created)
    
    return {
        "status": "duplicated",
        "original_id": line_item_id,
        "new_line_item": LineItemResponse(**created)
    }


@router.delete("/{line_item_id}")
async def delete_line_item(line_item_id: str, user: dict = Depends(get_current_user)):
    result = await db.line_items.delete_one({"id": line_item_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Line item not found")
    return {"status": "deleted"}

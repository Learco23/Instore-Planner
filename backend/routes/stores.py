"""
Stores routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
import uuid

from core.database import db
from core.auth import get_current_user
from core.config import get_contact_class
from models.base import (
    StoreCreate, StoreResponse, StoreFilterRequest, POIFilterRequest
)
from services.poi import filter_stores_by_poi

router = APIRouter(prefix="/stores", tags=["Stores"])


@router.post("", response_model=StoreResponse)
async def create_store(store: StoreCreate, user: dict = Depends(get_current_user)):
    store_id = str(uuid.uuid4())
    store_data = store.model_dump()
    store_data["contact_class"] = get_contact_class(store_data.get("weekly_impressions", 0))
    doc = {"id": store_id, **store_data}
    await db.stores.insert_one(doc)
    return StoreResponse(**{k: v for k, v in doc.items() if k in StoreResponse.model_fields})


@router.get("", response_model=List[StoreResponse])
async def get_stores(
    country_id: Optional[str] = None,
    city: Optional[str] = None,
    state: Optional[str] = None,
    zip: Optional[str] = None,
    brand: Optional[str] = None,
    network: Optional[str] = None,
    contact_class: Optional[int] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    if country_id:
        query["country_id"] = country_id
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    if state:
        query["state"] = {"$regex": state, "$options": "i"}
    if zip:
        query["zip"] = zip
    if brand:
        query["brand"] = brand
    if network:
        query["network"] = network
    if contact_class:
        query["contact_class"] = contact_class
    
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    result = []
    for s in stores:
        store_data = {
            "id": s.get("id", ""),
            "name": s.get("name", ""),
            "country_id": s.get("country_id", ""),
            "city": s.get("city", ""),
            "zip": s.get("zip", ""),
            "lat": s.get("lat", 0),
            "lng": s.get("lng", 0),
            "street": s.get("street", ""),
            "street_number": s.get("street_number", ""),
            "external_id": s.get("external_id", ""),
            "brand": s.get("brand", "MediaMarkt"),
            "network": s.get("network", "TV Department"),
            "state": s.get("state", ""),
            "weekly_impressions": s.get("weekly_impressions", 0),
            "contact_class": s.get("contact_class", 4),
            "screen_count": s.get("screen_count", 1)
        }
        result.append(StoreResponse(**store_data))
    return result


@router.post("/filter")
async def filter_stores(filters: StoreFilterRequest, user: dict = Depends(get_current_user)):
    """Filter stores by multiple criteria"""
    query = {}
    if filters.country_id:
        query["country_id"] = filters.country_id
    if filters.cities:
        query["city"] = {"$in": filters.cities}
    if filters.states:
        query["state"] = {"$in": filters.states}
    if filters.zips:
        query["zip"] = {"$in": filters.zips}
    if filters.brands:
        query["brand"] = {"$in": filters.brands}
    if filters.contact_classes:
        query["contact_class"] = {"$in": filters.contact_classes}
    
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    return stores


@router.get("/options")
async def get_store_options(country_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    """Get all available filter options for stores"""
    query = {"country_id": country_id} if country_id else {}
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    
    cities = sorted(list(set(s.get("city", "") for s in stores if s.get("city"))))
    states = sorted(list(set(s.get("state", "") for s in stores if s.get("state"))))
    zips = sorted(list(set(s.get("zip", "") for s in stores if s.get("zip"))))
    brands = sorted(list(set(s.get("brand", "") for s in stores if s.get("brand"))))
    networks = sorted(list(set(s.get("network", "") for s in stores if s.get("network"))))
    
    return {
        "cities": cities,
        "states": states,
        "zips": zips,
        "brands": brands,
        "networks": networks,
        "contact_classes": [1, 2, 3, 4]
    }


@router.post("/filter-by-poi")
async def filter_stores_by_poi_route(request: POIFilterRequest, user: dict = Depends(get_current_user)):
    """Filter stores within radius of given POIs with detailed mapping"""
    return await filter_stores_by_poi(request)


@router.delete("/{store_id}")
async def delete_store(store_id: str, user: dict = Depends(get_current_user)):
    result = await db.stores.delete_one({"id": store_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Store not found")
    return {"status": "deleted"}

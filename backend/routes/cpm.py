"""
CPM Settings routes for DOOH Planning Tool
"""
from fastapi import APIRouter, Depends
from typing import List, Optional
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import CPMSettingsCreate, CPMSettingsResponse

router = APIRouter(prefix="/cpm-settings", tags=["CPM Settings"])


@router.post("", response_model=CPMSettingsResponse)
async def create_cpm_settings(settings: CPMSettingsCreate, user: dict = Depends(get_current_user)):
    """Create or update CPM settings for a country/network"""
    query = {"country_id": settings.country_id}
    if settings.network_id:
        query["network_id"] = settings.network_id
    
    existing = await db.cpm_settings.find_one(query)
    
    doc_data = settings.model_dump()
    doc_data["base_cpm_10s_eur"] = settings.base_cpm_q1q3
    doc_data["base_cpm_10s_local"] = settings.base_cpm_q1q3
    
    if existing:
        await db.cpm_settings.update_one(query, {"$set": doc_data})
        return CPMSettingsResponse(id=existing.get("id", str(uuid.uuid4())), **doc_data)
    
    settings_id = str(uuid.uuid4())
    doc = {"id": settings_id, **doc_data}
    await db.cpm_settings.insert_one(doc)
    return CPMSettingsResponse(**doc)


@router.get("", response_model=List[CPMSettingsResponse])
async def get_cpm_settings(user: dict = Depends(get_current_user)):
    """Get CPM settings for all countries"""
    settings = await db.cpm_settings.find({}, {"_id": 0}).to_list(100)
    result = []
    for s in settings:
        s.setdefault("base_cpm_q1q3", s.get("base_cpm_10s_eur", s.get("base_cpm_10s", 10.0)))
        s.setdefault("base_cpm_q4", s.get("base_cpm_q1q3", 10.0) + 1.0)
        s.setdefault("time_surcharge", 1.0)
        s.setdefault("store_surcharge", 1.0)
        s.setdefault("network_id", None)
        s.setdefault("base_cpm_10s_eur", s.get("base_cpm_q1q3", 10.0))
        s.setdefault("base_cpm_10s_local", s.get("base_cpm_q1q3", 10.0))
        s.setdefault("local_currency", "EUR")
        result.append(CPMSettingsResponse(**s))
    return result


@router.get("/{country_id}", response_model=CPMSettingsResponse)
async def get_cpm_settings_by_country(country_id: str, user: dict = Depends(get_current_user)):
    """Get CPM settings for a specific country"""
    settings = await db.cpm_settings.find_one({"country_id": country_id}, {"_id": 0})
    if not settings:
        return CPMSettingsResponse(
            id="default",
            country_id=country_id,
            network_id=None,
            base_cpm_q1q3=10.0,
            base_cpm_q4=11.0,
            time_surcharge=1.0,
            store_surcharge=1.0,
            base_cpm_10s_eur=10.0,
            base_cpm_10s_local=10.0,
            local_currency="EUR"
        )
    settings.setdefault("base_cpm_q1q3", settings.get("base_cpm_10s_eur", settings.get("base_cpm_10s", 10.0)))
    settings.setdefault("base_cpm_q4", settings.get("base_cpm_q1q3", 10.0) + 1.0)
    settings.setdefault("time_surcharge", 1.0)
    settings.setdefault("store_surcharge", 1.0)
    settings.setdefault("network_id", None)
    settings.setdefault("base_cpm_10s_eur", settings.get("base_cpm_q1q3", 10.0))
    settings.setdefault("base_cpm_10s_local", settings.get("base_cpm_q1q3", 10.0))
    settings.setdefault("local_currency", "EUR")
    return CPMSettingsResponse(**settings)

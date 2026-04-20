"""
Currency Settings routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import CurrencySettingsCreate, CurrencySettingsResponse

router = APIRouter(prefix="/currency-settings", tags=["Currency Settings"])


@router.post("", response_model=CurrencySettingsResponse)
async def create_currency_settings(settings: CurrencySettingsCreate, user: dict = Depends(get_current_user)):
    """Create or update currency settings"""
    existing = await db.currency_settings.find_one({"currency_code": settings.currency_code})
    if existing:
        await db.currency_settings.update_one(
            {"currency_code": settings.currency_code}, 
            {"$set": settings.model_dump()}
        )
        return CurrencySettingsResponse(id=existing.get("id", str(uuid.uuid4())), **settings.model_dump())
    
    settings_id = str(uuid.uuid4())
    doc = {"id": settings_id, **settings.model_dump()}
    await db.currency_settings.insert_one(doc)
    return CurrencySettingsResponse(**doc)


@router.get("", response_model=List[CurrencySettingsResponse])
async def get_currency_settings(user: dict = Depends(get_current_user)):
    """Get all currency settings"""
    settings = await db.currency_settings.find({}, {"_id": 0}).to_list(100)
    
    for s in settings:
        s.setdefault("id", str(uuid.uuid4()))
        s.setdefault("symbol", s.get("currency_code", "€"))
    
    has_eur = any(s.get("currency_code") == "EUR" for s in settings)
    if not has_eur:
        settings.insert(0, {
            "id": "default-eur",
            "currency_code": "EUR",
            "currency_name": "Euro",
            "symbol": "€",
            "exchange_rate_to_eur": 1.0,
            "base_cpm_10s": 23.0
        })
    
    return [CurrencySettingsResponse(**s) for s in settings]


@router.put("/{currency_code}", response_model=CurrencySettingsResponse)
async def update_currency_settings(currency_code: str, settings: CurrencySettingsCreate, user: dict = Depends(get_current_user)):
    """Update currency settings"""
    await db.currency_settings.update_one(
        {"currency_code": currency_code}, 
        {"$set": settings.model_dump()},
        upsert=True
    )
    updated = await db.currency_settings.find_one({"currency_code": currency_code}, {"_id": 0})
    if not updated:
        raise HTTPException(status_code=404, detail="Currency not found")
    updated.setdefault("id", str(uuid.uuid4()))
    return CurrencySettingsResponse(**updated)


@router.delete("/{currency_code}")
async def delete_currency_settings(currency_code: str, user: dict = Depends(get_current_user)):
    """Delete currency settings"""
    if currency_code == "EUR":
        raise HTTPException(status_code=400, detail="Cannot delete EUR base currency")
    result = await db.currency_settings.delete_one({"currency_code": currency_code})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Currency not found")
    return {"status": "deleted"}

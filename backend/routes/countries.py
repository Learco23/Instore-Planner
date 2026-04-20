"""
Countries routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import CountryCreate, CountryResponse

router = APIRouter(prefix="/countries", tags=["Countries"])


@router.post("", response_model=CountryResponse)
async def create_country(country: CountryCreate, user: dict = Depends(get_current_user)):
    country_id = str(uuid.uuid4())
    doc = {"id": country_id, **country.model_dump()}
    await db.countries.insert_one(doc)
    return CountryResponse(**doc, store_count=0)


@router.get("", response_model=List[CountryResponse])
async def get_countries(user: dict = Depends(get_current_user)):
    countries = await db.countries.find({}, {"_id": 0}).to_list(1000)
    
    result = []
    for c in countries:
        store_count = await db.stores.count_documents({"country_id": c["id"]})
        result.append(CountryResponse(
            id=c["id"],
            name=c["name"],
            currency=c.get("currency", "EUR"),
            code=c.get("code", c["name"][:3].upper()),
            opening_hour=c.get("opening_hour", 8),
            closing_hour=c.get("closing_hour", 21),
            store_count=store_count
        ))
    
    return result


@router.delete("/{country_id}")
async def delete_country(country_id: str, force: bool = False, user: dict = Depends(get_current_user)):
    stores_count = await db.stores.count_documents({"country_id": country_id})
    
    if stores_count > 0 and not force:
        raise HTTPException(
            status_code=400, 
            detail=f"Land hat {stores_count} Stores. Verwenden Sie force=true um trotzdem zu löschen."
        )
    
    if force and stores_count > 0:
        await db.stores.delete_many({"country_id": country_id})
    
    await db.cpm_settings.delete_many({"country_id": country_id})
    
    result = await db.countries.delete_one({"id": country_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Country not found")
    
    return {
        "status": "deleted", 
        "stores_deleted": stores_count if force else 0,
        "message": f"Land und {stores_count} Stores gelöscht" if force and stores_count > 0 else "Land gelöscht"
    }

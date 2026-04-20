"""
Surcharges routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import SurchargeCreate, SurchargeResponse

router = APIRouter(prefix="/surcharges", tags=["Surcharges"])


@router.post("", response_model=SurchargeResponse)
async def create_surcharge(surcharge: SurchargeCreate, user: dict = Depends(get_current_user)):
    surcharge_id = str(uuid.uuid4())
    doc = {"id": surcharge_id, **surcharge.model_dump()}
    await db.surcharges.insert_one(doc)
    return SurchargeResponse(**doc)


@router.get("", response_model=List[SurchargeResponse])
async def get_surcharges(country_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"country_id": country_id} if country_id else {}
    surcharges = await db.surcharges.find(query, {"_id": 0}).to_list(1000)
    return [SurchargeResponse(**s) for s in surcharges]


@router.put("/{surcharge_id}", response_model=SurchargeResponse)
async def update_surcharge(surcharge_id: str, surcharge: SurchargeCreate, user: dict = Depends(get_current_user)):
    result = await db.surcharges.update_one({"id": surcharge_id}, {"$set": surcharge.model_dump()})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Surcharge not found")
    return SurchargeResponse(id=surcharge_id, **surcharge.model_dump())


@router.delete("/{surcharge_id}")
async def delete_surcharge(surcharge_id: str, user: dict = Depends(get_current_user)):
    result = await db.surcharges.delete_one({"id": surcharge_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Surcharge not found")
    return {"status": "deleted"}

"""
Loop Settings routes for DOOH Planning Tool
"""
from fastapi import APIRouter, Depends
from typing import List
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import LoopSettingsCreate, LoopSettingsResponse

router = APIRouter(prefix="/loop-settings", tags=["Loop Settings"])


@router.post("", response_model=LoopSettingsResponse)
async def create_loop_settings(settings: LoopSettingsCreate, user: dict = Depends(get_current_user)):
    existing = await db.loop_settings.find_one({"country_id": settings.country_id})
    if existing:
        await db.loop_settings.update_one({"country_id": settings.country_id}, {"$set": settings.model_dump()})
        return LoopSettingsResponse(id=existing.get("id", str(uuid.uuid4())), **settings.model_dump())
    
    settings_id = str(uuid.uuid4())
    doc = {"id": settings_id, **settings.model_dump()}
    await db.loop_settings.insert_one(doc)
    return LoopSettingsResponse(**doc)


@router.get("", response_model=List[LoopSettingsResponse])
async def get_loop_settings(user: dict = Depends(get_current_user)):
    settings = await db.loop_settings.find({}, {"_id": 0}).to_list(100)
    return [LoopSettingsResponse(**s) for s in settings]

"""
Season Rules routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import SeasonRuleCreate, SeasonRuleResponse

router = APIRouter(prefix="/season-rules", tags=["Season Rules"])


@router.post("", response_model=SeasonRuleResponse)
async def create_season_rule(rule: SeasonRuleCreate, user: dict = Depends(get_current_user)):
    rule_id = str(uuid.uuid4())
    doc = {"id": rule_id, **rule.model_dump()}
    await db.season_rules.insert_one(doc)
    return SeasonRuleResponse(**doc)


@router.get("", response_model=List[SeasonRuleResponse])
async def get_season_rules(country_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"country_id": country_id} if country_id else {}
    rules = await db.season_rules.find(query, {"_id": 0}).to_list(1000)
    return [SeasonRuleResponse(**r) for r in rules]


@router.delete("/{rule_id}")
async def delete_season_rule(rule_id: str, user: dict = Depends(get_current_user)):
    result = await db.season_rules.delete_one({"id": rule_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Season rule not found")
    return {"status": "deleted"}

"""
Campaigns routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from datetime import datetime, timezone
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import CampaignCreate, CampaignResponse

router = APIRouter(prefix="/campaigns", tags=["Campaigns"])


@router.post("", response_model=CampaignResponse)
async def create_campaign(campaign: CampaignCreate, user: dict = Depends(get_current_user)):
    campaign_id = str(uuid.uuid4())
    doc = {
        "id": campaign_id,
        **campaign.model_dump(),
        "status": "draft",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.campaigns.insert_one(doc)
    return CampaignResponse(**doc)


@router.get("", response_model=List[CampaignResponse])
async def get_campaigns(
    customer_id: Optional[str] = None, 
    status: Optional[str] = None, 
    user: dict = Depends(get_current_user)
):
    query = {}
    if customer_id:
        query["customer_id"] = customer_id
    if status:
        query["status"] = status
    else:
        query["status"] = {"$ne": "archived"}
    
    campaigns = await db.campaigns.find(query, {"_id": 0}).to_list(1000)
    result = []
    for c in campaigns:
        c.setdefault("programmatic_guaranteed", False)
        c.setdefault("display_currency", "EUR")
        result.append(CampaignResponse(**c))
    return result


@router.get("/archived", response_model=List[CampaignResponse])
async def get_archived_campaigns(user: dict = Depends(get_current_user)):
    """Get all archived campaigns"""
    campaigns = await db.campaigns.find({"status": "archived"}, {"_id": 0}).to_list(1000)
    result = []
    for c in campaigns:
        c.setdefault("programmatic_guaranteed", False)
        c.setdefault("display_currency", "EUR")
        result.append(CampaignResponse(**c))
    return result


@router.get("/{campaign_id}", response_model=CampaignResponse)
async def get_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    campaign.setdefault("programmatic_guaranteed", False)
    campaign.setdefault("display_currency", "EUR")
    return CampaignResponse(**campaign)


@router.put("/{campaign_id}", response_model=CampaignResponse)
async def update_campaign(campaign_id: str, campaign: CampaignCreate, user: dict = Depends(get_current_user)):
    result = await db.campaigns.update_one({"id": campaign_id}, {"$set": campaign.model_dump()})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    updated = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    updated.setdefault("programmatic_guaranteed", False)
    updated.setdefault("display_currency", "EUR")
    return CampaignResponse(**updated)


@router.post("/{campaign_id}/archive")
async def archive_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Archive a campaign (soft delete)"""
    result = await db.campaigns.update_one(
        {"id": campaign_id}, 
        {"$set": {"status": "archived", "archived_at": datetime.now(timezone.utc).isoformat()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": "archived", "campaign_id": campaign_id}


@router.post("/{campaign_id}/restore")
async def restore_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Restore an archived campaign"""
    result = await db.campaigns.update_one(
        {"id": campaign_id}, 
        {"$set": {"status": "draft"}, "$unset": {"archived_at": ""}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": "restored", "campaign_id": campaign_id}


@router.post("/{campaign_id}/duplicate")
async def duplicate_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Duplicate a campaign with all its line items"""
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    new_campaign_id = str(uuid.uuid4())
    new_campaign = {
        **campaign,
        "id": new_campaign_id,
        "name": f"{campaign['name']} (Kopie)",
        "status": "draft",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    new_campaign.pop("archived_at", None)
    new_campaign.pop("status_updated_at", None)
    
    await db.campaigns.insert_one(new_campaign)
    
    line_items = await db.line_items.find({"campaign_id": campaign_id}, {"_id": 0}).to_list(1000)
    duplicated_items = 0
    
    for li in line_items:
        new_li_id = str(uuid.uuid4())
        new_li = {
            **li,
            "id": new_li_id,
            "campaign_id": new_campaign_id,
            "status": "active"
        }
        await db.line_items.insert_one(new_li)
        duplicated_items += 1
    
    return {
        "status": "duplicated",
        "original_campaign_id": campaign_id,
        "new_campaign_id": new_campaign_id,
        "new_campaign_name": new_campaign["name"],
        "duplicated_line_items": duplicated_items
    }


@router.put("/{campaign_id}/status")
async def update_campaign_status(campaign_id: str, status: str, user: dict = Depends(get_current_user)):
    """Update campaign status (draft, reserved, booked, archived)"""
    valid_statuses = ["draft", "reserved", "booked", "archived"]
    if status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")
    
    update_data = {"status": status, "status_updated_at": datetime.now(timezone.utc).isoformat()}
    if status == "archived":
        update_data["archived_at"] = datetime.now(timezone.utc).isoformat()
    
    result = await db.campaigns.update_one({"id": campaign_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": status, "campaign_id": campaign_id}


@router.delete("/{campaign_id}")
async def delete_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Permanently delete a campaign"""
    await db.line_items.delete_many({"campaign_id": campaign_id})
    result = await db.campaigns.delete_one({"id": campaign_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": "deleted"}

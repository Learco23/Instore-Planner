"""
Networks routes for DOOH Planning Tool
"""
from fastapi import APIRouter, Depends

from core.database import db
from core.auth import get_current_user

router = APIRouter(prefix="/networks", tags=["Networks"])


@router.get("")
async def get_all_networks(user: dict = Depends(get_current_user)):
    """Get all networks for line item filtering"""
    pipeline = [
        {"$group": {"_id": "$network", "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}}
    ]
    results = await db.stores.aggregate(pipeline).to_list(100)
    
    saved_networks = await db.networks.find({}, {"_id": 0}).to_list(100)
    
    networks = []
    for r in results:
        network_name = r["_id"] or "TV Department"
        networks.append({
            "name": network_name,
            "store_count": r["count"]
        })
    
    existing_names = {n["name"] for n in networks}
    for sn in saved_networks:
        if sn["name"] not in existing_names:
            networks.append({
                "name": sn["name"],
                "store_count": 0
            })
    
    return networks

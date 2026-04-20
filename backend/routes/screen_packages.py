"""
Screen Packages routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List
from datetime import datetime, timezone
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import ScreenPackageCreate, ScreenPackageUpdate, ScreenPackageResponse

router = APIRouter(prefix="/screen-packages", tags=["Screen Packages"])


@router.get("", response_model=List[dict])
async def get_screen_packages(user: dict = Depends(get_current_user)):
    """Get all screen packages"""
    packages = await db.screen_packages.find({}, {"_id": 0}).to_list(1000)
    for pkg in packages:
        pkg["store_count"] = len(pkg.get("store_ids", []))
    return packages


@router.get("/{package_id}")
async def get_screen_package(package_id: str, user: dict = Depends(get_current_user)):
    """Get a single screen package with store details"""
    package = await db.screen_packages.find_one({"id": package_id}, {"_id": 0})
    if not package:
        raise HTTPException(status_code=404, detail="Package not found")
    
    store_ids = package.get("store_ids", [])
    stores = await db.stores.find({"id": {"$in": store_ids}}, {"_id": 0}).to_list(10000)
    package["stores"] = stores
    package["store_count"] = len(stores)
    return package


@router.post("")
async def create_screen_package(package: ScreenPackageCreate, user: dict = Depends(get_current_user)):
    """Create a new screen package"""
    now = datetime.now(timezone.utc).isoformat()
    package_id = str(uuid.uuid4())
    
    package_data = {
        "id": package_id,
        "name": package.name,
        "description": package.description,
        "store_ids": package.store_ids,
        "created_at": now,
        "updated_at": now,
        "created_by": user.get("id")
    }
    
    await db.screen_packages.insert_one(package_data)
    
    return {
        "id": package_id,
        "name": package.name,
        "description": package.description,
        "store_ids": package.store_ids,
        "store_count": len(package.store_ids),
        "created_at": now,
        "updated_at": now
    }


@router.put("/{package_id}")
async def update_screen_package(package_id: str, package: ScreenPackageUpdate, user: dict = Depends(get_current_user)):
    """Update a screen package"""
    existing = await db.screen_packages.find_one({"id": package_id})
    if not existing:
        raise HTTPException(status_code=404, detail="Package not found")
    
    update_data = {"updated_at": datetime.now(timezone.utc).isoformat()}
    
    if package.name is not None:
        update_data["name"] = package.name
    if package.description is not None:
        update_data["description"] = package.description
    if package.store_ids is not None:
        update_data["store_ids"] = package.store_ids
    
    await db.screen_packages.update_one({"id": package_id}, {"$set": update_data})
    
    updated = await db.screen_packages.find_one({"id": package_id}, {"_id": 0})
    updated["store_count"] = len(updated.get("store_ids", []))
    return updated


@router.delete("/{package_id}")
async def delete_screen_package(package_id: str, user: dict = Depends(get_current_user)):
    """Delete a screen package"""
    result = await db.screen_packages.delete_one({"id": package_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Package not found")
    return {"status": "deleted", "id": package_id}

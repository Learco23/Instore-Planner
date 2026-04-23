"""
Admin routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from datetime import datetime, timezone, timedelta
from typing import List, Optional
from pydantic import BaseModel
import pandas as pd
from io import BytesIO
import uuid
import jwt
import logging

from core.database import db
from core.config import settings, get_contact_class
from models.base import UserRoleUpdate, SystemSettingsUpdate, SystemSettingsResponse, USER_ROLES, ADMIN_EMAILS

router = APIRouter(prefix="/admin", tags=["Admin"])
security = HTTPBearer()
logger = logging.getLogger(__name__)

SECRET_KEY = settings.JWT_SECRET
ALGORITHM = "HS256"
ADMIN_PASSWORD = settings.ADMIN_PASSWORD


class AdminLoginRequest(BaseModel):
    password: str


class NetworkCreate(BaseModel):
    name: str
    description: str = ""


class NetworkUpdate(BaseModel):
    new_name: str
    description: Optional[str] = None


class NetworkAssignRequest(BaseModel):
    store_ids: List[str]
    network_name: str


async def get_admin_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Verify admin token - accepts both old admin tokens and user tokens with admin role"""
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        
        if payload.get("role") == "admin":
            return payload
        
        user_id = payload.get("sub")
        if user_id and user_id != "admin":
            user = await db.users.find_one({"id": user_id}, {"_id": 0})
            if user:
                user_role = user.get("role", "read")
                if user["email"].lower() in [e.lower() for e in ADMIN_EMAILS]:
                    user_role = "admin"
                if user_role == "admin":
                    return {"sub": user_id, "role": "admin", "email": user["email"]}
        
        raise HTTPException(status_code=403, detail="Admin access required")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Admin token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid admin token")


@router.post("/login")
async def admin_login(request: AdminLoginRequest):
    """Admin login for inventory management"""
    if request.password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid admin password")
    
    expire = datetime.now(timezone.utc) + timedelta(hours=8)
    payload = {"sub": "admin", "role": "admin", "exp": expire}
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    
    return {"access_token": token, "token_type": "bearer", "role": "admin"}


# ============== INVENTORY MANAGEMENT ==============

@router.get("/inventory")
async def get_admin_inventory(
    country_id: Optional[str] = None,
    page: int = 1,
    limit: int = 50,
    admin: dict = Depends(get_admin_user)
):
    """Get inventory for admin management"""
    query = {"country_id": country_id} if country_id else {}
    skip = (page - 1) * limit
    
    total = await db.stores.count_documents(query)
    stores = await db.stores.find(query, {"_id": 0}).skip(skip).limit(limit).to_list(limit)
    
    return {
        "stores": stores,
        "total": total,
        "page": page,
        "pages": (total + limit - 1) // limit
    }


@router.put("/inventory/{store_id}")
async def update_inventory(store_id: str, updates: dict, admin: dict = Depends(get_admin_user)):
    """Update store inventory data"""
    allowed_fields = ["weekly_impressions", "amc_data", "business_hours", "active", "contact_class", "screen_count", "brand", "state"]
    update_data = {k: v for k, v in updates.items() if k in allowed_fields}
    
    if "weekly_impressions" in update_data:
        update_data["contact_class"] = get_contact_class(update_data["weekly_impressions"])
    
    result = await db.stores.update_one({"id": store_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Store not found")
    
    return {"status": "updated"}


@router.delete("/inventory/clear")
async def clear_all_inventory(admin: dict = Depends(get_admin_user)):
    """Clear all store inventory"""
    result = await db.stores.delete_many({})
    return {"deleted": result.deleted_count}


@router.get("/inventory/stats")
async def get_inventory_stats(admin: dict = Depends(get_admin_user)):
    """Get inventory statistics"""
    total_stores = await db.stores.count_documents({})
    active_stores = await db.stores.count_documents({"active": True})
    
    countries = await db.countries.find({}, {"_id": 0}).to_list(100)
    country_stats = []
    for country in countries:
        count = await db.stores.count_documents({"country_id": country["id"]})
        stores = await db.stores.find({"country_id": country["id"]}, {"_id": 0, "weekly_impressions": 1}).to_list(10000)
        total_imp = sum(s.get("weekly_impressions", 0) for s in stores)
        country_stats.append({
            "country": country["name"],
            "code": country["code"],
            "stores": count,
            "weekly_impressions": total_imp
        })
    
    mm_count = await db.stores.count_documents({"brand": "MediaMarkt"})
    saturn_count = await db.stores.count_documents({"brand": "Saturn"})
    
    class_stats = {}
    for cls in [1, 2, 3, 4]:
        class_stats[f"class_{cls}"] = await db.stores.count_documents({"contact_class": cls})
    
    return {
        "total_stores": total_stores,
        "active_stores": active_stores,
        "by_country": country_stats,
        "by_brand": {"MediaMarkt": mm_count, "Saturn": saturn_count},
        "by_contact_class": class_stats
    }


# ============== USER MANAGEMENT ==============

@router.get("/users")
async def get_all_users(admin: dict = Depends(get_admin_user)):
    """Get all users"""
    users = await db.users.find({}, {"_id": 0, "password": 0, "password_hash": 0}).to_list(1000)
    for u in users:
        u.setdefault("role", "read")
    return users


@router.put("/users/{user_id}/role")
async def update_user_role(user_id: str, role_update: UserRoleUpdate, admin: dict = Depends(get_admin_user)):
    """Update user role"""
    if role_update.role not in USER_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Must be one of: {USER_ROLES}")
    
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    result = await db.users.update_one({"id": user_id}, {"$set": {"role": role_update.role}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"status": "updated", "user_id": user_id, "role": role_update.role}


@router.delete("/users/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(get_admin_user)):
    """Delete a user"""
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"status": "deleted", "user_id": user_id}


@router.post("/expire-reservations")
async def trigger_reservation_expiry(admin: dict = Depends(get_admin_user)):
    """Manually trigger check for expired reservations"""
    one_week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    
    expired_campaigns = await db.campaigns.find({
        "status": "reserved",
        "$or": [
            {"status_updated_at": {"$lt": one_week_ago}},
            {"status_updated_at": None, "created_at": {"$lt": one_week_ago}}
        ]
    }, {"_id": 0, "id": 1, "name": 1}).to_list(1000)
    
    if not expired_campaigns:
        return {
            "message": "Keine abgelaufenen Reservierungen gefunden",
            "expired_count": 0,
            "campaigns": []
        }
    
    campaign_ids = [c["id"] for c in expired_campaigns]
    result = await db.campaigns.update_many(
        {"id": {"$in": campaign_ids}},
        {"$set": {
            "status": "draft",
            "status_updated_at": datetime.now(timezone.utc).isoformat(),
            "reservation_expired": True,
            "reservation_expired_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    return {
        "message": f"{result.modified_count} Reservierungen auf 'Geplant' zurückgesetzt",
        "expired_count": result.modified_count,
        "campaigns": [{"id": c["id"], "name": c["name"]} for c in expired_campaigns]
    }


# ============== SYSTEM SETTINGS ==============

@router.get("/system-settings", response_model=SystemSettingsResponse)
async def get_system_settings(admin: dict = Depends(get_admin_user)):
    """Get global system settings"""
    settings = await db.system_settings.find_one({"id": "global"}, {"_id": 0})
    if not settings:
        return SystemSettingsResponse()
    return SystemSettingsResponse(**settings)


@router.put("/system-settings", response_model=SystemSettingsResponse)
async def update_system_settings(settings: SystemSettingsUpdate, admin: dict = Depends(get_admin_user)):
    """Update global system settings"""
    update_data = {}
    if settings.impression_reduction_percent is not None:
        update_data["impression_reduction_percent"] = settings.impression_reduction_percent
    
    if update_data:
        await db.system_settings.update_one({"id": "global"}, {"$set": update_data}, upsert=True)
    
    updated = await db.system_settings.find_one({"id": "global"}, {"_id": 0})
    if not updated:
        return SystemSettingsResponse()
    return SystemSettingsResponse(**updated)


# ============== NETWORK MANAGEMENT ==============

@router.get("/networks")
async def get_networks(admin: dict = Depends(get_admin_user)):
    """Get all networks with store counts"""
    pipeline = [
        {"$group": {"_id": "$network", "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}}
    ]
    results = await db.stores.aggregate(pipeline).to_list(100)
    
    saved_networks = await db.networks.find({}, {"_id": 0}).to_list(100)
    saved_network_names = {n["name"] for n in saved_networks}
    
    networks = []
    for r in results:
        network_name = r["_id"] or "Nicht zugeordnet"
        desc = ""
        for sn in saved_networks:
            if sn["name"] == network_name:
                desc = sn.get("description", "")
                break
        networks.append({
            "id": network_name.replace(" ", "_").lower(),
            "name": network_name,
            "description": desc,
            "store_count": r["count"]
        })
    
    existing_names = {n["name"] for n in networks}
    for sn in saved_networks:
        if sn["name"] not in existing_names:
            networks.append({
                "id": sn.get("id", sn["name"].replace(" ", "_").lower()),
                "name": sn["name"],
                "description": sn.get("description", ""),
                "store_count": 0
            })
    
    return networks


@router.post("/networks")
async def create_network(network: NetworkCreate, admin: dict = Depends(get_admin_user)):
    """Create a new network"""
    network_id = str(uuid.uuid4())
    network_data = {
        "id": network_id,
        "name": network.name,
        "description": network.description
    }
    await db.networks.insert_one(network_data)
    return {"id": network_id, "name": network.name, "description": network.description, "store_count": 0}


@router.delete("/networks/{network_name}")
async def delete_network(network_name: str, admin: dict = Depends(get_admin_user)):
    """Delete a network"""
    await db.stores.update_many({"network": network_name}, {"$set": {"network": "Nicht zugeordnet"}})
    await db.networks.delete_one({"name": network_name})
    return {"status": "deleted", "network": network_name}


@router.put("/networks/{network_name}")
async def rename_network(network_name: str, update: NetworkUpdate, admin: dict = Depends(get_admin_user)):
    """Rename a network - updates both networks collection and all stores with this network"""
    # Check if new name already exists (unless it's the same name)
    if update.new_name != network_name:
        existing = await db.networks.find_one({"name": update.new_name})
        if existing:
            raise HTTPException(status_code=400, detail=f"Netz '{update.new_name}' existiert bereits")
    
    # Update the network in networks collection
    update_data = {"name": update.new_name}
    if update.description is not None:
        update_data["description"] = update.description
    
    network_result = await db.networks.update_one(
        {"name": network_name},
        {"$set": update_data}
    )
    
    # Update all stores that have this network
    stores_result = await db.stores.update_many(
        {"network": network_name},
        {"$set": {"network": update.new_name}}
    )
    
    return {
        "status": "renamed",
        "old_name": network_name,
        "new_name": update.new_name,
        "stores_updated": stores_result.modified_count
    }


@router.post("/networks/assign")
async def assign_stores_to_network(request: NetworkAssignRequest, admin: dict = Depends(get_admin_user)):
    """Assign stores to a network by store IDs"""
    result = await db.stores.update_many(
        {"id": {"$in": request.store_ids}},
        {"$set": {"network": request.network_name}}
    )
    return {
        "status": "assigned",
        "network": request.network_name,
        "updated_count": result.modified_count
    }


@router.post("/networks/assign-csv")
async def assign_stores_to_network_csv(
    file: UploadFile = File(...),
    network_name: str = Form(...),
    admin: dict = Depends(get_admin_user)
):
    """Assign stores to a network via CSV upload"""
    content = await file.read()
    
    try:
        try:
            df = pd.read_csv(BytesIO(content))
            first_col = df.columns[0] if len(df.columns) > 0 else ""
            if str(first_col).startswith(('MMS', 'SP-', 'mms')) or str(first_col).replace('-','').replace('_','').isalnum():
                df = pd.read_csv(BytesIO(content), header=None, names=['store_id'])
        except:
            df = pd.read_csv(BytesIO(content), header=None, names=['store_id'])
        
        raw_ids = df.iloc[:, 0].dropna().astype(str).tolist()
        
        store_ids = []
        if raw_ids:
            cleaned_ids = []
            for raw_id in raw_ids:
                raw_id = str(raw_id).strip()
                cleaned_id = raw_id[4:] if raw_id.upper().startswith('MMS-') else raw_id
                cleaned_ids.append(cleaned_id)
            
            stores = await db.stores.find({"external_id": {"$in": cleaned_ids}}, {"_id": 0, "id": 1}).to_list(10000)
            store_ids = [s["id"] for s in stores]
            
            if not store_ids:
                converted_patterns = []
                for raw_id in raw_ids:
                    numeric_part = ''.join(filter(str.isdigit, str(raw_id)))
                    if numeric_part and len(numeric_part) >= 4:
                        numeric_part = numeric_part[:6].zfill(6)
                        converted_patterns.append(numeric_part)
                
                if converted_patterns:
                    regex_patterns = [{"external_id": {"$regex": f".*{num}.*"}} for num in set(converted_patterns)]
                    stores = await db.stores.find({"$or": regex_patterns}, {"_id": 0, "id": 1}).to_list(10000)
                    store_ids = [s["id"] for s in stores]
        
        if not store_ids:
            return {"status": "error", "message": "Keine Stores gefunden", "count": 0}
        
        result = await db.stores.update_many({"id": {"$in": store_ids}}, {"$set": {"network": network_name}})
        
        existing = await db.networks.find_one({"name": network_name})
        if not existing:
            await db.networks.insert_one({
                "id": str(uuid.uuid4()),
                "name": network_name,
                "description": ""
            })
        
        return {
            "status": "assigned",
            "network": network_name,
            "csv_rows": len(raw_ids),
            "stores_found": len(store_ids),
            "updated_count": result.modified_count
        }
    except Exception as e:
        logger.error(f"Network CSV assignment error: {str(e)}")
        raise HTTPException(status_code=400, detail=f"CSV Fehler: {str(e)}")

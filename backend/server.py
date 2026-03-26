from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Query
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Any
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt
import pandas as pd
from io import BytesIO
import json

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Config
SECRET_KEY = os.environ.get('JWT_SECRET', 'dooh-planner-secret-key-2024')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

app = FastAPI(title="DOOH Planning Tool API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============== MODELS ==============

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    created_at: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class CountryCreate(BaseModel):
    name: str
    currency: str = "EUR"
    code: str

class CountryResponse(BaseModel):
    id: str
    name: str
    currency: str
    code: str

class StoreCreate(BaseModel):
    name: str
    country_id: str
    city: str
    zip: str
    lat: float
    lng: float
    street: Optional[str] = ""
    street_number: Optional[str] = ""
    external_id: Optional[str] = ""

class StoreResponse(BaseModel):
    id: str
    name: str
    country_id: str
    city: str
    zip: str
    lat: float
    lng: float
    street: str
    street_number: str
    external_id: str

class CustomerCreate(BaseModel):
    name: str
    email: Optional[str] = ""
    company: Optional[str] = ""

class CustomerResponse(BaseModel):
    id: str
    name: str
    email: str
    company: str

class CampaignCreate(BaseModel):
    customer_id: str
    name: str
    start_date: str
    end_date: str
    country_id: str

class CampaignResponse(BaseModel):
    id: str
    customer_id: str
    name: str
    start_date: str
    end_date: str
    country_id: str
    status: str
    created_at: str

class LineItemCreate(BaseModel):
    campaign_id: str
    name: str
    type: str = "standard"
    start_date: str
    end_date: str
    spot_length: int = 10  # 10, 15, 20, 25, 30
    targeting_time: bool = False
    targeting_geo: bool = False
    selected_stores: List[str] = []

class LineItemResponse(BaseModel):
    id: str
    campaign_id: str
    name: str
    type: str
    start_date: str
    end_date: str
    spot_length: int
    targeting_time: bool
    targeting_geo: bool
    selected_stores: List[str]
    playouts: int
    impressions: int
    cpm: float
    gross_price: float
    status: str

class CPMSettingsCreate(BaseModel):
    country_id: str
    base_cpm_10s: float

class CPMSettingsResponse(BaseModel):
    id: str
    country_id: str
    base_cpm_10s: float

class SurchargeCreate(BaseModel):
    country_id: str
    name: str
    type: str  # fixed_cpm, percentage
    value: float
    condition_type: str  # time, geo, season
    active: bool = True

class SurchargeResponse(BaseModel):
    id: str
    country_id: str
    name: str
    type: str
    value: float
    condition_type: str
    active: bool

class SeasonRuleCreate(BaseModel):
    country_id: str
    name: str
    start_month: int
    end_month: int
    multiplier: float

class SeasonRuleResponse(BaseModel):
    id: str
    country_id: str
    name: str
    start_month: int
    end_month: int
    multiplier: float

class LoopSettingsCreate(BaseModel):
    country_id: str
    loop_length_seconds: int = 600
    ad_share_percentage: float = 20.0

class LoopSettingsResponse(BaseModel):
    id: str
    country_id: str
    loop_length_seconds: int
    ad_share_percentage: float

class MultiplierCreate(BaseModel):
    store_id: str
    datetime: str
    multiplier_value: float

class AvailabilityCreate(BaseModel):
    store_id: str
    datetime: str
    total_slots: int
    booked_slots: int = 0

class ReservationCreate(BaseModel):
    line_item_id: str
    store_id: str
    datetime: str
    reserved_slots: int

class ReservationResponse(BaseModel):
    id: str
    line_item_id: str
    store_id: str
    datetime: str
    reserved_slots: int
    expires_at: str

# ============== AUTH HELPERS ==============

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_access_token(user_id: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)
    payload = {"sub": user_id, "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

# ============== AUTH ROUTES ==============

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user: UserCreate):
    existing = await db.users.find_one({"email": user.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "email": user.email,
        "name": user.name,
        "password_hash": hash_password(user.password),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    
    token = create_access_token(user_id)
    return TokenResponse(
        access_token=token,
        user=UserResponse(id=user_id, email=user.email, name=user.name, created_at=user_doc["created_at"])
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_access_token(user["id"])
    return TokenResponse(
        access_token=token,
        user=UserResponse(id=user["id"], email=user["email"], name=user["name"], created_at=user["created_at"])
    )

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return UserResponse(id=user["id"], email=user["email"], name=user["name"], created_at=user["created_at"])

# ============== COUNTRIES ==============

@api_router.post("/countries", response_model=CountryResponse)
async def create_country(country: CountryCreate, user: dict = Depends(get_current_user)):
    country_id = str(uuid.uuid4())
    doc = {"id": country_id, **country.model_dump()}
    await db.countries.insert_one(doc)
    return CountryResponse(**doc)

@api_router.get("/countries", response_model=List[CountryResponse])
async def get_countries(user: dict = Depends(get_current_user)):
    countries = await db.countries.find({}, {"_id": 0}).to_list(1000)
    return [CountryResponse(**c) for c in countries]

@api_router.delete("/countries/{country_id}")
async def delete_country(country_id: str, user: dict = Depends(get_current_user)):
    result = await db.countries.delete_one({"id": country_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Country not found")
    return {"status": "deleted"}

# ============== STORES ==============

@api_router.post("/stores", response_model=StoreResponse)
async def create_store(store: StoreCreate, user: dict = Depends(get_current_user)):
    store_id = str(uuid.uuid4())
    doc = {"id": store_id, **store.model_dump()}
    await db.stores.insert_one(doc)
    return StoreResponse(**doc)

@api_router.get("/stores", response_model=List[StoreResponse])
async def get_stores(
    country_id: Optional[str] = None,
    city: Optional[str] = None,
    zip: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    if country_id:
        query["country_id"] = country_id
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    if zip:
        query["zip"] = zip
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    return [StoreResponse(**s) for s in stores]

@api_router.delete("/stores/{store_id}")
async def delete_store(store_id: str, user: dict = Depends(get_current_user)):
    result = await db.stores.delete_one({"id": store_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Store not found")
    return {"status": "deleted"}

# ============== CUSTOMERS ==============

@api_router.post("/customers", response_model=CustomerResponse)
async def create_customer(customer: CustomerCreate, user: dict = Depends(get_current_user)):
    customer_id = str(uuid.uuid4())
    doc = {"id": customer_id, **customer.model_dump()}
    await db.customers.insert_one(doc)
    return CustomerResponse(**doc)

@api_router.get("/customers", response_model=List[CustomerResponse])
async def get_customers(user: dict = Depends(get_current_user)):
    customers = await db.customers.find({}, {"_id": 0}).to_list(1000)
    return [CustomerResponse(**c) for c in customers]

@api_router.delete("/customers/{customer_id}")
async def delete_customer(customer_id: str, user: dict = Depends(get_current_user)):
    result = await db.customers.delete_one({"id": customer_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Customer not found")
    return {"status": "deleted"}

# ============== CPM SETTINGS ==============

@api_router.post("/cpm-settings", response_model=CPMSettingsResponse)
async def create_cpm_settings(settings: CPMSettingsCreate, user: dict = Depends(get_current_user)):
    existing = await db.cpm_settings.find_one({"country_id": settings.country_id})
    if existing:
        await db.cpm_settings.update_one({"country_id": settings.country_id}, {"$set": settings.model_dump()})
        return CPMSettingsResponse(id=existing.get("id", str(uuid.uuid4())), **settings.model_dump())
    
    settings_id = str(uuid.uuid4())
    doc = {"id": settings_id, **settings.model_dump()}
    await db.cpm_settings.insert_one(doc)
    return CPMSettingsResponse(**doc)

@api_router.get("/cpm-settings", response_model=List[CPMSettingsResponse])
async def get_cpm_settings(user: dict = Depends(get_current_user)):
    settings = await db.cpm_settings.find({}, {"_id": 0}).to_list(100)
    return [CPMSettingsResponse(**s) for s in settings]

# ============== SURCHARGES ==============

@api_router.post("/surcharges", response_model=SurchargeResponse)
async def create_surcharge(surcharge: SurchargeCreate, user: dict = Depends(get_current_user)):
    surcharge_id = str(uuid.uuid4())
    doc = {"id": surcharge_id, **surcharge.model_dump()}
    await db.surcharges.insert_one(doc)
    return SurchargeResponse(**doc)

@api_router.get("/surcharges", response_model=List[SurchargeResponse])
async def get_surcharges(country_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"country_id": country_id} if country_id else {}
    surcharges = await db.surcharges.find(query, {"_id": 0}).to_list(1000)
    return [SurchargeResponse(**s) for s in surcharges]

@api_router.put("/surcharges/{surcharge_id}", response_model=SurchargeResponse)
async def update_surcharge(surcharge_id: str, surcharge: SurchargeCreate, user: dict = Depends(get_current_user)):
    result = await db.surcharges.update_one({"id": surcharge_id}, {"$set": surcharge.model_dump()})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Surcharge not found")
    return SurchargeResponse(id=surcharge_id, **surcharge.model_dump())

@api_router.delete("/surcharges/{surcharge_id}")
async def delete_surcharge(surcharge_id: str, user: dict = Depends(get_current_user)):
    result = await db.surcharges.delete_one({"id": surcharge_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Surcharge not found")
    return {"status": "deleted"}

# ============== SEASON RULES ==============

@api_router.post("/season-rules", response_model=SeasonRuleResponse)
async def create_season_rule(rule: SeasonRuleCreate, user: dict = Depends(get_current_user)):
    rule_id = str(uuid.uuid4())
    doc = {"id": rule_id, **rule.model_dump()}
    await db.season_rules.insert_one(doc)
    return SeasonRuleResponse(**doc)

@api_router.get("/season-rules", response_model=List[SeasonRuleResponse])
async def get_season_rules(country_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"country_id": country_id} if country_id else {}
    rules = await db.season_rules.find(query, {"_id": 0}).to_list(1000)
    return [SeasonRuleResponse(**r) for r in rules]

@api_router.delete("/season-rules/{rule_id}")
async def delete_season_rule(rule_id: str, user: dict = Depends(get_current_user)):
    result = await db.season_rules.delete_one({"id": rule_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Season rule not found")
    return {"status": "deleted"}

# ============== LOOP SETTINGS ==============

@api_router.post("/loop-settings", response_model=LoopSettingsResponse)
async def create_loop_settings(settings: LoopSettingsCreate, user: dict = Depends(get_current_user)):
    existing = await db.loop_settings.find_one({"country_id": settings.country_id})
    if existing:
        await db.loop_settings.update_one({"country_id": settings.country_id}, {"$set": settings.model_dump()})
        return LoopSettingsResponse(id=existing.get("id", str(uuid.uuid4())), **settings.model_dump())
    
    settings_id = str(uuid.uuid4())
    doc = {"id": settings_id, **settings.model_dump()}
    await db.loop_settings.insert_one(doc)
    return LoopSettingsResponse(**doc)

@api_router.get("/loop-settings", response_model=List[LoopSettingsResponse])
async def get_loop_settings(user: dict = Depends(get_current_user)):
    settings = await db.loop_settings.find({}, {"_id": 0}).to_list(100)
    return [LoopSettingsResponse(**s) for s in settings]

# ============== CAMPAIGNS ==============

@api_router.post("/campaigns", response_model=CampaignResponse)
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

@api_router.get("/campaigns", response_model=List[CampaignResponse])
async def get_campaigns(customer_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"customer_id": customer_id} if customer_id else {}
    campaigns = await db.campaigns.find(query, {"_id": 0}).to_list(1000)
    return [CampaignResponse(**c) for c in campaigns]

@api_router.get("/campaigns/{campaign_id}", response_model=CampaignResponse)
async def get_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return CampaignResponse(**campaign)

@api_router.put("/campaigns/{campaign_id}", response_model=CampaignResponse)
async def update_campaign(campaign_id: str, campaign: CampaignCreate, user: dict = Depends(get_current_user)):
    result = await db.campaigns.update_one({"id": campaign_id}, {"$set": campaign.model_dump()})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    updated = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    return CampaignResponse(**updated)

@api_router.delete("/campaigns/{campaign_id}")
async def delete_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    await db.line_items.delete_many({"campaign_id": campaign_id})
    result = await db.campaigns.delete_one({"id": campaign_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": "deleted"}

# ============== PRICING CALCULATION ==============

async def calculate_line_item_pricing(
    country_id: str,
    start_date: str,
    end_date: str,
    spot_length: int,
    selected_stores: List[str],
    targeting_time: bool,
    targeting_geo: bool
) -> dict:
    """Calculate playouts, impressions, CPM, and gross price for a line item"""
    
    # Get loop settings for country (default if not set)
    loop_settings = await db.loop_settings.find_one({"country_id": country_id}, {"_id": 0})
    loop_length_seconds = loop_settings["loop_length_seconds"] if loop_settings else 600
    ad_share_percentage = loop_settings["ad_share_percentage"] if loop_settings else 20.0
    
    # Get CPM settings
    cpm_settings = await db.cpm_settings.find_one({"country_id": country_id}, {"_id": 0})
    base_cpm_10s = cpm_settings["base_cpm_10s"] if cpm_settings else 10.0
    
    # Calculate base CPM based on spot length
    base_cpm = base_cpm_10s * (spot_length / 10)
    
    # Get surcharges
    surcharges = await db.surcharges.find({"country_id": country_id, "active": True}, {"_id": 0}).to_list(100)
    
    cpm = base_cpm
    for surcharge in surcharges:
        if surcharge["condition_type"] == "time" and targeting_time:
            if surcharge["type"] == "fixed_cpm":
                cpm += surcharge["value"]
            elif surcharge["type"] == "percentage":
                cpm += cpm * (surcharge["value"] / 100)
        elif surcharge["condition_type"] == "geo" and targeting_geo:
            if surcharge["type"] == "fixed_cpm":
                cpm += surcharge["value"]
            elif surcharge["type"] == "percentage":
                cpm += cpm * (surcharge["value"] / 100)
    
    # Apply seasonal multiplier
    start = datetime.fromisoformat(start_date.replace('Z', '+00:00') if 'Z' in start_date else start_date)
    season_rules = await db.season_rules.find({"country_id": country_id}, {"_id": 0}).to_list(100)
    seasonal_multiplier = 1.0
    for rule in season_rules:
        if rule["start_month"] <= start.month <= rule["end_month"]:
            seasonal_multiplier = max(seasonal_multiplier, rule["multiplier"])
    
    cpm *= seasonal_multiplier
    
    # Calculate duration in days
    end = datetime.fromisoformat(end_date.replace('Z', '+00:00') if 'Z' in end_date else end_date)
    days = max(1, (end - start).days + 1)
    
    # Operating hours (assume 12 hours per day)
    hours = 12
    
    # Number of stores
    num_stores = len(selected_stores) if selected_stores else 1
    
    # Slots per loop
    slots_per_loop = (loop_length_seconds * (ad_share_percentage / 100)) / spot_length
    
    # Playouts
    playouts = int(slots_per_loop * hours * days * num_stores)
    
    # Get average multiplier for selected stores (default 1.0)
    avg_multiplier = 1.0
    if selected_stores:
        multipliers = await db.multipliers.find({"store_id": {"$in": selected_stores}}, {"_id": 0}).to_list(10000)
        if multipliers:
            avg_multiplier = sum(m["multiplier_value"] for m in multipliers) / len(multipliers)
    
    # Impressions
    impressions = int(playouts * avg_multiplier)
    
    # Gross price
    gross_price = round((impressions / 1000) * cpm, 2)
    
    return {
        "playouts": playouts,
        "impressions": impressions,
        "cpm": round(cpm, 2),
        "gross_price": gross_price,
        "slots_per_loop": round(slots_per_loop, 2),
        "days": days,
        "hours": hours,
        "num_stores": num_stores,
        "avg_multiplier": round(avg_multiplier, 2)
    }

# ============== LINE ITEMS ==============

@api_router.post("/line-items", response_model=LineItemResponse)
async def create_line_item(line_item: LineItemCreate, user: dict = Depends(get_current_user)):
    # Get campaign to get country_id
    campaign = await db.campaigns.find_one({"id": line_item.campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    # Calculate pricing
    pricing = await calculate_line_item_pricing(
        campaign["country_id"],
        line_item.start_date,
        line_item.end_date,
        line_item.spot_length,
        line_item.selected_stores,
        line_item.targeting_time,
        line_item.targeting_geo
    )
    
    # Check minimum price
    if pricing["gross_price"] < 3000:
        pass  # Allow for now, but flag it
    
    line_item_id = str(uuid.uuid4())
    doc = {
        "id": line_item_id,
        **line_item.model_dump(),
        **pricing,
        "status": "draft"
    }
    await db.line_items.insert_one(doc)
    return LineItemResponse(**doc)

@api_router.get("/line-items", response_model=List[LineItemResponse])
async def get_line_items(campaign_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"campaign_id": campaign_id} if campaign_id else {}
    line_items = await db.line_items.find(query, {"_id": 0}).to_list(1000)
    return [LineItemResponse(**li) for li in line_items]

@api_router.get("/line-items/{line_item_id}", response_model=LineItemResponse)
async def get_line_item(line_item_id: str, user: dict = Depends(get_current_user)):
    line_item = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    if not line_item:
        raise HTTPException(status_code=404, detail="Line item not found")
    return LineItemResponse(**line_item)

@api_router.put("/line-items/{line_item_id}", response_model=LineItemResponse)
async def update_line_item(line_item_id: str, line_item: LineItemCreate, user: dict = Depends(get_current_user)):
    existing = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Line item not found")
    
    campaign = await db.campaigns.find_one({"id": line_item.campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    pricing = await calculate_line_item_pricing(
        campaign["country_id"],
        line_item.start_date,
        line_item.end_date,
        line_item.spot_length,
        line_item.selected_stores,
        line_item.targeting_time,
        line_item.targeting_geo
    )
    
    update_data = {**line_item.model_dump(), **pricing}
    await db.line_items.update_one({"id": line_item_id}, {"$set": update_data})
    
    updated = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    return LineItemResponse(**updated)

@api_router.delete("/line-items/{line_item_id}")
async def delete_line_item(line_item_id: str, user: dict = Depends(get_current_user)):
    result = await db.line_items.delete_one({"id": line_item_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Line item not found")
    return {"status": "deleted"}

# ============== PRICING PREVIEW ==============

class PricingPreviewRequest(BaseModel):
    country_id: str
    start_date: str
    end_date: str
    spot_length: int = 10
    selected_stores: List[str] = []
    targeting_time: bool = False
    targeting_geo: bool = False

@api_router.post("/pricing/preview")
async def preview_pricing(
    request: PricingPreviewRequest,
    user: dict = Depends(get_current_user)
):
    pricing = await calculate_line_item_pricing(
        request.country_id, request.start_date, request.end_date, request.spot_length,
        request.selected_stores, request.targeting_time, request.targeting_geo
    )
    return pricing

# ============== MULTIPLIERS ==============

@api_router.post("/multipliers/bulk")
async def bulk_create_multipliers(multipliers: List[MultiplierCreate], user: dict = Depends(get_current_user)):
    docs = [{"id": str(uuid.uuid4()), **m.model_dump()} for m in multipliers]
    if docs:
        await db.multipliers.insert_many(docs)
    return {"created": len(docs)}

@api_router.get("/multipliers")
async def get_multipliers(store_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"store_id": store_id} if store_id else {}
    multipliers = await db.multipliers.find(query, {"_id": 0}).to_list(10000)
    return multipliers

# ============== AVAILABILITY ==============

@api_router.post("/availability/bulk")
async def bulk_create_availability(availability: List[AvailabilityCreate], user: dict = Depends(get_current_user)):
    docs = [{"id": str(uuid.uuid4()), **a.model_dump()} for a in availability]
    if docs:
        await db.availability.insert_many(docs)
    return {"created": len(docs)}

@api_router.get("/availability")
async def get_availability(
    store_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    if store_id:
        query["store_id"] = store_id
    availability = await db.availability.find(query, {"_id": 0}).to_list(10000)
    return availability

# ============== RESERVATIONS ==============

@api_router.post("/reservations", response_model=ReservationResponse)
async def create_reservation(reservation: ReservationCreate, user: dict = Depends(get_current_user)):
    reservation_id = str(uuid.uuid4())
    expires_at = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
    doc = {
        "id": reservation_id,
        **reservation.model_dump(),
        "expires_at": expires_at
    }
    await db.reservations.insert_one(doc)
    return ReservationResponse(**doc)

@api_router.get("/reservations", response_model=List[ReservationResponse])
async def get_reservations(line_item_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"line_item_id": line_item_id} if line_item_id else {}
    reservations = await db.reservations.find(query, {"_id": 0}).to_list(1000)
    return [ReservationResponse(**r) for r in reservations]

# ============== FORECAST DASHBOARD ==============

@api_router.get("/forecast/summary")
async def get_forecast_summary(
    country_id: Optional[str] = None,
    city: Optional[str] = None,
    store_id: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    # Get stores based on filters
    store_query = {}
    if country_id:
        store_query["country_id"] = country_id
    if city:
        store_query["city"] = {"$regex": city, "$options": "i"}
    if store_id:
        store_query["id"] = store_id
    
    stores = await db.stores.find(store_query, {"_id": 0}).to_list(10000)
    store_ids = [s["id"] for s in stores]
    
    if not store_ids:
        return {
            "total_inventory": 0,
            "booked_inventory": 0,
            "remaining_inventory": 0,
            "fill_rate": 0,
            "revenue_potential": 0,
            "stores_count": 0
        }
    
    # Get availability for these stores
    availability = await db.availability.find({"store_id": {"$in": store_ids}}, {"_id": 0}).to_list(100000)
    
    # Calculate totals
    total_slots = sum(a.get("total_slots", 0) for a in availability)
    booked_slots = sum(a.get("booked_slots", 0) for a in availability)
    
    # Get reservations
    reservations = await db.reservations.find({
        "store_id": {"$in": store_ids},
        "expires_at": {"$gt": datetime.now(timezone.utc).isoformat()}
    }, {"_id": 0}).to_list(100000)
    reserved_slots = sum(r.get("reserved_slots", 0) for r in reservations)
    
    remaining = max(0, total_slots - booked_slots - reserved_slots)
    fill_rate = (booked_slots / total_slots * 100) if total_slots > 0 else 0
    
    # Get CPM for revenue calculation
    cpm_settings = await db.cpm_settings.find_one({"country_id": country_id} if country_id else {}, {"_id": 0})
    base_cpm = cpm_settings["base_cpm_10s"] if cpm_settings else 10.0
    
    # Revenue potential (remaining slots * avg impressions * CPM)
    revenue_potential = (remaining * 1.0 / 1000) * base_cpm
    
    return {
        "total_inventory": total_slots,
        "booked_inventory": booked_slots,
        "reserved_inventory": reserved_slots,
        "remaining_inventory": remaining,
        "fill_rate": round(fill_rate, 2),
        "revenue_potential": round(revenue_potential, 2),
        "stores_count": len(stores)
    }

@api_router.get("/forecast/time-series")
async def get_forecast_time_series(
    country_id: Optional[str] = None,
    days: int = 30,
    user: dict = Depends(get_current_user)
):
    # Generate mock time series data for now (real implementation would query actual data)
    import random
    data = []
    base_date = datetime.now(timezone.utc)
    
    for i in range(days):
        date = base_date + timedelta(days=i)
        total = random.randint(1000, 5000)
        booked = random.randint(int(total * 0.3), int(total * 0.8))
        data.append({
            "date": date.strftime("%Y-%m-%d"),
            "total": total,
            "booked": booked,
            "fill_rate": round(booked / total * 100, 1),
            "revenue": round((total - booked) * 0.01 * 10, 2)
        })
    
    return data

@api_router.get("/forecast/heatmap")
async def get_forecast_heatmap(
    country_id: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    # Get stores
    query = {"country_id": country_id} if country_id else {}
    stores = await db.stores.find(query, {"_id": 0}).to_list(100)
    
    # Generate heatmap data (hours vs stores)
    import random
    data = []
    hours = list(range(8, 21))  # 8 AM to 8 PM
    
    for store in stores[:20]:  # Limit to 20 stores
        for hour in hours:
            fill = random.randint(20, 100)
            data.append({
                "store": store["name"][:20],
                "store_id": store["id"],
                "hour": hour,
                "fill_rate": fill
            })
    
    return data

@api_router.get("/forecast/country-comparison")
async def get_country_comparison(user: dict = Depends(get_current_user)):
    countries = await db.countries.find({}, {"_id": 0}).to_list(100)
    
    import random
    data = []
    for country in countries:
        stores = await db.stores.count_documents({"country_id": country["id"]})
        data.append({
            "country": country["name"],
            "country_id": country["id"],
            "stores": stores,
            "total_inventory": stores * random.randint(100, 500),
            "booked": stores * random.randint(50, 200),
            "fill_rate": random.randint(40, 85),
            "revenue": round(random.uniform(10000, 100000), 2)
        })
    
    return data

# ============== DATA IMPORT ==============

@api_router.post("/import/stores")
async def import_stores(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    """Import stores from JSON/CSV/Excel file"""
    content = await file.read()
    
    try:
        if file.filename.endswith('.json'):
            data = json.loads(content.decode('utf-8'))
            players = data.get('players', data if isinstance(data, list) else [])
        elif file.filename.endswith('.csv'):
            df = pd.read_csv(BytesIO(content))
            players = df.to_dict('records')
        elif file.filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(BytesIO(content))
            players = df.to_dict('records')
        else:
            raise HTTPException(status_code=400, detail="Unsupported file format")
        
        # Process and insert stores
        created = 0
        for player in players:
            # Map JSON structure to our store model
            location = player.get('location', {})
            
            # Get or create country
            country_code = location.get('country_code', player.get('country_code', 'DE'))
            country = await db.countries.find_one({"code": country_code}, {"_id": 0})
            if not country:
                country_id = str(uuid.uuid4())
                country_name = {"DE": "Germany", "AT": "Austria", "CH": "Switzerland", "ES": "Spain", "TR": "Turkey"}.get(country_code, country_code)
                await db.countries.insert_one({
                    "id": country_id,
                    "name": country_name,
                    "code": country_code,
                    "currency": "EUR"
                })
            else:
                country_id = country["id"]
            
            store_doc = {
                "id": str(uuid.uuid4()),
                "external_id": player.get('id', ''),
                "name": player.get('name', location.get('name', 'Unknown')),
                "country_id": country_id,
                "city": location.get('city', player.get('city', '')),
                "zip": str(location.get('zip', player.get('zip', ''))),
                "lat": float(location.get('lat', player.get('lat', 0))),
                "lng": float(location.get('lon', location.get('lng', player.get('lng', 0)))),
                "street": location.get('street', player.get('street', '')),
                "street_number": str(location.get('street_number', player.get('street_number', '')))
            }
            
            # Check if store already exists by external_id
            existing = await db.stores.find_one({"external_id": store_doc["external_id"]})
            if not existing and store_doc["external_id"]:
                await db.stores.insert_one(store_doc)
                created += 1
            elif not store_doc["external_id"]:
                await db.stores.insert_one(store_doc)
                created += 1
            
            # Import AMC data as multipliers if present
            amc = player.get('amc', {})
            if amc:
                for day_key, hours_data in amc.items():
                    if isinstance(hours_data, dict):
                        for hour_key, value in hours_data.items():
                            if value and value > 0:
                                await db.multipliers.insert_one({
                                    "id": str(uuid.uuid4()),
                                    "store_id": store_doc["id"],
                                    "datetime": f"day{day_key}_hour{hour_key}",
                                    "multiplier_value": float(value)
                                })
        
        return {"created": created, "total_processed": len(players)}
    
    except Exception as e:
        logger.error(f"Import error: {str(e)}")
        raise HTTPException(status_code=400, detail=f"Import failed: {str(e)}")

@api_router.post("/import/multipliers")
async def import_multipliers(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    """Import multipliers from CSV/Excel file"""
    content = await file.read()
    
    try:
        if file.filename.endswith('.csv'):
            df = pd.read_csv(BytesIO(content))
        elif file.filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(BytesIO(content))
        else:
            raise HTTPException(status_code=400, detail="Unsupported file format. Use CSV or Excel.")
        
        created = 0
        for _, row in df.iterrows():
            doc = {
                "id": str(uuid.uuid4()),
                "store_id": str(row.get('store_id', '')),
                "datetime": str(row.get('datetime', '')),
                "multiplier_value": float(row.get('multiplier_value', row.get('multiplier', 1.0)))
            }
            await db.multipliers.insert_one(doc)
            created += 1
        
        return {"created": created}
    
    except Exception as e:
        logger.error(f"Import error: {str(e)}")
        raise HTTPException(status_code=400, detail=f"Import failed: {str(e)}")

# ============== EXPORT ==============

@api_router.get("/export/campaign/{campaign_id}")
async def export_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Export campaign as Excel offer"""
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    customer = await db.customers.find_one({"id": campaign["customer_id"]}, {"_id": 0})
    country = await db.countries.find_one({"id": campaign["country_id"]}, {"_id": 0})
    line_items = await db.line_items.find({"campaign_id": campaign_id}, {"_id": 0}).to_list(1000)
    
    # Create Excel file
    output = BytesIO()
    
    with pd.ExcelWriter(output, engine='xlsxwriter') as writer:
        # Campaign Overview sheet
        overview_data = {
            "Field": ["Client", "Agency", "Campaign", "Country", "Start Date", "End Date", "Status"],
            "Value": [
                customer["name"] if customer else "N/A",
                customer.get("company", "N/A") if customer else "N/A",
                campaign["name"],
                country["name"] if country else "N/A",
                campaign["start_date"],
                campaign["end_date"],
                campaign["status"]
            ]
        }
        df_overview = pd.DataFrame(overview_data)
        df_overview.to_excel(writer, sheet_name='Campaign Overview', index=False)
        
        # Line Items sheet
        if line_items:
            li_data = []
            for li in line_items:
                stores = await db.stores.find({"id": {"$in": li.get("selected_stores", [])}}, {"_id": 0}).to_list(1000)
                store_names = ", ".join([s["name"] for s in stores]) if stores else "All Stores"
                
                li_data.append({
                    "Name": li["name"],
                    "Type": li["type"],
                    "Start Date": li["start_date"],
                    "End Date": li["end_date"],
                    "Spot Length (sec)": li["spot_length"],
                    "Time Targeting": "Yes" if li["targeting_time"] else "No",
                    "Geo Targeting": "Yes" if li["targeting_geo"] else "No",
                    "Stores": store_names,
                    "Playouts": li["playouts"],
                    "Impressions": li["impressions"],
                    "CPM (€)": li["cpm"],
                    "Gross Price (€)": li["gross_price"]
                })
            
            df_items = pd.DataFrame(li_data)
            df_items.to_excel(writer, sheet_name='Line Items', index=False)
        
        # Summary sheet
        total_impressions = sum(li.get("impressions", 0) for li in line_items)
        total_price = sum(li.get("gross_price", 0) for li in line_items)
        avg_cpm = total_price / (total_impressions / 1000) if total_impressions > 0 else 0
        
        summary_data = {
            "Metric": ["Total Line Items", "Total Impressions", "Average CPM (€)", "Total Gross Price (€)"],
            "Value": [len(line_items), total_impressions, round(avg_cpm, 2), round(total_price, 2)]
        }
        df_summary = pd.DataFrame(summary_data)
        df_summary.to_excel(writer, sheet_name='Summary', index=False)
    
    output.seek(0)
    
    filename = f"Offer_{campaign['name'].replace(' ', '_')}_{datetime.now().strftime('%Y%m%d')}.xlsx"
    
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

# ============== STATS ==============

@api_router.get("/stats/overview")
async def get_stats_overview(user: dict = Depends(get_current_user)):
    """Get overview statistics for dashboard"""
    countries_count = await db.countries.count_documents({})
    stores_count = await db.stores.count_documents({})
    customers_count = await db.customers.count_documents({})
    campaigns_count = await db.campaigns.count_documents({})
    line_items = await db.line_items.find({}, {"_id": 0, "impressions": 1, "gross_price": 1}).to_list(10000)
    
    total_impressions = sum(li.get("impressions", 0) for li in line_items)
    total_revenue = sum(li.get("gross_price", 0) for li in line_items)
    
    return {
        "countries": countries_count,
        "stores": stores_count,
        "customers": customers_count,
        "campaigns": campaigns_count,
        "total_impressions": total_impressions,
        "total_revenue": round(total_revenue, 2)
    }

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

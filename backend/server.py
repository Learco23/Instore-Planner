from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Query, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Any, Dict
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
SECRET_KEY = os.environ.get('JWT_SECRET', 'mms-store-activator-secret-key-2024-secure')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24

# Admin Config
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'MMS-Admin-2024!')

app = FastAPI(title="MMS Store Activator API")
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# =============================================================================
# TABLE OF CONTENTS (Line Numbers approximate)
# =============================================================================
# Line ~60:   MODELS (Pydantic schemas)
# Line ~350:  AUTH HELPERS (password hashing, JWT tokens)
# Line ~370:  AUTH ROUTES (/auth/*)
# Line ~490:  COUNTRIES ROUTES (/countries/*)
# Line ~540:  STORES ROUTES (/stores/*)
# Line ~660:  CPM SETTINGS ROUTES (/cpm-settings/*)
# Line ~740:  CURRENCY ROUTES (/currency-settings/*)
# Line ~820:  SURCHARGES ROUTES (/surcharges/*)
# Line ~900:  CAMPAIGNS ROUTES (/campaigns/*)
# Line ~990:  BUSINESS LOGIC - get_blocked_inventory()
# Line ~1090: BUSINESS LOGIC - calculate_line_item_pricing()
# Line ~1500: LINE ITEMS ROUTES (/line-items/*)
# Line ~1830: PRICING ROUTES (/pricing/*)
# Line ~1840: IMPORT ROUTES (/import/*)
# Line ~2000: EXPORT ROUTES (/export/*, /inventory/*)
# Line ~2100: SALESFORCE ROUTES (/salesforce/*)
# Line ~2340: FORECAST ROUTES (/forecast/*)
# Line ~2610: STATS ROUTES (/stats/*)
# Line ~2700: ADMIN ROUTES (/admin/*)
# Line ~2850: APP MIDDLEWARE & STARTUP
# =============================================================================

# ============== CONTACT CLASSES ==============
CONTACT_CLASSES = {
    1: {"min": 250000, "max": float('inf'), "label": "Class 1 (250k+ Imp/Week)"},
    2: {"min": 200000, "max": 250000, "label": "Class 2 (200k-250k Imp/Week)"},
    3: {"min": 100000, "max": 200000, "label": "Class 3 (100k-200k Imp/Week)"},
    4: {"min": 0, "max": 100000, "label": "Class 4 (0-100k Imp/Week)"}
}

def get_contact_class(weekly_impressions: int) -> int:
    """Determine contact class based on weekly impressions"""
    for cls, range_def in CONTACT_CLASSES.items():
        if range_def["min"] <= weekly_impressions < range_def["max"]:
            return cls
    return 4

# ============== MODELS ==============

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

# User Roles: read = only view, readwrite = can edit campaigns, admin = full access
USER_ROLES = ["read", "readwrite", "admin"]
ADMIN_EMAILS = ["oestereich@mediamarktsaturn.com"]  # Default admin emails

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    created_at: str
    role: str = "read"  # Default role

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class UserRoleUpdate(BaseModel):
    role: str  # read, readwrite, admin

class CountryCreate(BaseModel):
    name: str
    currency: str = "EUR"
    code: str
    opening_hour: Optional[int] = 8   # Default 08:00
    closing_hour: Optional[int] = 21  # Default 21:00

class CountryResponse(BaseModel):
    id: str
    name: str
    currency: str
    code: str
    opening_hour: Optional[int] = 8
    closing_hour: Optional[int] = 21
    store_count: Optional[int] = 0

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
    brand: Optional[str] = "MediaMarkt"  # MediaMarkt or Saturn
    network: Optional[str] = "TV Department"  # Sub Net / Network type
    state: Optional[str] = ""  # Bundesland
    weekly_impressions: Optional[int] = 0
    contact_class: Optional[int] = 4
    screen_count: Optional[int] = 1
    business_hours: Optional[Dict] = {}
    amc_data: Optional[Dict] = {}
    base_cpm_data: Optional[Dict] = {}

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
    brand: str
    network: str = "TV Department"  # Sub Net / Network type
    state: str
    weekly_impressions: int
    contact_class: int
    screen_count: int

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
    country_id: Optional[str] = None  # Removed - countries selected at Line Item level
    programmatic_guaranteed: bool = False
    display_currency: str = "EUR"  # EUR or local currency code

class CampaignResponse(BaseModel):
    id: str
    customer_id: str
    name: str
    start_date: str
    end_date: str
    country_id: Optional[str] = None  # Removed - countries selected at Line Item level
    programmatic_guaranteed: bool
    status: str  # draft, reserved, booked, archived (draft = planned, doesn't block inventory)
    display_currency: str
    created_at: str

class LineItemCreate(BaseModel):
    campaign_id: str
    name: str
    sku: Optional[str] = ""
    type: str = "standard"
    start_date: str
    end_date: str
    spot_length: int = 10
    # Targeting
    selected_days: List[int] = [1, 2, 3, 4, 5, 6]  # 1=Mon, 7=Sun
    selected_hours: List[int] = list(range(9, 20))  # Default 9-19
    # Store selection criteria
    selected_stores: List[str] = []
    filter_countries: List[str] = []
    filter_cities: List[str] = []
    filter_states: List[str] = []
    filter_zips: List[str] = []
    filter_brands: List[str] = []
    filter_networks: List[str] = []  # Sub Net / Network filter
    filter_contact_classes: List[int] = []
    # Discount structure: Brutto → Rabatt → N/-/- → AE → N/N/-
    discount_percent: float = 0.0  # First discount (e.g., 17% = 17.0)
    ae_percent: float = 0.0  # Agency discount on N/-/- (e.g., 15% = 15.0)
    # Calculation mode: "auto" | "manual_frequency" | "target_budget"
    calculation_mode: str = "auto"
    manual_frequency: Optional[int] = None  # Frequency = Playouts per hour (e.g., 48)
    target_budget: Optional[float] = None  # For target_budget mode (in display currency)
    target_sov: Optional[float] = 100.0  # Target Share of Voice for auto mode (1-100%)
    # Selectable Surcharges (Wählbare Aufschläge)
    selected_surcharges: List[str] = []  # List of surcharge IDs to apply

class LineItemResponse(BaseModel):
    id: str
    campaign_id: str
    name: str
    sku: str
    type: str
    start_date: str
    end_date: str
    spot_length: int
    selected_days: List[int]
    selected_hours: List[int]
    selected_stores: List[str]
    filter_countries: List[str]
    filter_cities: List[str]
    filter_states: List[str]
    filter_zips: List[str]
    filter_brands: List[str]
    filter_networks: List[str] = []
    filter_contact_classes: List[int]
    playouts: int
    impressions: int  # This is AMC × Playouts (Kontakte/Reichweite)
    cpm: float  # Calculated on impressions
    gross_price: float  # Brutto Media
    discount_percent: float  # Rabatt %
    net_price: float  # N/-/- (after first discount)
    ae_percent: float  # AE Rabatt %
    net_net_price: float  # N/N/- (after both discounts)
    share_of_voice: float
    status: str
    # Calculation mode info
    calculation_mode: str = "auto"
    manual_frequency: Optional[int] = None  # Frequency = Playouts per hour
    target_budget: Optional[float] = None
    target_sov: Optional[float] = 100.0  # Target SOV for auto mode
    # Selectable Surcharges
    selected_surcharges: List[str] = []
    applied_surcharges: List[dict] = []  # Details of applied surcharges for display

class CPMSettingsCreate(BaseModel):
    country_id: str
    network_id: Optional[str] = None  # For network-specific settings
    # Base CPM values for 10-second spot
    base_cpm_q1q3: float = 10.0  # Base CPM Q1-Q3
    base_cpm_q4: float = 11.0    # Base CPM Q4 (October-December)
    # Automatic surcharges
    time_surcharge: float = 1.0   # +€ when time/day restricted
    store_surcharge: float = 1.0  # +€ when store restricted
    # Legacy fields for compatibility
    base_cpm_10s_eur: Optional[float] = None
    base_cpm_10s_local: Optional[float] = None
    local_currency: str = "EUR"

class CPMSettingsResponse(BaseModel):
    id: str
    country_id: str
    network_id: Optional[str] = None
    base_cpm_q1q3: float
    base_cpm_q4: float
    time_surcharge: float
    store_surcharge: float
    base_cpm_10s_eur: Optional[float] = None
    base_cpm_10s_local: Optional[float] = None
    local_currency: str

# Currency settings for multi-currency support
class CurrencySettingsCreate(BaseModel):
    currency_code: str  # e.g., TRY, CHF, PLN
    currency_name: str  # e.g., Turkish Lira, Swiss Franc
    symbol: str  # e.g., ₺, CHF, zł
    exchange_rate_to_eur: float  # How many units = 1 EUR
    base_cpm_10s: float  # Fixed CPM for this currency

class CurrencySettingsResponse(BaseModel):
    id: str
    currency_code: str
    currency_name: str
    symbol: str
    exchange_rate_to_eur: float
    base_cpm_10s: float

class SurchargeCreate(BaseModel):
    country_id: Optional[str] = None  # None = applies to all countries
    name: str
    description: str = ""  # Description shown to user
    type: str  # "fixed" (€ auf CPM), "percentage" (%), or "flat" (fester Betrag auf Gesamtpreis)
    value: float
    condition_type: str = "optional"  # "optional" for selectable surcharges
    active: bool = True
    auto: bool = False  # False = selectable/optional surcharge

class SurchargeResponse(BaseModel):
    id: str
    country_id: Optional[str] = None
    name: str
    description: str = ""
    type: str  # "fixed", "percentage", or "flat"
    value: float
    condition_type: str
    active: bool
    auto: bool = False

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

# System settings for global configuration
class SystemSettingsUpdate(BaseModel):
    impression_reduction_percent: Optional[float] = None  # e.g., 3.0 for 3% reduction

class SystemSettingsResponse(BaseModel):
    impression_reduction_percent: float = 3.0  # Default 3%

class PricingPreviewRequest(BaseModel):
    country_id: Optional[str] = None  # May be None - countries can be in filter_countries
    start_date: str
    end_date: str
    spot_length: int = 10
    selected_stores: List[str] = []
    selected_days: List[int] = [1, 2, 3, 4, 5, 6]
    selected_hours: List[int] = list(range(9, 20))
    selected_surcharges: List[str] = []  # List of surcharge IDs to apply
    filter_countries: List[str] = []  # Multi-country selection for CPM calculation
    calculation_mode: str = "automatic"  # automatic, target_budget, manual_frequency
    target_budget: Optional[float] = None
    manual_frequency: Optional[int] = None
    target_sov: Optional[float] = 100.0  # Target SOV for auto mode (1-100%)

class StoreFilterRequest(BaseModel):
    country_id: Optional[str] = None
    cities: Optional[List[str]] = None
    states: Optional[List[str]] = None
    zips: Optional[List[str]] = None
    brands: Optional[List[str]] = None
    contact_classes: Optional[List[int]] = None

# Screen Packages (Store Bundles) for reusable store selections
class ScreenPackageCreate(BaseModel):
    name: str
    description: str = ""
    store_ids: List[str] = []  # List of store IDs in this package

class ScreenPackageUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    store_ids: Optional[List[str]] = None

class ScreenPackageResponse(BaseModel):
    id: str
    name: str
    description: str
    store_ids: List[str]
    store_count: int
    created_at: str
    updated_at: str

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
    # Determine role: admin for designated emails, otherwise default to "read"
    user_role = "admin" if user.email.lower() in [e.lower() for e in ADMIN_EMAILS] else "read"
    
    user_doc = {
        "id": user_id,
        "email": user.email,
        "name": user.name,
        "password_hash": hash_password(user.password),
        "role": user_role,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    
    token = create_access_token(user_id)
    return TokenResponse(
        access_token=token,
        user=UserResponse(id=user_id, email=user.email, name=user.name, created_at=user_doc["created_at"], role=user_role)
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(credentials: UserLogin):
    user = await db.users.find_one({"email": credentials.email}, {"_id": 0})
    if not user or not verify_password(credentials.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    # Get role (default to read if not set, auto-promote admin emails)
    user_role = user.get("role", "read")
    if credentials.email.lower() in [e.lower() for e in ADMIN_EMAILS] and user_role != "admin":
        # Auto-promote admin email if not already admin
        user_role = "admin"
        await db.users.update_one({"id": user["id"]}, {"$set": {"role": "admin"}})
    
    token = create_access_token(user["id"])
    return TokenResponse(
        access_token=token,
        user=UserResponse(id=user["id"], email=user["email"], name=user["name"], created_at=user["created_at"], role=user_role)
    )

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    user_role = user.get("role", "read")
    # Auto-promote admin emails
    if user["email"].lower() in [e.lower() for e in ADMIN_EMAILS] and user_role != "admin":
        user_role = "admin"
        await db.users.update_one({"id": user["id"]}, {"$set": {"role": "admin"}})
    return UserResponse(id=user["id"], email=user["email"], name=user["name"], created_at=user["created_at"], role=user_role)

# Password Reset
class PasswordResetRequest(BaseModel):
    email: str

class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str

@api_router.post("/auth/password-reset/request")
async def request_password_reset(request: PasswordResetRequest):
    """Request a password reset - generates a token"""
    user = await db.users.find_one({"email": request.email}, {"_id": 0})
    if not user:
        # Don't reveal if email exists - always return success
        return {"message": "Wenn die E-Mail existiert, wurde ein Reset-Link gesendet"}
    
    # Generate reset token (valid for 1 hour)
    reset_token = str(uuid.uuid4())
    expires_at = datetime.now(timezone.utc) + timedelta(hours=1)
    
    # Store token in database
    await db.password_resets.delete_many({"email": request.email})  # Remove old tokens
    await db.password_resets.insert_one({
        "email": request.email,
        "token": reset_token,
        "expires_at": expires_at.isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    # In production, send email here. For now, return token for testing
    # TODO: Integrate email service (SendGrid, etc.)
    return {
        "message": "Reset-Link wurde generiert",
        "reset_token": reset_token,  # Remove this in production!
        "expires_in": "1 hour"
    }

@api_router.post("/auth/password-reset/confirm")
async def confirm_password_reset(request: PasswordResetConfirm):
    """Confirm password reset with token"""
    # Find token
    reset_doc = await db.password_resets.find_one({"token": request.token})
    if not reset_doc:
        raise HTTPException(status_code=400, detail="Ungültiger oder abgelaufener Token")
    
    # Check expiration
    expires_at = datetime.fromisoformat(reset_doc["expires_at"].replace('Z', '+00:00') if 'Z' in reset_doc["expires_at"] else reset_doc["expires_at"])
    if datetime.now(timezone.utc) > expires_at:
        await db.password_resets.delete_one({"token": request.token})
        raise HTTPException(status_code=400, detail="Token ist abgelaufen")
    
    # Update password
    new_hash = hash_password(request.new_password)
    result = await db.users.update_one(
        {"email": reset_doc["email"]},
        {"$set": {"password_hash": new_hash}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Benutzer nicht gefunden")
    
    # Delete used token
    await db.password_resets.delete_one({"token": request.token})
    
    return {"message": "Passwort wurde erfolgreich geändert"}

@api_router.get("/auth/password-reset/verify/{token}")
async def verify_reset_token(token: str):
    """Verify if a reset token is valid"""
    reset_doc = await db.password_resets.find_one({"token": token})
    if not reset_doc:
        raise HTTPException(status_code=400, detail="Ungültiger Token")
    
    expires_at = datetime.fromisoformat(reset_doc["expires_at"].replace('Z', '+00:00') if 'Z' in reset_doc["expires_at"] else reset_doc["expires_at"])
    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=400, detail="Token ist abgelaufen")
    
    return {"valid": True, "email": reset_doc["email"]}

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
    
    # Add store counts and ensure opening hours are included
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

@api_router.delete("/countries/{country_id}")
async def delete_country(country_id: str, force: bool = False, user: dict = Depends(get_current_user)):
    # Check if stores exist for this country
    stores_count = await db.stores.count_documents({"country_id": country_id})
    
    if stores_count > 0 and not force:
        raise HTTPException(
            status_code=400, 
            detail=f"Land hat {stores_count} Stores. Verwenden Sie force=true um trotzdem zu löschen."
        )
    
    # Delete related data
    if force and stores_count > 0:
        await db.stores.delete_many({"country_id": country_id})
    
    # Delete CPM settings for this country
    await db.cpm_settings.delete_many({"country_id": country_id})
    
    # Delete the country
    result = await db.countries.delete_one({"id": country_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Country not found")
    
    return {
        "status": "deleted", 
        "stores_deleted": stores_count if force else 0,
        "message": f"Land und {stores_count} Stores gelöscht" if force and stores_count > 0 else "Land gelöscht"
    }

# ============== STORES ==============

@api_router.post("/stores", response_model=StoreResponse)
async def create_store(store: StoreCreate, user: dict = Depends(get_current_user)):
    store_id = str(uuid.uuid4())
    store_data = store.model_dump()
    store_data["contact_class"] = get_contact_class(store_data.get("weekly_impressions", 0))
    doc = {"id": store_id, **store_data}
    await db.stores.insert_one(doc)
    return StoreResponse(**{k: v for k, v in doc.items() if k in StoreResponse.model_fields})

@api_router.get("/stores", response_model=List[StoreResponse])
async def get_stores(
    country_id: Optional[str] = None,
    city: Optional[str] = None,
    state: Optional[str] = None,
    zip: Optional[str] = None,
    brand: Optional[str] = None,
    network: Optional[str] = None,
    contact_class: Optional[int] = None,
    user: dict = Depends(get_current_user)
):
    query = {}
    if country_id:
        query["country_id"] = country_id
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    if state:
        query["state"] = {"$regex": state, "$options": "i"}
    if zip:
        query["zip"] = zip
    if brand:
        query["brand"] = brand
    if network:
        query["network"] = network
    if contact_class:
        query["contact_class"] = contact_class
    
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    result = []
    for s in stores:
        store_data = {
            "id": s.get("id", ""),
            "name": s.get("name", ""),
            "country_id": s.get("country_id", ""),
            "city": s.get("city", ""),
            "zip": s.get("zip", ""),
            "lat": s.get("lat", 0),
            "lng": s.get("lng", 0),
            "street": s.get("street", ""),
            "street_number": s.get("street_number", ""),
            "external_id": s.get("external_id", ""),
            "brand": s.get("brand", "MediaMarkt"),
            "network": s.get("network", "TV Department"),
            "state": s.get("state", ""),
            "weekly_impressions": s.get("weekly_impressions", 0),
            "contact_class": s.get("contact_class", 4),
            "screen_count": s.get("screen_count", 1)
        }
        result.append(StoreResponse(**store_data))
    return result

@api_router.post("/stores/filter")
async def filter_stores(filters: StoreFilterRequest, user: dict = Depends(get_current_user)):
    """Filter stores by multiple criteria"""
    query = {}
    if filters.country_id:
        query["country_id"] = filters.country_id
    if filters.cities:
        query["city"] = {"$in": filters.cities}
    if filters.states:
        query["state"] = {"$in": filters.states}
    if filters.zips:
        query["zip"] = {"$in": filters.zips}
    if filters.brands:
        query["brand"] = {"$in": filters.brands}
    if filters.contact_classes:
        query["contact_class"] = {"$in": filters.contact_classes}
    
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    return stores

@api_router.get("/stores/options")
async def get_store_options(country_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    """Get all available filter options for stores"""
    query = {"country_id": country_id} if country_id else {}
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    
    cities = sorted(list(set(s.get("city", "") for s in stores if s.get("city"))))
    states = sorted(list(set(s.get("state", "") for s in stores if s.get("state"))))
    zips = sorted(list(set(s.get("zip", "") for s in stores if s.get("zip"))))
    brands = sorted(list(set(s.get("brand", "") for s in stores if s.get("brand"))))

# ============== POI RADIUS FILTER ==============

def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate the great circle distance in kilometers between two points on earth"""
    from math import radians, cos, sin, asin, sqrt
    
    # Convert to radians
    lat1, lon1, lat2, lon2 = map(radians, [lat1, lon1, lat2, lon2])
    
    # Haversine formula
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
    c = 2 * asin(sqrt(a))
    
    # Earth radius in kilometers
    r = 6371
    return c * r

class POI(BaseModel):
    name: str
    lat: float
    lng: float

class POIFilterRequest(BaseModel):
    pois: List[POI]
    radius_km: float = 5.0
    country_id: Optional[str] = None

@api_router.post("/stores/filter-by-poi")
async def filter_stores_by_poi(request: POIFilterRequest, user: dict = Depends(get_current_user)):
    """Filter stores within radius of given POIs with detailed mapping"""
    # Get all stores (optionally filtered by country)
    query = {}
    if request.country_id:
        query["country_id"] = request.country_id
    
    all_stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    
    matching_stores = []
    matching_store_ids = set()
    store_poi_distances = {}  # Store ID -> closest POI info
    
    # POI to stores mapping (for grouping UI)
    poi_stores_map = {poi.name: [] for poi in request.pois}
    
    # Track all POIs a store is within radius of (for duplicate detection)
    store_all_pois = {}  # Store ID -> list of {poi_name, distance_km}
    
    for store in all_stores:
        store_lat = store.get("lat")
        store_lng = store.get("lng")
        
        if store_lat is None or store_lng is None:
            continue
        
        store_id = store.get("id")
        store_pois = []
        closest_poi = None
        closest_distance = float('inf')
        
        # Check distance to each POI
        for poi in request.pois:
            distance = haversine_distance(store_lat, store_lng, poi.lat, poi.lng)
            if distance <= request.radius_km:
                store_pois.append({
                    "poi_name": poi.name,
                    "distance_km": round(distance, 2)
                })
                
                # Add to POI's store list
                poi_stores_map[poi.name].append({
                    "store_id": store_id,
                    "store_name": store.get("name"),
                    "city": store.get("city"),
                    "distance_km": round(distance, 2)
                })
                
                if distance < closest_distance:
                    closest_distance = distance
                    closest_poi = poi
        
        if closest_poi:
            if store_id not in matching_store_ids:
                matching_stores.append(store)
                matching_store_ids.add(store_id)
            
            store_poi_distances[store_id] = {
                "poi_name": closest_poi.name,
                "distance_km": round(closest_distance, 2),
                "is_duplicate": len(store_pois) > 1  # Store is near multiple POIs
            }
            store_all_pois[store_id] = sorted(store_pois, key=lambda x: x["distance_km"])
    
    # Sort stores within each POI by distance
    for poi_name in poi_stores_map:
        poi_stores_map[poi_name] = sorted(poi_stores_map[poi_name], key=lambda x: x["distance_km"])
    
    # Count duplicates
    duplicate_count = sum(1 for info in store_poi_distances.values() if info.get("is_duplicate"))
    
    return {
        "stores": matching_stores,
        "store_count": len(matching_stores),
        "poi_count": len(request.pois),
        "radius_km": request.radius_km,
        "store_poi_info": store_poi_distances,
        "poi_stores_map": poi_stores_map,  # POI name -> sorted list of stores
        "store_all_pois": store_all_pois,  # Store ID -> all POIs it's near
        "duplicate_count": duplicate_count
    }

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

# ============== NETWORKS (PUBLIC) ==============

@api_router.get("/networks")
async def get_all_networks(user: dict = Depends(get_current_user)):
    """Get all networks for line item filtering (public endpoint)"""
    # Get unique networks from stores
    pipeline = [
        {"$group": {"_id": "$network", "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}}
    ]
    results = await db.stores.aggregate(pipeline).to_list(100)
    
    # Also get networks from dedicated collection
    saved_networks = await db.networks.find({}, {"_id": 0}).to_list(100)
    
    networks = []
    for r in results:
        network_name = r["_id"] or "TV Department"
        networks.append({
            "name": network_name,
            "store_count": r["count"]
        })
    
    # Add saved networks that don't have stores yet
    existing_names = {n["name"] for n in networks}
    for sn in saved_networks:
        if sn["name"] not in existing_names:
            networks.append({
                "name": sn["name"],
                "store_count": 0
            })
    
    return networks

# ============== CPM SETTINGS ==============

@api_router.post("/cpm-settings", response_model=CPMSettingsResponse)
async def create_cpm_settings(settings: CPMSettingsCreate, user: dict = Depends(get_current_user)):
    """Create or update CPM settings for a country/network"""
    query = {"country_id": settings.country_id}
    if settings.network_id:
        query["network_id"] = settings.network_id
    
    existing = await db.cpm_settings.find_one(query)
    
    doc_data = settings.model_dump()
    # Set legacy fields for backwards compatibility
    doc_data["base_cpm_10s_eur"] = settings.base_cpm_q1q3
    doc_data["base_cpm_10s_local"] = settings.base_cpm_q1q3
    
    if existing:
        await db.cpm_settings.update_one(query, {"$set": doc_data})
        return CPMSettingsResponse(id=existing.get("id", str(uuid.uuid4())), **doc_data)
    
    settings_id = str(uuid.uuid4())
    doc = {"id": settings_id, **doc_data}
    await db.cpm_settings.insert_one(doc)
    return CPMSettingsResponse(**doc)

@api_router.get("/cpm-settings", response_model=List[CPMSettingsResponse])
async def get_cpm_settings(user: dict = Depends(get_current_user)):
    """Get CPM settings for all countries"""
    settings = await db.cpm_settings.find({}, {"_id": 0}).to_list(100)
    result = []
    for s in settings:
        # Migrate old format to new format
        s.setdefault("base_cpm_q1q3", s.get("base_cpm_10s_eur", s.get("base_cpm_10s", 10.0)))
        s.setdefault("base_cpm_q4", s.get("base_cpm_q1q3", 10.0) + 1.0)
        s.setdefault("time_surcharge", 1.0)
        s.setdefault("store_surcharge", 1.0)
        s.setdefault("network_id", None)
        s.setdefault("base_cpm_10s_eur", s.get("base_cpm_q1q3", 10.0))
        s.setdefault("base_cpm_10s_local", s.get("base_cpm_q1q3", 10.0))
        s.setdefault("local_currency", "EUR")
        result.append(CPMSettingsResponse(**s))
    return result

@api_router.get("/cpm-settings/{country_id}", response_model=CPMSettingsResponse)
async def get_cpm_settings_by_country(country_id: str, user: dict = Depends(get_current_user)):
    """Get CPM settings for a specific country"""
    settings = await db.cpm_settings.find_one({"country_id": country_id}, {"_id": 0})
    if not settings:
        # Return default settings based on MMS Excel template
        return CPMSettingsResponse(
            id="default",
            country_id=country_id,
            network_id=None,
            base_cpm_q1q3=10.0,
            base_cpm_q4=11.0,
            time_surcharge=1.0,
            store_surcharge=1.0,
            base_cpm_10s_eur=10.0,
            base_cpm_10s_local=10.0,
            local_currency="EUR"
        )
    # Migrate old format
    settings.setdefault("base_cpm_q1q3", settings.get("base_cpm_10s_eur", settings.get("base_cpm_10s", 10.0)))
    settings.setdefault("base_cpm_q4", settings.get("base_cpm_q1q3", 10.0) + 1.0)
    settings.setdefault("time_surcharge", 1.0)
    settings.setdefault("store_surcharge", 1.0)
    settings.setdefault("network_id", None)
    settings.setdefault("base_cpm_10s_eur", settings.get("base_cpm_q1q3", 10.0))
    settings.setdefault("base_cpm_10s_local", settings.get("base_cpm_q1q3", 10.0))
    settings.setdefault("local_currency", "EUR")
    return CPMSettingsResponse(**settings)

# ============== CURRENCY SETTINGS ==============

@api_router.post("/currency-settings", response_model=CurrencySettingsResponse)
async def create_currency_settings(settings: CurrencySettingsCreate, user: dict = Depends(get_current_user)):
    """Create or update currency settings (CPM per currency)"""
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

@api_router.get("/currency-settings", response_model=List[CurrencySettingsResponse])
async def get_currency_settings(user: dict = Depends(get_current_user)):
    """Get all currency settings"""
    settings = await db.currency_settings.find({}, {"_id": 0}).to_list(100)
    
    # Ensure all settings have an id (fix for old data)
    for s in settings:
        s.setdefault("id", str(uuid.uuid4()))
        s.setdefault("symbol", s.get("currency_code", "€"))
    
    # Add default EUR if not exists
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

@api_router.put("/currency-settings/{currency_code}", response_model=CurrencySettingsResponse)
async def update_currency_settings(currency_code: str, settings: CurrencySettingsCreate, user: dict = Depends(get_current_user)):
    """Update currency settings"""
    result = await db.currency_settings.update_one(
        {"currency_code": currency_code}, 
        {"$set": settings.model_dump()},
        upsert=True
    )
    updated = await db.currency_settings.find_one({"currency_code": currency_code}, {"_id": 0})
    if not updated:
        raise HTTPException(status_code=404, detail="Currency not found")
    updated.setdefault("id", str(uuid.uuid4()))
    return CurrencySettingsResponse(**updated)

@api_router.delete("/currency-settings/{currency_code}")
async def delete_currency_settings(currency_code: str, user: dict = Depends(get_current_user)):
    """Delete currency settings (cannot delete EUR)"""
    if currency_code == "EUR":
        raise HTTPException(status_code=400, detail="Cannot delete EUR base currency")
    result = await db.currency_settings.delete_one({"currency_code": currency_code})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Currency not found")
    return {"status": "deleted"}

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
async def get_campaigns(customer_id: Optional[str] = None, status: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {}
    if customer_id:
        query["customer_id"] = customer_id
    # By default, don't show archived campaigns unless explicitly requested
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

@api_router.get("/campaigns/archived", response_model=List[CampaignResponse])
async def get_archived_campaigns(user: dict = Depends(get_current_user)):
    """Get all archived campaigns"""
    campaigns = await db.campaigns.find({"status": "archived"}, {"_id": 0}).to_list(1000)
    result = []
    for c in campaigns:
        c.setdefault("programmatic_guaranteed", False)
        c.setdefault("display_currency", "EUR")
        result.append(CampaignResponse(**c))
    return result

@api_router.get("/campaigns/{campaign_id}", response_model=CampaignResponse)
async def get_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    campaign.setdefault("programmatic_guaranteed", False)
    campaign.setdefault("display_currency", "EUR")
    return CampaignResponse(**campaign)

@api_router.put("/campaigns/{campaign_id}", response_model=CampaignResponse)
async def update_campaign(campaign_id: str, campaign: CampaignCreate, user: dict = Depends(get_current_user)):
    result = await db.campaigns.update_one({"id": campaign_id}, {"$set": campaign.model_dump()})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    updated = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    updated.setdefault("programmatic_guaranteed", False)
    updated.setdefault("display_currency", "EUR")
    return CampaignResponse(**updated)

@api_router.post("/campaigns/{campaign_id}/archive")
async def archive_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Archive a campaign (soft delete)"""
    result = await db.campaigns.update_one(
        {"id": campaign_id}, 
        {"$set": {"status": "archived", "archived_at": datetime.now(timezone.utc).isoformat()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": "archived", "campaign_id": campaign_id}

@api_router.post("/campaigns/{campaign_id}/restore")
async def restore_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Restore an archived campaign"""
    result = await db.campaigns.update_one(
        {"id": campaign_id}, 
        {"$set": {"status": "draft"}, "$unset": {"archived_at": ""}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": "restored", "campaign_id": campaign_id}

@api_router.post("/campaigns/{campaign_id}/duplicate")
async def duplicate_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Duplicate a campaign with all its line items"""
    # Get original campaign
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    # Create new campaign with copied data
    new_campaign_id = str(uuid.uuid4())
    new_campaign = {
        **campaign,
        "id": new_campaign_id,
        "name": f"{campaign['name']} (Kopie)",
        "status": "draft",  # Always start as draft
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    # Remove archived_at if present
    new_campaign.pop("archived_at", None)
    new_campaign.pop("status_updated_at", None)
    
    await db.campaigns.insert_one(new_campaign)
    
    # Get and duplicate all line items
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

@api_router.put("/campaigns/{campaign_id}/status")
async def update_campaign_status(campaign_id: str, status: str, user: dict = Depends(get_current_user)):
    """Update campaign status (draft, reserved, booked, archived)
    - draft: Planned campaign, does NOT block inventory
    - reserved: Reserved campaign, BLOCKS inventory
    - booked: Booked/confirmed campaign, BLOCKS inventory
    - archived: Archived, does NOT block inventory
    """
    valid_statuses = ["draft", "reserved", "booked", "archived"]
    if status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")
    
    update_data = {"status": status, "status_updated_at": datetime.utcnow().isoformat()}
    if status == "archived":
        update_data["archived_at"] = datetime.utcnow().isoformat()
    
    result = await db.campaigns.update_one(
        {"id": campaign_id},
        {"$set": update_data}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": status, "campaign_id": campaign_id}

@api_router.delete("/campaigns/{campaign_id}")
async def delete_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Permanently delete a campaign (use archive for soft delete)"""
    await db.line_items.delete_many({"campaign_id": campaign_id})
    result = await db.campaigns.delete_one({"id": campaign_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return {"status": "deleted"}

# ============== PRICING CALCULATION ==============

async def get_blocked_inventory(
    start_date: str,
    end_date: str,
    store_ids: List[str],
    selected_days: List[int],
    selected_hours: List[int],
    exclude_campaign_id: Optional[str] = None
) -> dict:
    """
    Calculate already blocked inventory from reserved/booked campaigns.
    Returns dict with total blocked playouts per store for the given time period.
    
    Only 'reserved' and 'booked' campaigns block inventory.
    'draft' (planned) and 'archived' campaigns do NOT block inventory.
    """
    # Find all line items from reserved/booked campaigns that overlap with the given period
    blocking_statuses = ["reserved", "booked"]
    
    # Get campaigns with blocking status
    campaign_query = {"status": {"$in": blocking_statuses}}
    if exclude_campaign_id:
        campaign_query["id"] = {"$ne": exclude_campaign_id}
    
    blocking_campaigns = await db.campaigns.find(campaign_query, {"_id": 0, "id": 1, "start_date": 1, "end_date": 1}).to_list(1000)
    blocking_campaign_ids = [c["id"] for c in blocking_campaigns]
    
    if not blocking_campaign_ids:
        return {"total_blocked_playouts": 0, "blocked_by_store": {}}
    
    # Get line items from these campaigns
    line_items = await db.line_items.find(
        {"campaign_id": {"$in": blocking_campaign_ids}},
        {"_id": 0}
    ).to_list(10000)
    
    # Parse request dates
    req_start = datetime.fromisoformat(start_date.replace('Z', '+00:00') if 'Z' in start_date else start_date)
    req_end = datetime.fromisoformat(end_date.replace('Z', '+00:00') if 'Z' in end_date else end_date)
    
    total_blocked = 0
    blocked_by_store = {}
    
    for li in line_items:
        # Check date overlap
        li_start = datetime.fromisoformat(li["start_date"].replace('Z', '+00:00') if 'Z' in li["start_date"] else li["start_date"])
        li_end = datetime.fromisoformat(li["end_date"].replace('Z', '+00:00') if 'Z' in li["end_date"] else li["end_date"])
        
        # Check if periods overlap
        if li_end < req_start or li_start > req_end:
            continue  # No overlap
        
        # Get overlapping stores
        li_stores = li.get("selected_stores", [])
        li_countries = li.get("filter_countries", [])
        
        # If no specific stores, get all stores from countries
        if not li_stores and li_countries:
            stores_cursor = await db.stores.find({"country_id": {"$in": li_countries}}, {"_id": 0, "id": 1}).to_list(10000)
            li_stores = [s["id"] for s in stores_cursor]
        
        # Find overlapping stores
        overlapping_stores = set(li_stores) & set(store_ids) if store_ids else set(li_stores)
        
        if not overlapping_stores:
            continue
        
        # Check overlapping days and hours
        li_days = set(li.get("selected_days", [1,2,3,4,5,6,7]))
        li_hours = set(li.get("selected_hours", list(range(8, 22))))
        
        overlapping_days = li_days & set(selected_days)
        overlapping_hours = li_hours & set(selected_hours)
        
        if not overlapping_days or not overlapping_hours:
            continue
        
        # Calculate blocked playouts for overlapping period
        # Use playouts from line item if available, otherwise estimate
        li_playouts = li.get("playouts", 0)
        if li_playouts > 0:
            # Estimate portion of playouts that overlap
            overlap_ratio = (len(overlapping_stores) / len(li_stores)) if li_stores else 1
            overlap_ratio *= (len(overlapping_days) / len(li_days)) if li_days else 1
            overlap_ratio *= (len(overlapping_hours) / len(li_hours)) if li_hours else 1
            
            blocked = int(li_playouts * overlap_ratio)
            total_blocked += blocked
            
            for store_id in overlapping_stores:
                blocked_by_store[store_id] = blocked_by_store.get(store_id, 0) + int(blocked / len(overlapping_stores))
    
    return {
        "total_blocked_playouts": total_blocked,
        "blocked_by_store": blocked_by_store,
        "blocking_campaigns_count": len(blocking_campaign_ids)
    }

async def calculate_line_item_pricing(
    country_id: Optional[str],
    start_date: str,
    end_date: str,
    spot_length: int,
    selected_stores: List[str],
    selected_days: List[int],
    selected_hours: List[int],
    selected_surcharges: List[str] = [],
    filter_countries: List[str] = [],
    exclude_campaign_id: Optional[str] = None,  # Exclude this campaign when calculating availability
    target_sov: float = 100.0  # Target Share of Voice for auto mode (1-100%)
) -> dict:
    """
    Calculate playouts, impressions, CPM, and gross price
    
    FORMULA MAPPING (as per user specification):
    - Playouts = Number of ad plays (slot-based calculation)
    - Impressions = AMC (Audience Measurement Count) × Playouts = Contacts/Reichweite
    - CPM = Cost per 1000 Impressions (calculated on Impressions, not Playouts)
    - Gross Price = (Impressions / 1000) × CPM
    
    Supports multi-country selection: calculates weighted average CPM based on store count per country.
    Now includes availability check against reserved/booked campaigns.
    """
    
    # Determine which countries to use for CPM calculation
    # Priority: filter_countries from line item > country_id from campaign > derive from stores
    countries_for_cpm = []
    if filter_countries:
        countries_for_cpm = filter_countries
    elif country_id:
        countries_for_cpm = [country_id]
    elif selected_stores:
        # Derive countries from selected stores
        stores_data = await db.stores.find({"id": {"$in": selected_stores}}, {"_id": 0, "country_id": 1}).to_list(10000)
        countries_for_cpm = list(set(s["country_id"] for s in stores_data if s.get("country_id")))
    
    # Get loop settings (use first country's settings or defaults)
    primary_country = countries_for_cpm[0] if countries_for_cpm else None
    loop_settings = await db.loop_settings.find_one({"country_id": primary_country}, {"_id": 0}) if primary_country else None
    loop_length_seconds = loop_settings["loop_length_seconds"] if loop_settings else 600
    ad_share_percentage = loop_settings["ad_share_percentage"] if loop_settings else 20.0
    
    # Calculate weighted average CPM if multiple countries
    if len(countries_for_cpm) > 1:
        # Get store counts per country for weighting
        all_cpm_settings = await db.cpm_settings.find({"country_id": {"$in": countries_for_cpm}}, {"_id": 0}).to_list(100)
        cpm_by_country = {s["country_id"]: s for s in all_cpm_settings}
        
        # Count stores per country from selection or all stores in those countries
        if selected_stores:
            stores_in_countries = await db.stores.find({"id": {"$in": selected_stores}}, {"_id": 0, "country_id": 1}).to_list(10000)
        else:
            stores_in_countries = await db.stores.find({"country_id": {"$in": countries_for_cpm}}, {"_id": 0, "country_id": 1}).to_list(10000)
        
        from collections import Counter
        country_store_counts = Counter(s["country_id"] for s in stores_in_countries)
        total_stores = sum(country_store_counts.values())
        
        # Weighted average
        weighted_cpm_q1q3 = 0
        weighted_cpm_q4 = 0
        weighted_time_surcharge = 0
        weighted_store_surcharge = 0
        
        for cid in countries_for_cpm:
            weight = country_store_counts.get(cid, 0) / total_stores if total_stores > 0 else 1 / len(countries_for_cpm)
            settings = cpm_by_country.get(cid, {})
            weighted_cpm_q1q3 += settings.get("base_cpm_q1q3", 10.0) * weight
            weighted_cpm_q4 += settings.get("base_cpm_q4", 11.0) * weight
            weighted_time_surcharge += settings.get("time_surcharge", 1.0) * weight
            weighted_store_surcharge += settings.get("store_surcharge", 1.0) * weight
        
        base_cpm_q1q3 = weighted_cpm_q1q3
        base_cpm_q4 = weighted_cpm_q4
        time_surcharge = weighted_time_surcharge
        store_surcharge = weighted_store_surcharge
    else:
        # Single country or no country - use standard lookup
        cpm_settings = await db.cpm_settings.find_one({"country_id": primary_country}, {"_id": 0}) if primary_country else None
        
        # Base CPM for 10 second spot (Q1-Q3)
        base_cpm_q1q3 = cpm_settings.get("base_cpm_q1q3", 10.0) if cpm_settings else 10.0
        # Base CPM for Q4 (October-December) 
        base_cpm_q4 = cpm_settings.get("base_cpm_q4", 11.0) if cpm_settings else 11.0
        # Surcharge for time targeting (when not all hours/days selected)
        time_surcharge = cpm_settings.get("time_surcharge", 1.0) if cpm_settings else 1.0
        # Surcharge for store targeting (when not all stores selected)
        store_surcharge = cpm_settings.get("store_surcharge", 1.0) if cpm_settings else 1.0
    
    # Parse dates
    start = datetime.fromisoformat(start_date.replace('Z', '+00:00') if 'Z' in start_date else start_date)
    end = datetime.fromisoformat(end_date.replace('Z', '+00:00') if 'Z' in end_date else end_date)
    
    # Calculate Q4 ratio for mixed CPM (Q4 = October, November, December)
    # Count days in Q4 vs outside Q4 for proportional CPM calculation
    def calculate_q4_ratio(start_dt, end_dt):
        """Calculate the ratio of days falling in Q4 (Oct-Dec) vs total days"""
        days_in_q4 = 0
        days_outside_q4 = 0
        current = start_dt
        while current <= end_dt:
            if current.month in [10, 11, 12]:
                days_in_q4 += 1
            else:
                days_outside_q4 += 1
            current += timedelta(days=1)
        total_days = days_in_q4 + days_outside_q4
        return (days_in_q4 / total_days) if total_days > 0 else 0, days_in_q4, days_outside_q4
    
    q4_ratio, days_in_q4, days_outside_q4 = calculate_q4_ratio(start, end)
    is_q4 = days_in_q4 > 0  # True if any day falls in Q4
    is_full_q4 = days_outside_q4 == 0  # True if entirely in Q4
    is_mixed = days_in_q4 > 0 and days_outside_q4 > 0  # True if spans both Q4 and non-Q4
    
    # Calculate base CPM - weighted average if campaign spans Q4 and non-Q4
    if is_mixed:
        # Misch-CPM: weighted average based on days in each period
        base_cpm_10s = (base_cpm_q4 * q4_ratio) + (base_cpm_q1q3 * (1 - q4_ratio))
    elif is_full_q4:
        base_cpm_10s = base_cpm_q4
    else:
        base_cpm_10s = base_cpm_q1q3
    
    # Calculate CPM adjusted for spot length
    cpm = base_cpm_10s * (spot_length / 10)
    
    # Track applied surcharges for reporting
    applied_surcharges = []
    
    # Get stores to analyze available hours from AMC data
    if selected_stores:
        store_query = {"id": {"$in": selected_stores}}
    elif filter_countries:
        store_query = {"country_id": {"$in": filter_countries}}
    elif country_id:
        store_query = {"country_id": country_id}
    else:
        store_query = {}
    
    analysis_stores = await db.stores.find(store_query, {"_id": 0, "amc_data": 1}).to_list(1000)
    
    # Determine available hours from AMC data (hours where stores are open)
    available_hours = set()
    for store in analysis_stores:
        amc_data = store.get('amc_data', {})
        if amc_data:
            for day_key in amc_data:
                hourly = amc_data.get(day_key, [])
                if isinstance(hourly, list):
                    for hour, value in enumerate(hourly):
                        if value and float(value) > 0:
                            available_hours.add(hour)
    
    # Fallback if no AMC data: assume 9:00-20:00 (12 hours)
    if not available_hours:
        available_hours = set(range(9, 21))  # 9-20 inclusive
    
    # AUTO SURCHARGE 1: Time targeting
    # Applies when NOT all days OR NOT all available hours are selected
    full_days = 7  # All 7 days = no surcharge
    full_hours = len(available_hours)  # All open hours from inventory = no surcharge
    
    # Count how many of the selected hours are within available hours
    selected_available_hours = [h for h in selected_hours if h in available_hours]
    
    has_time_restriction = len(selected_days) < full_days or len(selected_available_hours) < full_hours
    
    if has_time_restriction:
        cpm += time_surcharge
        applied_surcharges.append({
            "type": "time", 
            "value": time_surcharge, 
            "reason": f"Zeit-Einschränkung ({len(selected_days)}/7 Tage, {len(selected_available_hours)}/{full_hours} Stunden)"
        })
    
    # AUTO SURCHARGE 2: Store targeting
    # Applies ONLY when individual stores are selected (not whole countries)
    # NO surcharge if: whole countries are selected via filter_countries, or no specific stores selected
    has_store_restriction = False
    
    if selected_stores and len(selected_stores) > 0:
        # Check if selected stores cover all stores in the selected countries
        if filter_countries and len(filter_countries) > 0:
            # Get total stores in selected countries
            total_stores_in_countries = await db.stores.count_documents({"country_id": {"$in": filter_countries}})
            # Store restriction only if fewer stores selected than available in those countries
            has_store_restriction = len(selected_stores) < total_stores_in_countries
        elif country_id:
            # Legacy: single country mode
            total_stores_in_country = await db.stores.count_documents({"country_id": country_id})
            has_store_restriction = len(selected_stores) < total_stores_in_country
        else:
            # No country filter - compare against all stores
            total_stores_available = await db.stores.count_documents({})
            has_store_restriction = len(selected_stores) < total_stores_available
    # If no specific stores selected (whole countries selected) → no store surcharge
    
    if has_store_restriction:
        cpm += store_surcharge
        applied_surcharges.append({"type": "store", "value": store_surcharge, "reason": "Store-Einschränkung (nicht alle Stores im Land)"})
    
    # SELECTABLE/OPTIONAL SURCHARGES
    # Apply surcharges selected by the user (e.g., Weather Targeting, Prime Time Boost)
    selected_surcharge_ids = selected_surcharges if selected_surcharges else []
    flat_surcharges = []  # Flat surcharges are added to gross price, not CPM
    
    if selected_surcharge_ids:
        # Fetch selected surcharges from database
        optional_surcharges = await db.surcharges.find(
            {"id": {"$in": selected_surcharge_ids}, "active": True}, 
            {"_id": 0}
        ).to_list(100)
        
        for surcharge in optional_surcharges:
            surcharge_value = surcharge.get("value", 0)
            surcharge_type = surcharge.get("type", "fixed")
            surcharge_name = surcharge.get("name", "Aufschlag")
            
            if surcharge_type == "fixed":
                # Fixed: adds to CPM
                cpm += surcharge_value
                applied_surcharges.append({
                    "type": "optional",
                    "id": surcharge.get("id"),
                    "name": surcharge_name,
                    "value": surcharge_value,
                    "surcharge_type": "fixed",
                    "reason": f"Wählbarer Aufschlag: {surcharge_name} (+€{surcharge_value} CPM)"
                })
            elif surcharge_type == "percentage":
                # Percentage surcharge is applied on top of current CPM
                percentage_value = cpm * (surcharge_value / 100)
                cpm += percentage_value
                applied_surcharges.append({
                    "type": "optional",
                    "id": surcharge.get("id"),
                    "name": surcharge_name,
                    "value": percentage_value,
                    "percentage": surcharge_value,
                    "surcharge_type": "percentage",
                    "reason": f"Wählbarer Aufschlag: {surcharge_name} (+{surcharge_value}%)"
                })
            elif surcharge_type == "flat":
                # Flat: fixed amount added to gross price (not CPM)
                flat_surcharges.append({
                    "type": "optional",
                    "id": surcharge.get("id"),
                    "name": surcharge_name,
                    "value": surcharge_value,
                    "surcharge_type": "flat",
                    "reason": f"Fester Aufschlag: {surcharge_name} (+€{surcharge_value})"
                })
    
    # Calculate duration
    days = max(1, (end - start).days + 1)
    
    # Count actual targeting days within the campaign period
    targeting_days_count = 0
    current = start
    while current <= end:
        weekday = current.isoweekday()  # 1=Mon, 7=Sun
        if weekday in selected_days:
            targeting_days_count += 1
        current += timedelta(days=1)
    
    # Hours per day
    hours_per_day = len(selected_hours)
    
    # Get stores with AMC data
    # If specific stores are selected, use those. Otherwise get all stores.
    if selected_stores:
        store_query = {"id": {"$in": selected_stores}}
    else:
        # Get all stores (for calculation preview when no specific stores selected)
        store_query = {}
    
    stores = await db.stores.find(store_query, {"_id": 0}).to_list(10000)
    num_stores = len(stores) if stores else 1
    
    # Calculate PLAYOUTS (slot-based: how many times the ad plays)
    # Playouts = slots per hour × hours × days × stores
    slots_per_loop = (loop_length_seconds * (ad_share_percentage / 100)) / spot_length
    slots_per_hour = 3600 / loop_length_seconds * slots_per_loop  # How many ad slots per hour
    total_playouts = int(slots_per_hour * hours_per_day * targeting_days_count * num_stores)
    
    # Calculate IMPRESSIONS using EXACT AMC values per Store/Day/Hour
    # 
    # FORMULA (from MMS Excel Calculator):
    # AMC values are "Kontakte pro Playout" (contacts per playout)
    # Impressions = Σ(AMC[store][day][hour] × Playouts_per_hour) for all selected stores/days/hours
    # 
    # Structure in DB (from JSON import):
    # amc_data = {"1": [h0, h1, ..., h23], "2": [...], ..., "7": [...]}
    # Keys "1"-"7" = Monday-Sunday, values are arrays of 24 hourly AMC values (Multiplier per hour)
    
    total_impressions = 0
    total_playouts_recalc = 0
    
    # Count occurrences of each weekday in the campaign period
    weekday_counts = {}
    current = start
    while current <= end:
        wd = current.isoweekday()  # 1=Mon, 7=Sun
        weekday_counts[wd] = weekday_counts.get(wd, 0) + 1
        current += timedelta(days=1)
    
    for store in stores:
        amc_data = store.get("amc_data") or {}
        store_requests_per_hour = store.get("requests_per_hour") or 48
        
        store_impressions = 0
        store_playouts = 0
        
        if amc_data and len(amc_data) > 0:
            # Use EXACT AMC values: AMC = Kontakte pro Playout (contacts per playout)
            # Impressions = AMC × Playouts_per_hour × occurrences
            for day in selected_days:
                day_key = str(day)
                if day_key in amc_data:
                    hourly_data = amc_data[day_key]
                    if isinstance(hourly_data, list):
                        for hour in selected_hours:
                            if 0 <= hour < len(hourly_data):
                                # AMC value = contacts per playout for this store/day/hour
                                amc_multiplier = float(hourly_data[hour]) if hourly_data[hour] else 0.0
                                
                                # How many times does this weekday occur in the campaign?
                                occurrences = weekday_counts.get(day, 0)
                                
                                # Playouts for this hour-slot = requests_per_hour × occurrences
                                slot_playouts = store_requests_per_hour * occurrences
                                store_playouts += slot_playouts
                                
                                # Impressions = AMC (contacts per playout) × Playouts
                                store_impressions += amc_multiplier * slot_playouts
            
            total_impressions += store_impressions
            total_playouts_recalc += store_playouts
            
        else:
            # No AMC data: use playouts with 1:1 ratio (minimum)
            total_occurrences = sum(weekday_counts.get(d, 0) for d in selected_days)
            store_playouts = store_requests_per_hour * hours_per_day * total_occurrences
            store_impressions = store_playouts  # 1:1 fallback
            
            total_impressions += int(store_impressions)
            total_playouts_recalc += store_playouts
    
    # Use recalculated playouts if we have store data
    if total_playouts_recalc > 0:
        total_playouts = int(total_playouts_recalc)
    
    # Apply target_sov to scale playouts and impressions
    # If target_sov < 100%, reduce playouts proportionally
    effective_sov = max(1.0, min(100.0, target_sov))  # Clamp between 1-100%
    sov_factor = effective_sov / 100.0
    
    # Scale playouts and impressions by target SOV
    total_playouts = int(total_playouts * sov_factor)
    total_impressions = int(total_impressions * sov_factor)
    
    # Ensure impressions are at least equal to playouts
    total_impressions = max(int(total_impressions), total_playouts)
    
    # Apply impression reduction from system settings (default 3%)
    system_settings = await db.system_settings.find_one({"id": "global"}, {"_id": 0})
    impression_reduction_percent = 3.0  # Default
    if system_settings and "impression_reduction_percent" in system_settings:
        impression_reduction_percent = system_settings["impression_reduction_percent"]
    
    # Apply reduction: e.g., 3% reduction means multiply by 0.97
    reduction_factor = 1.0 - (impression_reduction_percent / 100.0)
    total_impressions = int(total_impressions * reduction_factor)
    
    # Gross price based on IMPRESSIONS (not playouts)
    gross_price = round((total_impressions / 1000) * cpm, 2)
    
    # Add flat surcharges to gross price (these are fixed amounts, not CPM-based)
    flat_surcharge_total = 0
    for fs in flat_surcharges:
        flat_surcharge_total += fs["value"]
        applied_surcharges.append(fs)
    if flat_surcharge_total > 0:
        gross_price = round(gross_price + flat_surcharge_total, 2)
    
    # Calculate SHARE OF VOICE based on real inventory data
    # SOV = (requested slots / available slots) × 100
    # Available slots = total AdRequests from stores - already blocked by reserved/booked campaigns
    
    # Get total available AdRequests from all selected stores
    total_ad_requests = 0
    for store in stores:
        store_requests_per_hour = store.get("requests_per_hour") or 48
        # Total requests = requests_per_hour × hours × days
        store_total_requests = store_requests_per_hour * len(available_hours) * days
        total_ad_requests += store_total_requests
    
    # Get blocked inventory from reserved/booked campaigns
    store_ids_for_blocking = [s["id"] for s in stores]
    blocked_inventory = await get_blocked_inventory(
        start_date=start_date,
        end_date=end_date,
        store_ids=store_ids_for_blocking,
        selected_days=selected_days,
        selected_hours=selected_hours,
        exclude_campaign_id=exclude_campaign_id
    )
    
    blocked_playouts = blocked_inventory["total_blocked_playouts"]
    available_slots = max(0, total_ad_requests - blocked_playouts)
    
    # SOV = what % of AVAILABLE slots this campaign would occupy
    # If available_slots is 0, the inventory is fully booked
    if available_slots > 0:
        share_of_voice = round((total_playouts / available_slots) * 100, 1)
        share_of_voice = min(share_of_voice, 100.0)  # Cap at 100%
    else:
        share_of_voice = 100.0 if total_playouts > 0 else 0.0
    
    # Calculate fillrate (how much of total inventory is blocked)
    fillrate = round((blocked_playouts / total_ad_requests) * 100, 1) if total_ad_requests > 0 else 0.0
    
    return {
        "playouts": int(total_playouts),
        "impressions": int(total_impressions),  # Exact AMC-based calculation
        "cpm": round(cpm, 2),
        "gross_price": gross_price,
        "share_of_voice": share_of_voice,
        "target_sov": effective_sov,  # The requested SOV
        "days": days,
        "targeting_days": targeting_days_count,
        "hours_per_day": hours_per_day,
        "num_stores": num_stores,
        "applied_surcharges": applied_surcharges,
        "is_q4": is_q4,
        "q4_ratio": round(q4_ratio, 2),
        "days_in_q4": days_in_q4,
        "days_outside_q4": days_outside_q4,
        "is_mixed_cpm": is_mixed,
        "total_ad_requests": total_ad_requests,
        "blocked_playouts": blocked_playouts,
        "available_slots": available_slots,
        "fillrate": fillrate
    }

# ============== LINE ITEMS ==============

@api_router.post("/line-items", response_model=LineItemResponse)
async def create_line_item(line_item: LineItemCreate, user: dict = Depends(get_current_user)):
    campaign = await db.campaigns.find_one({"id": line_item.campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    # Get stores based on filters
    store_ids = line_item.selected_stores
    filter_networks_1 = getattr(line_item, 'filter_networks', [])
    if not store_ids and (line_item.filter_countries or line_item.filter_cities or 
                          line_item.filter_states or line_item.filter_zips or 
                          line_item.filter_brands or filter_networks_1 or line_item.filter_contact_classes):
        query = {}
        if line_item.filter_countries:
            query["country_id"] = {"$in": line_item.filter_countries}
        if line_item.filter_cities:
            query["city"] = {"$in": line_item.filter_cities}
        if line_item.filter_states:
            query["state"] = {"$in": line_item.filter_states}
        if line_item.filter_zips:
            query["zip"] = {"$in": line_item.filter_zips}
        if line_item.filter_brands:
            query["brand"] = {"$in": line_item.filter_brands}
        if filter_networks_1:
            query["network"] = {"$in": filter_networks_1}
        if line_item.filter_contact_classes:
            query["contact_class"] = {"$in": line_item.filter_contact_classes}
        
        stores = await db.stores.find(query, {"_id": 0, "id": 1}).to_list(10000)
        store_ids = [s["id"] for s in stores]
    
    # Get base pricing (auto-calculated) with selected surcharges
    # Use filter_countries from line item for multi-country CPM calculation
    # Pass target_sov for auto mode to scale playouts/impressions
    target_sov = line_item.target_sov if hasattr(line_item, 'target_sov') and line_item.target_sov else 100.0
    
    pricing = await calculate_line_item_pricing(
        campaign.get("country_id"),  # May be None - countries now at line item level
        line_item.start_date,
        line_item.end_date,
        line_item.spot_length,
        store_ids,
        line_item.selected_days,
        line_item.selected_hours,
        line_item.selected_surcharges,
        line_item.filter_countries,
        None,  # exclude_campaign_id
        target_sov  # Target SOV for auto mode
    )
    
    cpm = pricing["cpm"]
    auto_playouts = pricing["playouts"]
    auto_impressions = pricing["impressions"]
    applied_surcharges = pricing.get("applied_surcharges", [])
    
    # Calculate AMC ratio (impressions per playout)
    amc_ratio = auto_impressions / auto_playouts if auto_playouts > 0 else 1.0
    
    # Calculate total hours in the campaign
    num_stores = pricing["num_stores"]
    hours_per_day = pricing["hours_per_day"]
    targeting_days = pricing["targeting_days"]
    total_store_hours = num_stores * hours_per_day * targeting_days
    
    # Apply calculation mode
    calculation_mode = line_item.calculation_mode or "auto"
    
    if calculation_mode == "manual_frequency" and line_item.manual_frequency:
        # Option A: User sets frequency (playouts per hour) manually
        frequency = line_item.manual_frequency
        # Playouts = frequency × total_store_hours
        playouts = frequency * total_store_hours
        # Recalculate impressions using AMC ratio
        impressions = int(playouts * amc_ratio)
        # Recalculate gross price
        gross_price = round((impressions / 1000) * cpm, 2)
        
    elif calculation_mode == "target_budget" and line_item.target_budget:
        # Option B: User sets target budget
        gross_price = line_item.target_budget
        # Back-calculate impressions from budget and CPM
        impressions = int((gross_price / cpm) * 1000) if cpm > 0 else 0
        # Back-calculate playouts using AMC ratio
        playouts = int(impressions / amc_ratio) if amc_ratio > 0 else 0
        
    else:
        # Default: auto calculation
        playouts = auto_playouts
        impressions = auto_impressions
        gross_price = pricing["gross_price"]
    
    # Calculate discount structure: Brutto → Rabatt → N/-/- → AE → N/N/-
    discount_percent = line_item.discount_percent
    ae_percent = line_item.ae_percent
    
    net_price = round(gross_price * (1 - discount_percent / 100), 2)  # N/-/-
    net_net_price = round(net_price * (1 - ae_percent / 100), 2)  # N/N/-
    
    # Recalculate SOV based on actual playouts
    share_of_voice = pricing["share_of_voice"]
    if calculation_mode != "auto" and auto_playouts > 0:
        # Adjust SOV proportionally
        share_of_voice = round((playouts / auto_playouts) * pricing["share_of_voice"], 1)
    
    line_item_id = str(uuid.uuid4())
    doc = {
        "id": line_item_id,
        **line_item.model_dump(),
        "selected_stores": store_ids,
        "playouts": playouts,
        "impressions": impressions,
        "cpm": cpm,
        "gross_price": gross_price,
        "share_of_voice": share_of_voice,
        "days": pricing["days"],
        "targeting_days": pricing["targeting_days"],
        "hours_per_day": pricing["hours_per_day"],
        "num_stores": pricing["num_stores"],
        "discount_percent": discount_percent,
        "net_price": net_price,
        "ae_percent": ae_percent,
        "net_net_price": net_net_price,
        "calculation_mode": calculation_mode,
        "manual_frequency": line_item.manual_frequency,
        "target_budget": line_item.target_budget,
        "applied_surcharges": applied_surcharges,
        "status": "draft"
    }
    await db.line_items.insert_one(doc)
    return LineItemResponse(**doc)

@api_router.get("/line-items", response_model=List[LineItemResponse])
async def get_line_items(campaign_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {"campaign_id": campaign_id} if campaign_id else {}
    line_items = await db.line_items.find(query, {"_id": 0}).to_list(1000)
    result = []
    for li in line_items:
        li.setdefault("sku", "")
        li.setdefault("selected_days", [1,2,3,4,5,6])
        li.setdefault("selected_hours", list(range(9, 20)))
        li.setdefault("filter_countries", [])
        li.setdefault("filter_cities", [])
        li.setdefault("filter_states", [])
        li.setdefault("filter_zips", [])
        li.setdefault("filter_brands", [])
        li.setdefault("filter_networks", [])
        li.setdefault("filter_contact_classes", [])
        li.setdefault("share_of_voice", 100.0)
        # Discount structure defaults
        li.setdefault("discount_percent", 0.0)
        li.setdefault("ae_percent", 0.0)
        gross = li.get("gross_price", 0)
        discount = li.get("discount_percent", 0)
        ae = li.get("ae_percent", 0)
        li.setdefault("net_price", round(gross * (1 - discount / 100), 2))
        li.setdefault("net_net_price", round(li["net_price"] * (1 - ae / 100), 2))
        # Calculation mode defaults
        li.setdefault("calculation_mode", "auto")
        li.setdefault("manual_frequency", None)
        li.setdefault("target_budget", None)
        # Surcharges defaults
        li.setdefault("selected_surcharges", [])
        li.setdefault("applied_surcharges", [])
        # Remove old 'contacts' field if present
        li.pop("contacts", None)
        result.append(LineItemResponse(**li))
    return result

@api_router.get("/line-items/{line_item_id}", response_model=LineItemResponse)
async def get_line_item(line_item_id: str, user: dict = Depends(get_current_user)):
    line_item = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    if not line_item:
        raise HTTPException(status_code=404, detail="Line item not found")
    line_item.setdefault("sku", "")
    line_item.setdefault("selected_days", [1,2,3,4,5,6])
    line_item.setdefault("selected_hours", list(range(9, 20)))
    line_item.setdefault("filter_countries", [])
    line_item.setdefault("filter_cities", [])
    line_item.setdefault("filter_states", [])
    line_item.setdefault("filter_zips", [])
    line_item.setdefault("filter_brands", [])
    line_item.setdefault("filter_networks", [])
    line_item.setdefault("filter_contact_classes", [])
    line_item.setdefault("share_of_voice", 100.0)
    # Discount structure defaults
    line_item.setdefault("discount_percent", 0.0)
    line_item.setdefault("ae_percent", 0.0)
    gross = line_item.get("gross_price", 0)
    discount = line_item.get("discount_percent", 0)
    ae = line_item.get("ae_percent", 0)
    line_item.setdefault("net_price", round(gross * (1 - discount / 100), 2))
    line_item.setdefault("net_net_price", round(line_item["net_price"] * (1 - ae / 100), 2))
    # Calculation mode defaults
    line_item.setdefault("calculation_mode", "auto")
    line_item.setdefault("manual_frequency", None)
    line_item.setdefault("target_budget", None)
    # Surcharges defaults
    line_item.setdefault("selected_surcharges", [])
    line_item.setdefault("applied_surcharges", [])
    line_item.pop("contacts", None)
    return LineItemResponse(**line_item)

@api_router.put("/line-items/{line_item_id}", response_model=LineItemResponse)
async def update_line_item(line_item_id: str, line_item: LineItemCreate, user: dict = Depends(get_current_user)):
    existing = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Line item not found")
    
    campaign = await db.campaigns.find_one({"id": line_item.campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    # Get stores based on filters
    store_ids = line_item.selected_stores
    filter_networks = getattr(line_item, 'filter_networks', [])
    if not store_ids and (line_item.filter_countries or line_item.filter_cities or 
                          line_item.filter_states or line_item.filter_zips or 
                          line_item.filter_brands or filter_networks or line_item.filter_contact_classes):
        query = {}
        if line_item.filter_countries:
            query["country_id"] = {"$in": line_item.filter_countries}
        if line_item.filter_cities:
            query["city"] = {"$in": line_item.filter_cities}
        if line_item.filter_states:
            query["state"] = {"$in": line_item.filter_states}
        if line_item.filter_zips:
            query["zip"] = {"$in": line_item.filter_zips}
        if line_item.filter_brands:
            query["brand"] = {"$in": line_item.filter_brands}
        if filter_networks:
            query["network"] = {"$in": filter_networks}
        if line_item.filter_contact_classes:
            query["contact_class"] = {"$in": line_item.filter_contact_classes}
        
        stores = await db.stores.find(query, {"_id": 0, "id": 1}).to_list(10000)
        store_ids = [s["id"] for s in stores]
    
    # Get base pricing (auto-calculated) with selected surcharges
    # Pass target_sov for auto mode
    target_sov = line_item.target_sov if hasattr(line_item, 'target_sov') and line_item.target_sov else 100.0
    
    pricing = await calculate_line_item_pricing(
        campaign.get("country_id"),  # May be None
        line_item.start_date,
        line_item.end_date,
        line_item.spot_length,
        store_ids,
        line_item.selected_days,
        line_item.selected_hours,
        line_item.selected_surcharges,
        line_item.filter_countries,
        None,  # exclude_campaign_id
        target_sov  # Target SOV for auto mode
    )
    
    cpm = pricing["cpm"]
    auto_playouts = pricing["playouts"]
    auto_impressions = pricing["impressions"]
    applied_surcharges = pricing.get("applied_surcharges", [])
    
    # Calculate AMC ratio (impressions per playout)
    amc_ratio = auto_impressions / auto_playouts if auto_playouts > 0 else 1.0
    
    # Calculate total hours in the campaign
    num_stores = pricing["num_stores"]
    hours_per_day = pricing["hours_per_day"]
    targeting_days = pricing["targeting_days"]
    total_store_hours = num_stores * hours_per_day * targeting_days
    
    # Apply calculation mode
    calculation_mode = line_item.calculation_mode or "auto"
    
    if calculation_mode == "manual_frequency" and line_item.manual_frequency:
        frequency = line_item.manual_frequency
        playouts = frequency * total_store_hours
        impressions = int(playouts * amc_ratio)
        gross_price = round((impressions / 1000) * cpm, 2)
    elif calculation_mode == "target_budget" and line_item.target_budget:
        gross_price = line_item.target_budget
        impressions = int((gross_price / cpm) * 1000) if cpm > 0 else 0
        playouts = int(impressions / amc_ratio) if amc_ratio > 0 else 0
    else:
        playouts = auto_playouts
        impressions = auto_impressions
        gross_price = pricing["gross_price"]
    
    # Calculate discount structure
    discount_percent = line_item.discount_percent
    ae_percent = line_item.ae_percent
    
    net_price = round(gross_price * (1 - discount_percent / 100), 2)
    net_net_price = round(net_price * (1 - ae_percent / 100), 2)
    
    # Recalculate SOV
    share_of_voice = pricing["share_of_voice"]
    if calculation_mode != "auto" and auto_playouts > 0:
        share_of_voice = round((playouts / auto_playouts) * pricing["share_of_voice"], 1)
    
    update_data = {
        **line_item.model_dump(), 
        "selected_stores": store_ids,
        "playouts": playouts,
        "impressions": impressions,
        "cpm": cpm,
        "gross_price": gross_price,
        "share_of_voice": share_of_voice,
        "days": pricing["days"],
        "targeting_days": pricing["targeting_days"],
        "hours_per_day": pricing["hours_per_day"],
        "num_stores": pricing["num_stores"],
        "discount_percent": discount_percent,
        "net_price": net_price,
        "ae_percent": ae_percent,
        "net_net_price": net_net_price,
        "calculation_mode": calculation_mode,
        "manual_frequency": line_item.manual_frequency,
        "target_budget": line_item.target_budget,
        "applied_surcharges": applied_surcharges
    }
    await db.line_items.update_one({"id": line_item_id}, {"$set": update_data})
    
    updated = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    updated.setdefault("sku", "")
    updated.setdefault("share_of_voice", 100.0)
    updated.setdefault("discount_percent", 0.0)
    updated.setdefault("ae_percent", 0.0)
    updated.setdefault("net_price", updated.get("gross_price", 0))
    updated.setdefault("net_net_price", updated.get("net_price", 0))
    updated.setdefault("calculation_mode", "auto")
    updated.setdefault("manual_frequency", None)
    updated.setdefault("target_budget", None)
    updated.setdefault("selected_surcharges", [])
    updated.setdefault("applied_surcharges", [])
    updated.pop("contacts", None)
    return LineItemResponse(**updated)

@api_router.post("/line-items/{line_item_id}/duplicate")
async def duplicate_line_item(line_item_id: str, user: dict = Depends(get_current_user)):
    """Duplicate a line item within the same campaign"""
    # Get original line item
    line_item = await db.line_items.find_one({"id": line_item_id}, {"_id": 0})
    if not line_item:
        raise HTTPException(status_code=404, detail="Line item not found")
    
    # Create new line item with copied data
    new_li_id = str(uuid.uuid4())
    new_line_item = {
        **line_item,
        "id": new_li_id,
        "name": f"{line_item['name']} (Kopie)",
        "status": "active"
    }
    
    await db.line_items.insert_one(new_line_item)
    
    # Fetch complete data for response
    created = await db.line_items.find_one({"id": new_li_id}, {"_id": 0})
    created.setdefault("applied_surcharges", [])
    
    return {
        "status": "duplicated",
        "original_id": line_item_id,
        "new_line_item": LineItemResponse(**created)
    }

@api_router.delete("/line-items/{line_item_id}")
async def delete_line_item(line_item_id: str, user: dict = Depends(get_current_user)):
    result = await db.line_items.delete_one({"id": line_item_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Line item not found")
    return {"status": "deleted"}

# ============== PRICING PREVIEW ==============

@api_router.post("/pricing/preview")
async def preview_pricing(request: PricingPreviewRequest, user: dict = Depends(get_current_user)):
    target_sov = request.target_sov if request.target_sov else 100.0
    pricing = await calculate_line_item_pricing(
        request.country_id, request.start_date, request.end_date, request.spot_length,
        request.selected_stores, request.selected_days, request.selected_hours,
        request.selected_surcharges, request.filter_countries, None, target_sov
    )
    return pricing

# ============== DATA IMPORT ==============

@api_router.post("/import/stores")
async def import_stores(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    """Import stores from JSON/CSV/Excel file with full AMC and inventory data.
    Countries are automatically created/updated from the import.
    """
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
        
        created = 0
        updated = 0
        countries_created = []
        
        for player in players:
            location = player.get('location', {})
            
            # Get or create country from inventory data
            country_code = location.get('country_code', player.get('country_code', ''))
            if not country_code:
                continue  # Skip if no country code
                
            # Normalize country codes
            country_map = {"CHE": "CH", "AUT": "AT", "DEU": "DE", "ESP": "ES", "TUR": "TR", 
                          "NLD": "NL", "POL": "PL", "HUN": "HU", "GBR": "GB"}
            country_code = country_map.get(country_code, country_code)
            
            country = await db.countries.find_one({"code": country_code}, {"_id": 0})
            if not country:
                country_id = str(uuid.uuid4())
                country_name = {
                    "DE": "Germany", "AT": "Austria", "CH": "Switzerland", 
                    "ES": "Spain", "TR": "Turkey", "NL": "Netherlands",
                    "PL": "Poland", "HU": "Hungary", "GB": "United Kingdom"
                }.get(country_code, country_code)
                await db.countries.insert_one({
                    "id": country_id, "name": country_name, 
                    "code": country_code, "currency": "EUR"
                })
                countries_created.append(country_code)
                logger.info(f"Created new country from import: {country_code}")
            else:
                country_id = country["id"]
            
            # Determine brand/network from name or data
            store_name = location.get('name', player.get('name', ''))
            brand = "Saturn" if "Saturn" in store_name else "MediaMarkt"
            
            # Network identification from subnet field
            # Empty/null subnet -> "TV Department"
            # "InstoreTV Department" -> "TV Department" (normalize)
            # Other values -> keep as new network
            raw_subnet = (
                player.get('subnet') or 
                player.get('Subnet') or
                player.get('sub_net') or 
                player.get('Sub_Net') or
                player.get('SubNet') or
                player.get('network') or 
                location.get('subnet') or
                ''  # Empty string if nothing found
            )
            
            # Normalize network value
            raw_subnet = str(raw_subnet).strip()
            if not raw_subnet or raw_subnet.lower() in ['', 'null', 'none']:
                # Empty -> default to TV Department
                network = 'TV Department'
            elif 'InstoreTV Department' in raw_subnet or raw_subnet == 'InstoreTV Department':
                # Normalize InstoreTV Department -> TV Department
                network = 'TV Department'
            else:
                # Keep other values as new networks
                network = raw_subnet
            
            # Get weekly impressions from contacts
            contacts = player.get('contacts', {})
            weekly_impressions = contacts.get('weekly', 0)
            contact_class = get_contact_class(weekly_impressions)
            
            # Extract state from location
            state = location.get('state_code', '')
            
            # Store AMC data (hourly impressions per day)
            amc_data = player.get('amc', {})
            
            # Store base CPM data
            base_cpm_data = player.get('base_cpm', {})
            
            # Business hours
            business_hours = player.get('business_hours', {})
            
            external_id = player.get('id', '')
            
            store_doc = {
                "id": str(uuid.uuid4()),
                "external_id": external_id,
                "name": store_name,
                "country_id": country_id,
                "city": location.get('city', player.get('city', '')),
                "zip": str(location.get('zip', player.get('zip', ''))),
                "lat": float(location.get('lat', player.get('lat', 0))),
                "lng": float(location.get('lon', location.get('lng', player.get('lng', 0)))),
                "street": location.get('street', player.get('street', '')),
                "street_number": str(location.get('street_number', player.get('street_number', ''))),
                "brand": brand,
                "network": network,
                "state": state,
                "weekly_impressions": weekly_impressions,
                "contact_class": contact_class,
                "screen_count": player.get('screen_count', 1),
                "requests_per_hour": player.get('requests_per_hour', 48),
                "amc_data": amc_data,
                "base_cpm_data": base_cpm_data,
                "business_hours": business_hours,
                "booking_types": player.get('booking_types', []),
                "active": player.get('active', True)
            }
            
            # Check if store exists by external_id
            existing = await db.stores.find_one({"external_id": external_id})
            if existing and external_id:
                await db.stores.update_one({"external_id": external_id}, {"$set": store_doc})
                updated += 1
            elif external_id:
                await db.stores.insert_one(store_doc)
                created += 1
        
        return {
            "created": created, 
            "updated": updated, 
            "total_processed": len(players),
            "countries_created": countries_created
        }
    
    except Exception as e:
        logger.error(f"Import error: {str(e)}")
        raise HTTPException(status_code=400, detail=f"Import failed: {str(e)}")

@api_router.post("/import/stores-csv-selection")
async def import_stores_from_csv(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    """Import store selection from CSV for line items (by external_id, zip, or city)"""
    content = await file.read()
    
    try:
        if file.filename.endswith('.csv'):
            # Try reading with header first, then without
            try:
                df = pd.read_csv(BytesIO(content))
                # Check if first row looks like data (starts with MMS or SP or is numeric)
                first_col = df.columns[0] if len(df.columns) > 0 else ""
                if str(first_col).startswith(('MMS', 'SP-', 'mms')) or str(first_col).replace('-','').replace('_','').isalnum():
                    # First row is data, not header - re-read without header
                    df = pd.read_csv(BytesIO(content), header=None, names=['store_id'])
            except:
                df = pd.read_csv(BytesIO(content), header=None, names=['store_id'])
        elif file.filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(BytesIO(content))
        else:
            raise HTTPException(status_code=400, detail="Use CSV or Excel format")
        
        store_ids = []
        
        # Get all values from first column if no recognized header
        if len(df.columns) == 1 or not any(col in df.columns for col in ['store_id', 'external_id', 'mms_id', 'zip', 'city']):
            # Single column or unrecognized headers - treat first column as store IDs
            raw_ids = df.iloc[:, 0].dropna().astype(str).tolist()
        elif 'store_id' in df.columns or 'external_id' in df.columns or 'mms_id' in df.columns:
            # Determine which column to use
            if 'mms_id' in df.columns:
                col = 'mms_id'
            elif 'store_id' in df.columns:
                col = 'store_id'
            else:
                col = 'external_id'
            raw_ids = df[col].dropna().astype(str).tolist()
        else:
            raw_ids = []
        
        if raw_ids:
            # Clean up IDs - remove MMS- prefix if present to get SP-* format
            cleaned_ids = []
            for raw_id in raw_ids:
                raw_id = str(raw_id).strip()
                # Remove "MMS-" prefix if present (MMS-SP-004828-G20 → SP-004828-G20)
                if raw_id.upper().startswith('MMS-'):
                    cleaned_id = raw_id[4:]  # Remove "MMS-"
                else:
                    cleaned_id = raw_id
                cleaned_ids.append(cleaned_id)
            
            # Try direct match with cleaned IDs
            stores = await db.stores.find({"external_id": {"$in": cleaned_ids}}, {"_id": 0, "id": 1, "external_id": 1}).to_list(10000)
            store_ids = [s["id"] for s in stores]
            
            # If no direct matches, try regex matching on numeric part
            if not store_ids:
                converted_patterns = []
                for raw_id in raw_ids:
                    # Extract numeric part (e.g., MMS-SP-004828-G20 → 004828)
                    numeric_part = ''.join(filter(str.isdigit, str(raw_id)))
                    if numeric_part and len(numeric_part) >= 4:
                        # Take first 6 digits or pad to 6
                        numeric_part = numeric_part[:6].zfill(6)
                        converted_patterns.append(numeric_part)
                
                if converted_patterns:
                    # Search for stores where external_id contains the numeric part
                    regex_patterns = [{"external_id": {"$regex": f".*{num}.*"}} for num in set(converted_patterns)]
                    stores = await db.stores.find({"$or": regex_patterns}, {"_id": 0, "id": 1}).to_list(10000)
                    store_ids = [s["id"] for s in stores]
        
        if 'zip' in df.columns and not store_ids:
            zips = df['zip'].dropna().astype(str).tolist()
            stores = await db.stores.find({"zip": {"$in": zips}}, {"_id": 0, "id": 1}).to_list(10000)
            store_ids = [s["id"] for s in stores]
        if 'city' in df.columns and not store_ids:
            cities = df['city'].dropna().tolist()
            stores = await db.stores.find({"city": {"$in": cities}}, {"_id": 0, "id": 1}).to_list(10000)
            store_ids = [s["id"] for s in stores]
        
        return {"store_ids": store_ids, "count": len(store_ids)}
    
    except Exception as e:
        logger.error(f"CSV import error: {str(e)}")
        raise HTTPException(status_code=400, detail=f"Import failed: {str(e)}")

# ============== INVENTORY EXPORT API ==============

@api_router.get("/inventory/export")
async def export_inventory(
    country_id: Optional[str] = None,
    format: str = "json",
    user: dict = Depends(get_current_user)
):
    """Export inventory data as JSON for external systems"""
    query = {"country_id": country_id} if country_id else {}
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    
    # Format for export
    inventory = []
    for store in stores:
        inventory.append({
            "id": store.get("external_id", store.get("id")),
            "name": store.get("name"),
            "location": {
                "city": store.get("city"),
                "zip": store.get("zip"),
                "lat": store.get("lat"),
                "lng": store.get("lng"),
                "country_code": store.get("country_id"),
                "state": store.get("state"),
                "street": store.get("street"),
                "street_number": store.get("street_number")
            },
            "brand": store.get("brand"),
            "contacts": {
                "weekly": store.get("weekly_impressions", 0)
            },
            "contact_class": store.get("contact_class", 4),
            "screen_count": store.get("screen_count", 1),
            "amc": store.get("amc_data", {}),
            "business_hours": store.get("business_hours", {}),
            "active": store.get("active", True)
        })
    
    return {"players": inventory, "total": len(inventory)}

# ============== SALESFORCE API ==============

@api_router.post("/salesforce/sync")
async def sync_to_salesforce(
    campaign_id: str,
    user: dict = Depends(get_current_user)
):
    """Prepare data for Salesforce sync (impressions, CPM, budget)"""
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    customer = await db.customers.find_one({"id": campaign["customer_id"]}, {"_id": 0})
    line_items = await db.line_items.find({"campaign_id": campaign_id}, {"_id": 0}).to_list(1000)
    
    total_impressions = sum(li.get("impressions", 0) for li in line_items)
    total_budget = sum(li.get("gross_price", 0) for li in line_items)
    avg_cpm = (total_budget / (total_impressions / 1000)) if total_impressions > 0 else 0
    
    # Salesforce payload structure
    sf_payload = {
        "campaign": {
            "name": campaign["name"],
            "customer": customer["name"] if customer else "Unknown",
            "start_date": campaign["start_date"],
            "end_date": campaign["end_date"],
            "status": campaign["status"],
            "programmatic_guaranteed": campaign.get("programmatic_guaranteed", False)
        },
        "metrics": {
            "total_impressions": total_impressions,
            "total_budget": round(total_budget, 2),
            "average_cpm": round(avg_cpm, 2),
            "currency": "EUR"
        },
        "line_items": [
            {
                "name": li["name"],
                "sku": li.get("sku", ""),
                "impressions": li.get("impressions", 0),
                "cpm": li.get("cpm", 0),
                "budget": li.get("gross_price", 0),
                "start_date": li["start_date"],
                "end_date": li["end_date"],
                "stores_count": len(li.get("selected_stores", []))
            }
            for li in line_items
        ],
        "description": f"MMS Store Activator Campaign: {campaign['name']} | "
                      f"{len(line_items)} Line Items | "
                      f"{total_impressions:,} Impressions | "
                      f"€{total_budget:,.2f} Budget"
    }
    
    # NOTE: Actual Salesforce API integration would happen here
    # For now, return the prepared payload
    return {
        "status": "prepared",
        "message": "Salesforce sync data prepared. Configure SF credentials to enable auto-sync.",
        "payload": sf_payload
    }

# ============== EXPORT ==============

@api_router.get("/export/campaign/{campaign_id}")
async def export_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """
    Export campaign as Excel offer using the official MMS Offer Template format.
    Creates different sheets based on campaign type (IO vs Programmatic Guaranteed).
    
    Template structure based on: 20251028_Offer Template NEW.xlsx
    - Offer IO: For standard campaigns
    - Offer Programmatic Guaranteed: For PG campaigns
    """
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    customer = await db.customers.find_one({"id": campaign["customer_id"]}, {"_id": 0})
    country = await db.countries.find_one({"id": campaign.get("country_id")}, {"_id": 0}) if campaign.get("country_id") else None
    line_items = await db.line_items.find({"campaign_id": campaign_id}, {"_id": 0}).to_list(1000)
    
    # Get all stores for line items
    all_store_ids = set()
    for li in line_items:
        all_store_ids.update(li.get("selected_stores", []))
    all_stores = await db.stores.find({"id": {"$in": list(all_store_ids)}}, {"_id": 0}).to_list(10000)
    
    output = BytesIO()
    is_programmatic = campaign.get("programmatic_guaranteed", False)
    
    with pd.ExcelWriter(output, engine='xlsxwriter') as writer:
        workbook = writer.book
        
        # ===== Formats =====
        title_format = workbook.add_format({
            'bold': True, 'font_size': 14, 'font_color': '#DF0000'
        })
        header_format = workbook.add_format({
            'bold': True, 'bg_color': '#DF0000', 'font_color': 'white',
            'border': 1, 'align': 'center', 'valign': 'vcenter', 'text_wrap': True
        })
        label_format = workbook.add_format({'bold': True, 'align': 'left'})
        cell_format = workbook.add_format({'border': 1, 'align': 'left', 'valign': 'vcenter'})
        number_format = workbook.add_format({'border': 1, 'num_format': '#,##0', 'align': 'right'})
        currency_format = workbook.add_format({'border': 1, 'num_format': '€#,##0.00', 'align': 'right'})
        percent_format = workbook.add_format({'border': 1, 'num_format': '0.00%', 'align': 'right'})
        date_format = workbook.add_format({'border': 1, 'num_format': 'yyyy-mm-dd', 'align': 'center'})
        total_format = workbook.add_format({
            'bold': True, 'border': 2, 'bg_color': '#F9FAFB', 'num_format': '€#,##0.00'
        })
        
        # ===== Main Offer Sheet =====
        sheet_name = 'Offer Programmatic Guaranteed' if is_programmatic else 'Offer IO'
        ws = workbook.add_worksheet(sheet_name)
        
        # Column widths
        ws.set_column('A:A', 15)
        ws.set_column('B:B', 15)
        ws.set_column('C:C', 20)
        ws.set_column('D:D', 15)
        ws.set_column('E:E', 12) if is_programmatic else None
        ws.set_column('E:N' if is_programmatic else 'D:M', 14)
        
        # Row 1: Title
        ws.write('A1', sheet_name, title_format)
        
        # Row 4-10: Header Info (matching template)
        ws.write('A4', 'Marketingplan', title_format)
        ws.write('A5', 'Client', label_format)
        ws.write('B5', customer["name"] if customer else "N/A", cell_format)
        ws.write('A6', 'Agency', label_format)
        ws.write('B6', customer.get("company", "Direct") if customer else "Direct", cell_format)
        ws.write('A7', 'Date', label_format)
        ws.write('B7', datetime.now(timezone.utc).strftime('%Y-%m-%d'), cell_format)
        ws.write('A8', 'Country', label_format)
        ws.write('B8', country["code"] if country else "DE", cell_format)
        
        # Calculate totals for header
        total_impressions = sum(li.get("impressions", 0) for li in line_items)
        total_playouts = sum(li.get("playouts", 0) for li in line_items)
        total_gross = sum(li.get("gross_price", 0) for li in line_items)
        avg_cpm = total_gross / (total_impressions / 1000) if total_impressions > 0 else 0
        
        ws.write('A9', 'Total Mediamarkt Saturn', label_format)
        ws.write('B9', total_gross, currency_format)
        ws.write('A10', 'Total overall', label_format)
        ws.write('B10', total_gross, currency_format)
        
        # Row 13: Column Headers (matching template structure)
        # Determine which columns to show based on calculation mode of line items
        row = 12  # 0-indexed, so row 13
        
        # Check if any line items use specific calculation modes
        has_sov_items = any(li.get("calculation_mode") == "auto" and li.get("target_sov", 100) < 100 for li in line_items)
        has_frequency_items = any(li.get("calculation_mode") == "manual_frequency" for li in line_items)
        
        if is_programmatic:
            # Programmatic Guaranteed columns with SSP
            headers = ['region', 'Medium', 'company', 'Targeting', 'SSP', 'campaign start', 
                      'campaign end', 'Selected Stores', 'Spot in Sec']
        else:
            # Standard IO columns
            headers = ['region', 'Medium', 'company', 'Targeting', 'campaign start', 
                      'campaign end', 'Selected Stores', 'Spot in Sec']
        
        # Add SOV or Frequency columns based on campaign type
        if has_sov_items:
            headers.extend(['Share of Voice', 'playouts campaign'])
        elif has_frequency_items:
            headers.extend(['Playouts per hour', 'playouts campaign'])
        
        # Common columns for all types
        headers.extend(['Impressions', 'CPM', 'Gross Media', 
                       'Cash discount in %', 'N/-/-', 'AE %', 'N/N/-', 'Kommentare'])
        
        for col, header in enumerate(headers):
            ws.write(row, col, header, header_format)
        
        # Row 14+: Line Items Data
        row += 1
        for li in line_items:
            col = 0
            stores_count = len(li.get("selected_stores", []))
            
            # Determine targeting based on days/hours selection
            targeting = "Time" if (len(li.get("selected_days", [])) < 6 or len(li.get("selected_hours", [])) < 11) else "ROS"
            
            # Get discount values from line item
            gross_price = li.get("gross_price", 0)
            discount_percent = li.get("discount_percent", 0)
            ae_percent = li.get("ae_percent", 0)
            calculation_mode = li.get("calculation_mode", "auto")
            
            # Calculate cascade: Brutto → Rabatt → N/-/- → AE → N/N/-
            net_price = gross_price * (1 - discount_percent / 100)  # N/-/-
            net_net_price = net_price * (1 - ae_percent / 100)       # N/N/-
            
            # Common first columns
            ws.write(row, col, "National", cell_format); col += 1
            ws.write(row, col, "Instore TV", cell_format); col += 1
            ws.write(row, col, "Mediamarkt Saturn", cell_format); col += 1
            ws.write(row, col, targeting, cell_format); col += 1
            
            if is_programmatic:
                ws.write(row, col, "SSP1", cell_format); col += 1  # SSP column for PG
            
            ws.write(row, col, li["start_date"], date_format); col += 1
            ws.write(row, col, li["end_date"], date_format); col += 1
            ws.write(row, col, stores_count, number_format); col += 1  # Selected Stores
            ws.write(row, col, li.get("spot_length", 10), number_format); col += 1
            
            # SOV or Frequency columns
            if has_sov_items:
                sov = li.get("share_of_voice", li.get("target_sov", 100))
                ws.write(row, col, sov / 100 if sov > 1 else sov, percent_format); col += 1  # Share of Voice
                ws.write(row, col, li.get("playouts", 0), number_format); col += 1  # playouts campaign
            elif has_frequency_items:
                frequency = li.get("manual_frequency", 48)  # Default 48 playouts/hour
                ws.write(row, col, frequency, number_format); col += 1  # Playouts per hour
                ws.write(row, col, li.get("playouts", 0), number_format); col += 1  # playouts campaign
            
            # Common final columns
            ws.write(row, col, li.get("impressions", 0), number_format); col += 1
            ws.write(row, col, li.get("cpm", 0), currency_format); col += 1
            ws.write(row, col, gross_price, currency_format); col += 1  # Gross Media
            ws.write(row, col, discount_percent / 100, percent_format); col += 1  # Cash discount %
            ws.write(row, col, net_price, currency_format); col += 1  # N/-/-
            ws.write(row, col, ae_percent / 100, percent_format); col += 1  # AE %
            ws.write(row, col, net_net_price, currency_format); col += 1  # N/N/-
            ws.write(row, col, li.get("name", ""), cell_format)  # Kommentare (use line item name)
            
            row += 1
        
        # Calculate totals
        total_brutto = sum(li.get("gross_price", 0) for li in line_items)
        total_net = sum(li.get("gross_price", 0) * (1 - li.get("discount_percent", 0) / 100) for li in line_items)
        total_net_net = sum(li.get("gross_price", 0) * (1 - li.get("discount_percent", 0) / 100) * (1 - li.get("ae_percent", 0) / 100) for li in line_items)
        
        # Totals row - adjust column position based on extra columns
        row += 1
        ws.write(row, 0, 'TOTAL', total_format)
        
        # Calculate total column start based on which extra columns are present
        base_col = 8 if is_programmatic else 7  # After spot_length
        if has_sov_items or has_frequency_items:
            base_col += 2  # Skip SOV/Frequency + playouts campaign columns
        
        # Find Impressions column
        impressions_col = base_col
        ws.write(row, impressions_col, total_impressions, workbook.add_format({'bold': True, 'border': 2, 'num_format': '#,##0'}))
        ws.write(row, impressions_col + 1, avg_cpm, workbook.add_format({'bold': True, 'border': 2, 'num_format': '€#,##0.00'}))
        ws.write(row, impressions_col + 2, total_brutto, total_format)  # Total Gross Media
        ws.write(row, impressions_col + 4, total_net, total_format)      # Total N/-/-
        ws.write(row, impressions_col + 6, total_net_net, total_format)  # Total N/N/-
        
        # Notes section
        row += 3
        ws.write(row, 0, 'Note', label_format)
        ws.write(row + 1, 0, 'The general terms and conditions apply.', cell_format)
        ws.write(row + 2, 0, 'Creatives must be delivered 5 working days prior to campaign start.', cell_format)
        ws.write(row + 3, 0, 'Base prices are in euros (€).', cell_format)
        
        # ===== Line Items Detail Sheet =====
        ws2 = workbook.add_worksheet('Line Items Detail')
        ws2.set_column('A:A', 25)
        ws2.set_column('B:P', 15)
        
        detail_headers = ['Line Item', 'SKU', 'Start Date', 'End Date', 'Days', 'Hours', 
                         'Spot Length', 'Playouts', 'Impressions', 'CPM', 
                         'Brutto', 'Rabatt %', 'N/-/-', 'AE %', 'N/N/-', 'Stores']
        for col, header in enumerate(detail_headers):
            ws2.write(0, col, header, header_format)
        
        for row_idx, li in enumerate(line_items, start=1):
            gross_price = li.get("gross_price", 0)
            discount_percent = li.get("discount_percent", 0)
            ae_percent = li.get("ae_percent", 0)
            net_price = li.get("net_price", gross_price * (1 - discount_percent / 100))
            net_net_price = li.get("net_net_price", net_price * (1 - ae_percent / 100))
            
            ws2.write(row_idx, 0, li["name"], cell_format)
            ws2.write(row_idx, 1, li.get("sku", ""), cell_format)
            ws2.write(row_idx, 2, li["start_date"], cell_format)
            ws2.write(row_idx, 3, li["end_date"], cell_format)
            ws2.write(row_idx, 4, len(li.get("selected_days", [])), number_format)
            ws2.write(row_idx, 5, len(li.get("selected_hours", [])), number_format)
            ws2.write(row_idx, 6, li.get("spot_length", 10), number_format)
            ws2.write(row_idx, 7, li.get("playouts", 0), number_format)
            ws2.write(row_idx, 8, li.get("impressions", 0), number_format)
            ws2.write(row_idx, 9, li.get("cpm", 0), currency_format)
            ws2.write(row_idx, 10, gross_price, currency_format)
            ws2.write(row_idx, 11, discount_percent / 100, percent_format)
            ws2.write(row_idx, 12, net_price, currency_format)
            ws2.write(row_idx, 13, ae_percent / 100, percent_format)
            ws2.write(row_idx, 14, net_net_price, currency_format)
            ws2.write(row_idx, 15, len(li.get("selected_stores", [])), number_format)
        
        # ===== Stores Sheet =====
        ws3 = workbook.add_worksheet('Stores')
        ws3.set_column('A:G', 20)
        
        store_headers = ['Store Name', 'City', 'ZIP', 'Brand', 'Contact Class', 'Weekly Impressions', 'Screens']
        for col, header in enumerate(store_headers):
            ws3.write(0, col, header, header_format)
        
        for row_idx, store in enumerate(all_stores, start=1):
            ws3.write(row_idx, 0, store.get("name", ""), cell_format)
            ws3.write(row_idx, 1, store.get("city", ""), cell_format)
            ws3.write(row_idx, 2, store.get("zip", ""), cell_format)
            ws3.write(row_idx, 3, store.get("brand", ""), cell_format)
            ws3.write(row_idx, 4, f'Class {store.get("contact_class", 4)}', cell_format)
            ws3.write(row_idx, 5, store.get("weekly_impressions", 0), number_format)
            ws3.write(row_idx, 6, store.get("screen_count", 1), number_format)
    
    output.seek(0)
    campaign_name_safe = campaign['name'].replace(' ', '_').replace('/', '-')
    date_str = datetime.now(timezone.utc).strftime('%Y%m%d')
    filename = f"MMS_Offer_{campaign_name_safe}_{date_str}.xlsx"
    
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

# ============== FORECAST ==============

@api_router.get("/forecast/filter-options")
async def get_forecast_filter_options(
    country_id: Optional[str] = None,
    state: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get cascading filter options for forecast page"""
    # Build query based on selected filters
    store_query = {}
    if country_id:
        store_query["country_id"] = country_id
    if state:
        store_query["state"] = state
    
    stores = await db.stores.find(store_query, {"_id": 0, "country_id": 1, "state": 1, "city": 1, "network": 1}).to_list(10000)
    
    # Get unique values
    countries = await db.countries.find({}, {"_id": 0}).to_list(100)
    states = sorted(list(set(s.get("state", "") for s in stores if s.get("state"))))
    cities = sorted(list(set(s.get("city", "") for s in stores if s.get("city"))))
    networks = sorted(list(set(s.get("network", "TV Department") for s in stores if s.get("network"))))
    
    return {
        "countries": [{"id": c["id"], "name": c["name"]} for c in countries],
        "states": states,
        "cities": cities,
        "networks": networks
    }

@api_router.get("/forecast/summary")
async def get_forecast_summary(
    country_id: Optional[str] = None,
    state: Optional[str] = None,
    city: Optional[str] = None,
    store_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get forecast summary based on ACTUAL campaigns with status booked/reserved"""
    store_query = {}
    if country_id:
        store_query["country_id"] = country_id
    if state:
        store_query["state"] = state
    if city:
        store_query["city"] = {"$regex": city, "$options": "i"}
    if store_id:
        store_query["id"] = store_id
    
    stores = await db.stores.find(store_query, {"_id": 0}).to_list(10000)
    store_ids = [s["id"] for s in stores]
    
    if not store_ids:
        return {
            "total_inventory": 0, "booked_inventory": 0, "reserved_inventory": 0,
            "remaining_inventory": 0, "fill_rate": 0, "revenue_potential": 0, 
            "revenue_booked": 0, "stores_count": 0
        }
    
    total_weekly_impressions = sum(s.get("weekly_impressions", 0) for s in stores)
    
    # Get CPM settings
    cpm_settings = await db.cpm_settings.find_one({"country_id": country_id} if country_id else {}, {"_id": 0})
    base_cpm = cpm_settings.get("base_cpm_q1q3", cpm_settings.get("base_cpm_10s", 10.0)) if cpm_settings else 10.0
    
    # Build campaign date filter
    campaign_query = {
        "status": {"$in": ["booked", "reserved", "confirmed"]},
        "is_archived": {"$ne": True}
    }
    
    # Get ACTUAL booked and reserved line items
    campaigns = await db.campaigns.find(campaign_query, {"_id": 0, "id": 1, "status": 1, "start_date": 1, "end_date": 1}).to_list(10000)
    
    # Filter campaigns by date range if specified
    if start_date or end_date:
        filtered_campaigns = []
        for c in campaigns:
            c_start = c.get("start_date", "")
            c_end = c.get("end_date", "")
            
            # Check overlap with filter range
            if start_date and c_end < start_date:
                continue
            if end_date and c_start > end_date:
                continue
            filtered_campaigns.append(c)
        campaigns = filtered_campaigns
    
    campaign_ids = [c["id"] for c in campaigns]
    campaign_status_map = {c["id"]: c.get("status", "draft") for c in campaigns}
    
    # Get line items for these campaigns
    booked_impressions = 0
    reserved_impressions = 0
    booked_revenue = 0
    reserved_revenue = 0
    
    if campaign_ids:
        line_items = await db.line_items.find({
            "campaign_id": {"$in": campaign_ids}
        }, {"_id": 0}).to_list(10000)
        
        for li in line_items:
            # Check if any of the line item's stores are in our query
            li_stores = set(li.get("selected_stores", []))
            if not li_stores or li_stores.intersection(set(store_ids)):
                status = campaign_status_map.get(li["campaign_id"], "draft")
                
                impressions = li.get("impressions", 0)
                revenue = li.get("gross_price", 0)
                
                if status == "booked":
                    booked_impressions += impressions
                    booked_revenue += revenue
                elif status in ["reserved", "confirmed"]:
                    reserved_impressions += impressions
                    reserved_revenue += revenue
    
    remaining = max(0, total_weekly_impressions - booked_impressions - reserved_impressions)
    fill_rate = ((booked_impressions + reserved_impressions) / total_weekly_impressions * 100) if total_weekly_impressions > 0 else 0
    revenue_potential = (remaining / 1000) * base_cpm
    
    return {
        "total_inventory": total_weekly_impressions,
        "booked_inventory": booked_impressions,
        "reserved_inventory": reserved_impressions,
        "remaining_inventory": remaining,
        "fill_rate": round(fill_rate, 1),
        "revenue_potential": round(revenue_potential, 2),
        "revenue_booked": round(booked_revenue, 2),
        "revenue_reserved": round(reserved_revenue, 2),
        "stores_count": len(stores)
    }

@api_router.get("/forecast/time-series")
async def get_forecast_time_series(country_id: Optional[str] = None, days: int = 30, user: dict = Depends(get_current_user)):
    """Get time series forecast based on ACTUAL campaign bookings (only booked/reserved)"""
    data = []
    base_date = datetime.now(timezone.utc)
    
    # Get only booked/reserved campaigns
    campaign_query = {
        "status": {"$in": ["booked", "reserved", "confirmed"]},
        "is_archived": {"$ne": True}
    }
    if country_id:
        campaign_query["country_id"] = country_id
    
    campaigns = await db.campaigns.find(campaign_query, {"_id": 0, "id": 1}).to_list(10000)
    campaign_ids = [c["id"] for c in campaigns]
    
    # Get line items only from booked/reserved campaigns
    line_items = []
    if campaign_ids:
        line_items = await db.line_items.find(
            {"campaign_id": {"$in": campaign_ids}}, 
            {"_id": 0}
        ).to_list(10000)
    
    # Get total inventory per day (from stores)
    store_query = {"country_id": country_id} if country_id else {}
    stores = await db.stores.find(store_query, {"_id": 0}).to_list(10000)
    daily_inventory = sum(s.get("weekly_impressions", 0) for s in stores) / 7  # Daily average
    
    for i in range(days):
        date = base_date + timedelta(days=i)
        date_str = date.strftime("%Y-%m-%d")
        
        # Count impressions booked for this date
        booked_for_date = 0
        for li in line_items:
            try:
                start = datetime.fromisoformat(li["start_date"].replace('Z', '+00:00') if 'Z' in li["start_date"] else li["start_date"])
                end = datetime.fromisoformat(li["end_date"].replace('Z', '+00:00') if 'Z' in li["end_date"] else li["end_date"])
                
                if start.date() <= date.date() <= end.date():
                    # Calculate daily impressions for this line item
                    total_days = max(1, (end - start).days + 1)
                    daily_impressions = li.get("impressions", 0) / total_days
                    booked_for_date += daily_impressions
            except:
                continue
        
        total = int(daily_inventory)
        booked = int(booked_for_date)
        
        data.append({
            "date": date_str,
            "total": total,
            "booked": booked,
            "fill_rate": round(booked / total * 100, 1) if total > 0 else 0,
            "revenue": round(booked * 0.001 * 10, 2)  # Estimated revenue
        })
    
    return data

@api_router.get("/forecast/heatmap")
async def get_forecast_heatmap(
    country_id: Optional[str] = None,
    state: Optional[str] = None,
    city: Optional[str] = None,
    network: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get heatmap data showing ACTUAL fill rate from reserved/booked campaigns"""
    query = {}
    if country_id:
        query["country_id"] = country_id
    if state:
        query["state"] = state
    if city:
        query["city"] = {"$regex": city, "$options": "i"}
    if network:
        query["network"] = network
    
    stores = await db.stores.find(query, {"_id": 0}).to_list(100)
    
    # Get all reserved/booked campaigns
    campaign_query = {"status": {"$in": ["reserved", "booked"]}}
    blocking_campaigns = await db.campaigns.find(
        campaign_query,
        {"_id": 0, "id": 1, "status": 1, "start_date": 1, "end_date": 1}
    ).to_list(10000)
    
    # Filter by date range if specified
    if start_date or end_date:
        filtered = []
        for c in blocking_campaigns:
            c_start = c.get("start_date", "")
            c_end = c.get("end_date", "")
            if start_date and c_end < start_date:
                continue
            if end_date and c_start > end_date:
                continue
            filtered.append(c)
        blocking_campaigns = filtered
    
    blocking_campaign_ids = [c["id"] for c in blocking_campaigns]
    campaign_status_map = {c["id"]: c.get("status", "reserved") for c in blocking_campaigns}
    
    # Get line items from blocking campaigns
    blocking_line_items = []
    if blocking_campaign_ids:
        blocking_line_items = await db.line_items.find(
            {"campaign_id": {"$in": blocking_campaign_ids}},
            {"_id": 0, "campaign_id": 1, "selected_stores": 1, "filter_countries": 1, "selected_days": 1, "selected_hours": 1, "playouts": 1}
        ).to_list(10000)
    
    data = []
    days = ["1", "2", "3", "4", "5", "6", "0"]  # Mon-Sun
    day_names = {"1": "Mo", "2": "Di", "3": "Mi", "4": "Do", "5": "Fr", "6": "Sa", "0": "So"}
    hours = list(range(8, 21))
    
    for store in stores[:50]:  # Limit to 50 stores for performance
        store_id = store["id"]
        amc_data = store.get("amc_data", {})
        requests_per_hour = store.get("requests_per_hour", 48)
        
        store_data = {
            "store_id": store_id,
            "store_name": store["name"],
            "city": store.get("city", ""),
            "state": store.get("state", ""),
            "brand": store.get("brand", ""),
            "weekly_impressions": store.get("weekly_impressions", 0),
            "days": []
        }
        
        for day in days:
            day_data = {
                "day": day,
                "day_name": day_names.get(day, day),
                "hours": []
            }
            
            for hour in hours:
                # Calculate available slots from AMC data
                amc_val = 0
                if day in amc_data and isinstance(amc_data[day], list):
                    if hour < len(amc_data[day]):
                        amc_val = float(amc_data[day][hour] or 0)
                
                # Calculate booked/reserved slots for this store/day/hour
                booked_slots = 0
                reserved_slots = 0
                
                for li in blocking_line_items:
                    li_stores = li.get("selected_stores", [])
                    li_countries = li.get("filter_countries", [])
                    li_days = li.get("selected_days", list(range(0, 7)))
                    li_hours = li.get("selected_hours", list(range(8, 21)))
                    
                    # Check if this line item affects this store
                    store_affected = False
                    if li_stores and store_id in li_stores:
                        store_affected = True
                    elif not li_stores and li_countries:
                        if store.get("country_id") in li_countries:
                            store_affected = True
                    elif not li_stores and not li_countries:
                        store_affected = True
                    
                    # Check if this day/hour is selected
                    day_int = int(day)
                    if store_affected and day_int in li_days and hour in li_hours:
                        li_playouts = li.get("playouts", 0)
                        li_stores_count = max(1, len(li_stores) if li_stores else 100)
                        li_days_count = max(1, len(li_days))
                        li_hours_count = max(1, len(li_hours))
                        slots_per_store_day_hour = li_playouts / (li_stores_count * li_days_count * li_hours_count)
                        
                        campaign_status = campaign_status_map.get(li["campaign_id"], "reserved")
                        if campaign_status == "booked":
                            booked_slots += slots_per_store_day_hour
                        else:
                            reserved_slots += slots_per_store_day_hour
                
                # Calculate fill rates
                available_slots = requests_per_hour
                total_blocked = booked_slots + reserved_slots
                fill_rate = min(100, int((total_blocked / available_slots) * 100)) if available_slots > 0 else 0
                
                # Determine status color: green (<60%), yellow (60-80%), red (>80%)
                if fill_rate < 60:
                    status = "available"  # Green
                elif fill_rate < 80:
                    status = "limited"    # Yellow
                else:
                    status = "full"       # Red
                
                day_data["hours"].append({
                    "hour": hour,
                    "amc": round(amc_val, 2),
                    "available_slots": available_slots,
                    "booked_slots": round(booked_slots, 1),
                    "reserved_slots": round(reserved_slots, 1),
                    "fill_rate": fill_rate,
                    "status": status
                })
            
            store_data["days"].append(day_data)
        
        # Calculate overall store fill rate
        total_booked = sum(h["booked_slots"] for d in store_data["days"] for h in d["hours"])
        total_reserved = sum(h["reserved_slots"] for d in store_data["days"] for h in d["hours"])
        total_available = sum(h["available_slots"] for d in store_data["days"] for h in d["hours"])
        store_data["overall_fill_rate"] = round((total_booked + total_reserved) / total_available * 100, 1) if total_available > 0 else 0
        store_data["total_booked"] = round(total_booked, 1)
        store_data["total_reserved"] = round(total_reserved, 1)
        
        data.append(store_data)
    
    return data

@api_router.get("/forecast/country-comparison")
async def get_country_comparison(user: dict = Depends(get_current_user)):
    countries = await db.countries.find({}, {"_id": 0}).to_list(100)
    
    import random
    data = []
    for country in countries:
        stores = await db.stores.count_documents({"country_id": country["id"]})
        total_impressions = 0
        store_list = await db.stores.find({"country_id": country["id"]}, {"_id": 0, "weekly_impressions": 1, "id": 1}).to_list(10000)
        total_impressions = sum(s.get("weekly_impressions", 0) for s in store_list)
        store_ids = [s["id"] for s in store_list]
        
        # Get actual booked impressions for this country
        booked_impressions = 0
        if store_ids:
            campaigns = await db.campaigns.find({
                "country_id": country["id"],
                "status": {"$in": ["booked", "reserved", "confirmed"]},
                "is_archived": {"$ne": True}
            }, {"_id": 0, "id": 1}).to_list(10000)
            campaign_ids = [c["id"] for c in campaigns]
            
            if campaign_ids:
                line_items = await db.line_items.find({
                    "campaign_id": {"$in": campaign_ids}
                }, {"_id": 0, "impressions": 1}).to_list(10000)
                booked_impressions = sum(li.get("impressions", 0) for li in line_items)
        
        fill_rate = (booked_impressions / total_impressions * 100) if total_impressions > 0 else 0
        
        data.append({
            "country": country["name"],
            "country_id": country["id"],
            "stores": stores,
            "total_inventory": total_impressions,
            "booked": booked_impressions,
            "fill_rate": round(fill_rate, 1),
            "revenue": round(booked_impressions * 0.001 * 10, 2)  # Estimated at €10 CPM
        })
    
    return data

# ============== STATS ==============

@api_router.get("/stats/overview")
async def get_stats_overview(user: dict = Depends(get_current_user)):
    countries_count = await db.countries.count_documents({})
    stores_count = await db.stores.count_documents({})
    customers_count = await db.customers.count_documents({})
    
    # Count campaigns by status
    campaigns_draft = await db.campaigns.count_documents({"status": "draft"})
    campaigns_reserved = await db.campaigns.count_documents({"status": "reserved"})
    campaigns_booked = await db.campaigns.count_documents({"status": "booked"})
    campaigns_archived = await db.campaigns.count_documents({"status": "archived"})
    
    # Active = reserved + booked (these block inventory)
    campaigns_active = campaigns_reserved + campaigns_booked
    
    # Get campaign IDs by status
    reserved_booked_campaigns = await db.campaigns.find(
        {"status": {"$in": ["reserved", "booked"]}}, 
        {"_id": 0, "id": 1}
    ).to_list(10000)
    reserved_booked_ids = [c["id"] for c in reserved_booked_campaigns]
    
    draft_campaigns = await db.campaigns.find(
        {"status": "draft"}, 
        {"_id": 0, "id": 1}
    ).to_list(10000)
    draft_ids = [c["id"] for c in draft_campaigns]
    
    # Get line items from reserved/booked campaigns (aktiv)
    active_line_items = await db.line_items.find(
        {"campaign_id": {"$in": reserved_booked_ids}}, 
        {"_id": 0, "impressions": 1, "gross_price": 1, "playouts": 1}
    ).to_list(10000)
    
    # Get line items from draft campaigns (geplant)
    draft_line_items = await db.line_items.find(
        {"campaign_id": {"$in": draft_ids}}, 
        {"_id": 0, "impressions": 1, "gross_price": 1, "playouts": 1}
    ).to_list(10000)
    
    # Active stats (reserved + booked)
    active_impressions = sum(li.get("impressions", 0) for li in active_line_items)
    active_revenue = sum(li.get("gross_price", 0) for li in active_line_items)
    active_playouts = sum(li.get("playouts", 0) for li in active_line_items)
    
    # Draft stats
    draft_impressions = sum(li.get("impressions", 0) for li in draft_line_items)
    draft_revenue = sum(li.get("gross_price", 0) for li in draft_line_items)
    draft_playouts = sum(li.get("playouts", 0) for li in draft_line_items)
    
    # Calculate Fillrate
    # Get total available inventory (all AdRequests from all stores)
    stores = await db.stores.find({"requests_per_hour": {"$exists": True}}, {"_id": 0, "requests_per_hour": 1}).to_list(10000)
    total_requests_per_hour = sum(s.get("requests_per_hour", 48) for s in stores)
    # Assume 14 hours × 7 days × 52 weeks for annual capacity (simplified)
    annual_capacity = total_requests_per_hour * 14 * 365  # Daily capacity × days
    
    # Fillrate = active playouts / capacity (for the period covered by active campaigns)
    fillrate = round((active_playouts / annual_capacity) * 100, 2) if annual_capacity > 0 else 0.0
    
    return {
        "countries": countries_count,
        "stores": stores_count,
        "customers": customers_count,
        # Campaign counts by status
        "campaigns_active": campaigns_active,  # reserved + booked
        "campaigns_draft": campaigns_draft,
        "campaigns_reserved": campaigns_reserved,
        "campaigns_booked": campaigns_booked,
        "campaigns_archived": campaigns_archived,
        # Active (reserved + booked) totals
        "total_impressions": active_impressions,
        "total_revenue": round(active_revenue, 2),
        "total_playouts": active_playouts,
        # Draft (geplant) totals
        "draft_impressions": draft_impressions,
        "draft_revenue": round(draft_revenue, 2),
        "draft_playouts": draft_playouts,
        # Fillrate
        "fillrate": fillrate,
        "annual_capacity": annual_capacity
    }

# ============== INVENTORY MANAGEMENT (Admin Protected) ==============

class AdminLoginRequest(BaseModel):
    password: str

@api_router.post("/admin/login")
async def admin_login(request: AdminLoginRequest):
    """Admin login for inventory management"""
    if request.password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid admin password")
    
    # Create admin token
    expire = datetime.now(timezone.utc) + timedelta(hours=8)
    payload = {"sub": "admin", "role": "admin", "exp": expire}
    token = jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)
    
    return {"access_token": token, "token_type": "bearer", "role": "admin"}

async def get_admin_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Verify admin token - accepts both old admin tokens and user tokens with admin role"""
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        
        # Check if it's an old-style admin token
        if payload.get("role") == "admin":
            return payload
        
        # Check if it's a user token - verify user has admin role
        user_id = payload.get("sub")
        if user_id and user_id != "admin":
            user = await db.users.find_one({"id": user_id}, {"_id": 0})
            if user:
                user_role = user.get("role", "read")
                # Auto-promote admin emails
                if user["email"].lower() in [e.lower() for e in ADMIN_EMAILS]:
                    user_role = "admin"
                if user_role == "admin":
                    return {"sub": user_id, "role": "admin", "email": user["email"]}
        
        raise HTTPException(status_code=403, detail="Admin access required")
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Admin token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid admin token")

@api_router.get("/admin/inventory")
async def get_admin_inventory(
    country_id: Optional[str] = None,
    page: int = 1,
    limit: int = 50,
    admin: dict = Depends(get_admin_user)
):
    """Get inventory for admin management (requires admin login)"""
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

@api_router.put("/admin/inventory/{store_id}")
async def update_inventory(store_id: str, updates: dict, admin: dict = Depends(get_admin_user)):
    """Update store inventory data (requires admin login)"""
    allowed_fields = ["weekly_impressions", "amc_data", "business_hours", "active", "contact_class", "screen_count", "brand", "state"]
    update_data = {k: v for k, v in updates.items() if k in allowed_fields}
    
    if "weekly_impressions" in update_data:
        update_data["contact_class"] = get_contact_class(update_data["weekly_impressions"])
    
    result = await db.stores.update_one({"id": store_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Store not found")
    
    return {"status": "updated"}

@api_router.delete("/admin/inventory/clear")
async def clear_all_inventory(admin: dict = Depends(get_admin_user)):
    """Clear all store inventory (requires admin login)"""
    result = await db.stores.delete_many({})
    return {"deleted": result.deleted_count}

@api_router.get("/admin/inventory/stats")
async def get_inventory_stats(admin: dict = Depends(get_admin_user)):
    """Get inventory statistics"""
    total_stores = await db.stores.count_documents({})
    active_stores = await db.stores.count_documents({"active": True})
    
    # Count by country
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
    
    # Count by brand
    mm_count = await db.stores.count_documents({"brand": "MediaMarkt"})
    saturn_count = await db.stores.count_documents({"brand": "Saturn"})
    
    # Count by contact class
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

# ============== USER MANAGEMENT (Admin Protected) ==============

@api_router.get("/admin/users")
async def get_all_users(admin: dict = Depends(get_admin_user)):
    """Get all users (requires admin login)"""
    users = await db.users.find({}, {"_id": 0, "password": 0, "password_hash": 0}).to_list(1000)
    # Ensure role is present for all users
    for u in users:
        u.setdefault("role", "read")
    return users

@api_router.put("/admin/users/{user_id}/role")
async def update_user_role(user_id: str, role_update: UserRoleUpdate, admin: dict = Depends(get_admin_user)):
    """Update user role (requires admin login)"""
    if role_update.role not in USER_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Must be one of: {USER_ROLES}")
    
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    result = await db.users.update_one({"id": user_id}, {"$set": {"role": role_update.role}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"status": "updated", "user_id": user_id, "role": role_update.role}

@api_router.delete("/admin/users/{user_id}")
async def delete_user(user_id: str, admin: dict = Depends(get_admin_user)):
    """Delete a user (requires admin login)"""
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"status": "deleted", "user_id": user_id}

@api_router.post("/admin/expire-reservations")
async def trigger_reservation_expiry(admin: dict = Depends(get_admin_user)):
    """Manually trigger check for expired reservations (requires admin)"""
    one_week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    
    # Find reserved campaigns with status_updated_at older than 7 days
    expired_campaigns = await db.campaigns.find({
        "status": "reserved",
        "$or": [
            {"status_updated_at": {"$lt": one_week_ago}},
            {"status_updated_at": None, "created_at": {"$lt": one_week_ago}}
        ]
    }, {"_id": 0, "id": 1, "name": 1, "status_updated_at": 1, "created_at": 1}).to_list(1000)
    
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

# System Settings Endpoints
@api_router.get("/admin/system-settings", response_model=SystemSettingsResponse)
async def get_system_settings(admin: dict = Depends(get_admin_user)):
    """Get global system settings (requires admin login)"""
    settings = await db.system_settings.find_one({"id": "global"}, {"_id": 0})
    if not settings:
        # Return defaults if no settings exist
        return SystemSettingsResponse()
    return SystemSettingsResponse(**settings)

@api_router.put("/admin/system-settings", response_model=SystemSettingsResponse)
async def update_system_settings(settings: SystemSettingsUpdate, admin: dict = Depends(get_admin_user)):
    """Update global system settings (requires admin login)"""
    update_data = {}
    if settings.impression_reduction_percent is not None:
        update_data["impression_reduction_percent"] = settings.impression_reduction_percent
    
    if update_data:
        await db.system_settings.update_one(
            {"id": "global"},
            {"$set": update_data},
            upsert=True
        )
    
    updated = await db.system_settings.find_one({"id": "global"}, {"_id": 0})
    if not updated:
        return SystemSettingsResponse()
    return SystemSettingsResponse(**updated)

# ============== NETWORK MANAGEMENT (Admin Protected) ==============

class NetworkCreate(BaseModel):
    name: str
    description: str = ""

class NetworkResponse(BaseModel):
    id: str
    name: str
    description: str
    store_count: int = 0

class NetworkAssignRequest(BaseModel):
    store_ids: List[str]
    network_name: str

@api_router.get("/admin/networks")
async def get_networks(admin: dict = Depends(get_admin_user)):
    """Get all networks with store counts"""
    # Get unique networks from stores
    pipeline = [
        {"$group": {"_id": "$network", "count": {"$sum": 1}}},
        {"$sort": {"_id": 1}}
    ]
    results = await db.stores.aggregate(pipeline).to_list(100)
    
    # Also get networks from dedicated collection
    saved_networks = await db.networks.find({}, {"_id": 0}).to_list(100)
    saved_network_names = {n["name"] for n in saved_networks}
    
    networks = []
    for r in results:
        network_name = r["_id"] or "Nicht zugeordnet"
        # Find description from saved networks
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
    
    # Add saved networks that don't have stores yet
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

@api_router.post("/admin/networks")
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

@api_router.delete("/admin/networks/{network_name}")
async def delete_network(network_name: str, admin: dict = Depends(get_admin_user)):
    """Delete a network (stores will be set to 'Nicht zugeordnet')"""
    # Update all stores with this network to "Nicht zugeordnet"
    await db.stores.update_many(
        {"network": network_name},
        {"$set": {"network": "Nicht zugeordnet"}}
    )
    # Delete from networks collection
    await db.networks.delete_one({"name": network_name})
    return {"status": "deleted", "network": network_name}

@api_router.post("/admin/networks/assign")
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

@api_router.post("/admin/networks/assign-csv")
async def assign_stores_to_network_csv(
    file: UploadFile = File(...),
    network_name: str = Form(...),
    admin: dict = Depends(get_admin_user)
):
    """Assign stores to a network via CSV upload (same format as campaign CSV)"""
    content = await file.read()
    
    try:
        # Parse CSV - same logic as stores-csv-selection
        try:
            df = pd.read_csv(BytesIO(content))
            first_col = df.columns[0] if len(df.columns) > 0 else ""
            if str(first_col).startswith(('MMS', 'SP-', 'mms')) or str(first_col).replace('-','').replace('_','').isalnum():
                df = pd.read_csv(BytesIO(content), header=None, names=['store_id'])
        except:
            df = pd.read_csv(BytesIO(content), header=None, names=['store_id'])
        
        # Get all values from first column
        raw_ids = df.iloc[:, 0].dropna().astype(str).tolist()
        
        store_ids = []
        if raw_ids:
            # Clean up IDs - remove MMS- prefix if present
            cleaned_ids = []
            for raw_id in raw_ids:
                raw_id = str(raw_id).strip()
                if raw_id.upper().startswith('MMS-'):
                    cleaned_id = raw_id[4:]
                else:
                    cleaned_id = raw_id
                cleaned_ids.append(cleaned_id)
            
            # Try direct match with cleaned IDs
            stores = await db.stores.find({"external_id": {"$in": cleaned_ids}}, {"_id": 0, "id": 1}).to_list(10000)
            store_ids = [s["id"] for s in stores]
            
            # If no direct matches, try regex matching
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
        
        # Update stores with network
        result = await db.stores.update_many(
            {"id": {"$in": store_ids}},
            {"$set": {"network": network_name}}
        )
        
        # Ensure network exists in networks collection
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

# ============== SCREEN PACKAGES (Store Bundles) ==============

@api_router.get("/screen-packages")
async def get_screen_packages(user: dict = Depends(get_current_user)):
    """Get all screen packages"""
    packages = await db.screen_packages.find({}, {"_id": 0}).to_list(1000)
    # Add store count to each package
    for pkg in packages:
        pkg["store_count"] = len(pkg.get("store_ids", []))
    return packages

@api_router.get("/screen-packages/{package_id}")
async def get_screen_package(package_id: str, user: dict = Depends(get_current_user)):
    """Get a single screen package with store details"""
    package = await db.screen_packages.find_one({"id": package_id}, {"_id": 0})
    if not package:
        raise HTTPException(status_code=404, detail="Package not found")
    
    # Get store details
    store_ids = package.get("store_ids", [])
    stores = await db.stores.find({"id": {"$in": store_ids}}, {"_id": 0}).to_list(10000)
    package["stores"] = stores
    package["store_count"] = len(stores)
    return package

@api_router.post("/screen-packages")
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
        "created_by": user.get("sub")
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

@api_router.put("/screen-packages/{package_id}")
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

@api_router.delete("/screen-packages/{package_id}")
async def delete_screen_package(package_id: str, user: dict = Depends(get_current_user)):
    """Delete a screen package"""
    result = await db.screen_packages.delete_one({"id": package_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Package not found")
    return {"status": "deleted", "id": package_id}

# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============== RESERVATION EXPIRY CHECK ==============
async def check_and_expire_reservations():
    """
    Check for reservations older than 7 days and reset them to 'draft' status.
    This frees up inventory that was reserved but not confirmed as booked.
    """
    try:
        one_week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
        
        # Find reserved campaigns with status_updated_at older than 7 days
        # or without status_updated_at, use created_at
        expired_campaigns = await db.campaigns.find({
            "status": "reserved",
            "$or": [
                {"status_updated_at": {"$lt": one_week_ago}},
                {"status_updated_at": None, "created_at": {"$lt": one_week_ago}}
            ]
        }, {"_id": 0, "id": 1, "name": 1}).to_list(1000)
        
        if expired_campaigns:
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
            logger.info(f"Expired {result.modified_count} reservations back to draft: {[c['name'] for c in expired_campaigns]}")
        
        return len(expired_campaigns)
    except Exception as e:
        logger.error(f"Error checking reservation expiry: {e}")
        return 0

@app.on_event("startup")
async def startup_event():
    """Run on startup - check for expired reservations"""
    expired_count = await check_and_expire_reservations()
    if expired_count > 0:
        logger.info(f"Startup: Expired {expired_count} old reservations")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

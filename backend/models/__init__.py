from pydantic import BaseModel, EmailStr
from typing import List, Optional, Dict

# ============== USER MODELS ==============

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

# ============== COUNTRY MODELS ==============

class CountryCreate(BaseModel):
    name: str
    currency: str = "EUR"
    code: str

class CountryResponse(BaseModel):
    id: str
    name: str
    currency: str
    code: str

# ============== STORE MODELS ==============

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
    brand: Optional[str] = "MediaMarkt"
    state: Optional[str] = ""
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
    state: str
    weekly_impressions: int
    contact_class: int
    screen_count: int

# ============== CUSTOMER MODELS ==============

class CustomerCreate(BaseModel):
    name: str
    email: Optional[str] = ""
    company: Optional[str] = ""

class CustomerResponse(BaseModel):
    id: str
    name: str
    email: str
    company: str

# ============== CAMPAIGN MODELS ==============

class CampaignCreate(BaseModel):
    customer_id: str
    name: str
    start_date: str
    end_date: str
    country_id: Optional[str] = None
    programmatic_guaranteed: bool = False
    display_currency: str = "EUR"

class CampaignResponse(BaseModel):
    id: str
    customer_id: str
    name: str
    start_date: str
    end_date: str
    country_id: Optional[str] = None
    programmatic_guaranteed: bool
    status: str
    display_currency: str
    created_at: str

# ============== LINE ITEM MODELS ==============

class LineItemCreate(BaseModel):
    campaign_id: str
    name: str
    sku: Optional[str] = ""
    type: str = "standard"
    start_date: str
    end_date: str
    spot_length: int = 10
    selected_days: List[int] = [1, 2, 3, 4, 5, 6, 7]
    selected_hours: List[int] = list(range(8, 22))
    selected_stores: List[str] = []
    filter_countries: List[str] = []
    filter_cities: List[str] = []
    filter_states: List[str] = []
    filter_zips: List[str] = []
    filter_brands: List[str] = []
    filter_contact_classes: List[int] = []
    discount_percent: float = 0.0
    ae_percent: float = 0.0
    calculation_mode: str = "auto"
    manual_frequency: Optional[int] = None
    target_budget: Optional[float] = None
    selected_surcharges: List[str] = []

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
    filter_contact_classes: List[int]
    playouts: int
    impressions: int
    cpm: float
    gross_price: float
    discount_percent: float
    net_price: float
    ae_percent: float
    net_net_price: float
    share_of_voice: float
    status: str
    calculation_mode: str = "auto"
    manual_frequency: Optional[int] = None
    target_budget: Optional[float] = None
    selected_surcharges: List[str] = []
    applied_surcharges: List[dict] = []

# ============== CPM & PRICING MODELS ==============

class CPMSettingsCreate(BaseModel):
    country_id: str
    network_id: Optional[str] = None
    base_cpm_q1q3: float = 10.0
    base_cpm_q4: float = 11.0
    time_surcharge: float = 1.0
    store_surcharge: float = 1.0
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

# ============== CURRENCY MODELS ==============

class CurrencySettingsCreate(BaseModel):
    currency_code: str
    currency_name: str
    symbol: str
    exchange_rate_to_eur: float
    base_cpm_10s: float

class CurrencySettingsResponse(BaseModel):
    id: str
    currency_code: str
    currency_name: str
    symbol: str
    exchange_rate_to_eur: float
    base_cpm_10s: float

# ============== SURCHARGE MODELS ==============

class SurchargeCreate(BaseModel):
    country_id: Optional[str] = None
    name: str
    description: str = ""
    type: str
    value: float
    condition_type: str = "optional"
    active: bool = True
    auto: bool = False

class SurchargeResponse(BaseModel):
    id: str
    country_id: Optional[str] = None
    name: str
    description: str = ""
    type: str
    value: float
    condition_type: str
    active: bool
    auto: bool = False

# ============== SEASON & LOOP MODELS ==============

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

# ============== SYSTEM SETTINGS MODELS ==============

class SystemSettingsUpdate(BaseModel):
    impression_reduction_percent: Optional[float] = None

class SystemSettingsResponse(BaseModel):
    impression_reduction_percent: float = 3.0

# ============== REQUEST MODELS ==============

class PricingPreviewRequest(BaseModel):
    country_id: Optional[str] = None
    start_date: str
    end_date: str
    spot_length: int = 10
    selected_stores: List[str] = []
    selected_days: List[int] = [1, 2, 3, 4, 5, 6, 7]
    selected_hours: List[int] = list(range(8, 22))
    selected_surcharges: List[str] = []
    filter_countries: List[str] = []
    calculation_mode: str = "automatic"
    target_budget: Optional[float] = None
    manual_frequency: Optional[int] = None

class StoreFilterRequest(BaseModel):
    country_id: Optional[str] = None
    cities: Optional[List[str]] = None
    states: Optional[List[str]] = None
    zips: Optional[List[str]] = None
    brands: Optional[List[str]] = None
    contact_classes: Optional[List[int]] = None

# ============== PASSWORD RESET MODELS ==============

class PasswordResetRequest(BaseModel):
    email: str

class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str

# ============== ADMIN MODELS ==============

class AdminLogin(BaseModel):
    password: str

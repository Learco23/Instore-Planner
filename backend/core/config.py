import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent.parent
load_dotenv(ROOT_DIR / '.env')

class Settings:
    MONGO_URL: str = os.environ.get('MONGO_URL', '')
    DB_NAME: str = os.environ.get('DB_NAME', 'dooh_planner')
    JWT_SECRET: str = os.environ.get('JWT_SECRET', 'mms-store-activator-secret-key-2024-secure')
    ADMIN_PASSWORD: str = os.environ.get('ADMIN_PASSWORD', 'MMS-Admin-2024!')
    CORS_ORIGINS: str = os.environ.get('CORS_ORIGINS', '*')

settings = Settings()

# Contact Classes Configuration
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

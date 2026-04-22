"""
Holiday routes for DOOH Planning Tool
"""
from fastapi import APIRouter, Depends, Query
from typing import Optional
from datetime import date

from core.auth import get_current_user
from services.holidays import (
    get_holidays_summary,
    get_available_regions,
    get_holidays_in_date_range,
    COUNTRY_CODE_MAP,
    REGIONAL_SUBDIVISIONS
)

router = APIRouter(prefix="/holidays", tags=["Holidays"])


@router.get("/countries")
async def get_supported_countries(user: dict = Depends(get_current_user)):
    """Get list of countries with holiday support"""
    countries = []
    for code, lib_code in COUNTRY_CODE_MAP.items():
        has_regions = lib_code in REGIONAL_SUBDIVISIONS
        countries.append({
            "code": code,
            "has_regions": has_regions,
            "region_count": len(REGIONAL_SUBDIVISIONS.get(lib_code, {}))
        })
    return countries


@router.get("/regions/{country_code}")
async def get_country_regions(country_code: str, user: dict = Depends(get_current_user)):
    """Get available regions for a country"""
    regions = get_available_regions(country_code)
    return {
        "country_code": country_code,
        "regions": regions
    }


@router.get("/{country_code}")
async def get_country_holidays(
    country_code: str,
    year: int = Query(default=None, description="Year to get holidays for"),
    region: Optional[str] = Query(default=None, description="Regional subdivision code"),
    user: dict = Depends(get_current_user)
):
    """Get holidays for a country (and optionally region) for a given year"""
    if year is None:
        year = date.today().year
    
    holidays = get_holidays_summary(country_code, year, region)
    
    return {
        "country_code": country_code,
        "region": region,
        "year": year,
        "holiday_count": len(holidays),
        "holidays": holidays
    }


@router.get("/{country_code}/range")
async def get_holidays_in_range(
    country_code: str,
    start_date: str = Query(..., description="Start date (YYYY-MM-DD)"),
    end_date: str = Query(..., description="End date (YYYY-MM-DD)"),
    region: Optional[str] = Query(default=None, description="Regional subdivision code"),
    user: dict = Depends(get_current_user)
):
    """Get holidays in a specific date range"""
    start = date.fromisoformat(start_date)
    end = date.fromisoformat(end_date)
    
    holidays_dict = get_holidays_in_date_range(country_code, start, end, region)
    
    holidays = [
        {"date": d.isoformat(), "name": name}
        for d, name in sorted(holidays_dict.items())
    ]
    
    return {
        "country_code": country_code,
        "region": region,
        "start_date": start_date,
        "end_date": end_date,
        "holiday_count": len(holidays),
        "holidays": holidays
    }

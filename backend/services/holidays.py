"""
Holiday service for DOOH Planning Tool
Handles national and regional holidays per country
"""
import holidays
from datetime import datetime, date, timedelta
from typing import List, Optional, Dict, Set
import logging

from core.database import db

logger = logging.getLogger(__name__)

# Country code mapping (our codes to holidays library codes)
COUNTRY_CODE_MAP = {
    "DE": "DE",
    "AT": "AT", 
    "CH": "CH",
    "ES": "ES",
    "TR": "TR",
    "NL": "NL",
    "PL": "PL",
    "HU": "HU",
    "GB": "GB",
    "IT": "IT",
    "BE": "BE",
    "PT": "PT",
}

# Regional subdivision codes for countries with regional holidays
REGIONAL_SUBDIVISIONS = {
    "DE": {
        "BW": "Baden-Württemberg",
        "BY": "Bayern",
        "BE": "Berlin",
        "BB": "Brandenburg",
        "HB": "Bremen",
        "HH": "Hamburg",
        "HE": "Hessen",
        "MV": "Mecklenburg-Vorpommern",
        "NI": "Niedersachsen",
        "NW": "Nordrhein-Westfalen",
        "RP": "Rheinland-Pfalz",
        "SL": "Saarland",
        "SN": "Sachsen",
        "ST": "Sachsen-Anhalt",
        "SH": "Schleswig-Holstein",
        "TH": "Thüringen",
    },
    "AT": {
        "1": "Burgenland",
        "2": "Kärnten",
        "3": "Niederösterreich",
        "4": "Oberösterreich",
        "5": "Salzburg",
        "6": "Steiermark",
        "7": "Tirol",
        "8": "Vorarlberg",
        "9": "Wien",
    },
    "CH": {
        "AG": "Aargau",
        "AI": "Appenzell Innerrhoden",
        "AR": "Appenzell Ausserrhoden",
        "BE": "Bern",
        "BL": "Basel-Landschaft",
        "BS": "Basel-Stadt",
        "FR": "Freiburg",
        "GE": "Genf",
        "GL": "Glarus",
        "GR": "Graubünden",
        "JU": "Jura",
        "LU": "Luzern",
        "NE": "Neuenburg",
        "NW": "Nidwalden",
        "OW": "Obwalden",
        "SG": "St. Gallen",
        "SH": "Schaffhausen",
        "SO": "Solothurn",
        "SZ": "Schwyz",
        "TG": "Thurgau",
        "TI": "Tessin",
        "UR": "Uri",
        "VD": "Waadt",
        "VS": "Wallis",
        "ZG": "Zug",
        "ZH": "Zürich",
    },
    "ES": {
        "AN": "Andalucía",
        "AR": "Aragón",
        "AS": "Asturias",
        "CB": "Cantabria",
        "CE": "Ceuta",
        "CL": "Castilla y León",
        "CM": "Castilla-La Mancha",
        "CN": "Canarias",
        "CT": "Cataluña",
        "EX": "Extremadura",
        "GA": "Galicia",
        "IB": "Islas Baleares",
        "MC": "Murcia",
        "MD": "Madrid",
        "ML": "Melilla",
        "NC": "Navarra",
        "PV": "País Vasco",
        "RI": "La Rioja",
        "VC": "Comunidad Valenciana",
    },
}


def get_holidays_for_country(
    country_code: str,
    year: int,
    region_code: Optional[str] = None
) -> Dict[date, str]:
    """
    Get all holidays for a country (and optionally region) for a given year.
    Returns dict mapping date -> holiday name
    """
    lib_country_code = COUNTRY_CODE_MAP.get(country_code, country_code)
    
    try:
        if region_code and lib_country_code in REGIONAL_SUBDIVISIONS:
            # Get holidays including regional ones
            country_holidays = holidays.country_holidays(
                lib_country_code, 
                subdiv=region_code, 
                years=year
            )
        else:
            # National holidays only
            country_holidays = holidays.country_holidays(lib_country_code, years=year)
        
        return dict(country_holidays)
    except Exception as e:
        logger.warning(f"Could not get holidays for {country_code}/{region_code}: {e}")
        return {}


def get_holidays_in_date_range(
    country_code: str,
    start_date: date,
    end_date: date,
    region_code: Optional[str] = None
) -> Dict[date, str]:
    """
    Get all holidays in a date range for a country/region.
    Handles year boundaries.
    """
    all_holidays = {}
    
    # Get holidays for all years in range
    years = set()
    current = start_date
    while current <= end_date:
        years.add(current.year)
        current += timedelta(days=365)
    years.add(end_date.year)
    
    for year in years:
        year_holidays = get_holidays_for_country(country_code, year, region_code)
        for holiday_date, name in year_holidays.items():
            if start_date <= holiday_date <= end_date:
                all_holidays[holiday_date] = name
    
    return all_holidays


def is_holiday(
    check_date: date,
    country_code: str,
    region_code: Optional[str] = None
) -> tuple[bool, Optional[str]]:
    """
    Check if a specific date is a holiday.
    Returns (is_holiday, holiday_name)
    """
    holidays_dict = get_holidays_for_country(country_code, check_date.year, region_code)
    
    if check_date in holidays_dict:
        return True, holidays_dict[check_date]
    
    return False, None


def count_non_holiday_days(
    start_date: date,
    end_date: date,
    selected_days: List[int],
    country_code: str,
    region_code: Optional[str] = None
) -> tuple[int, int, List[Dict]]:
    """
    Count working days (selected weekdays minus holidays) in a date range.
    
    Returns:
        - total_days: Total days matching selected weekdays
        - working_days: Days after removing holidays
        - holiday_list: List of holidays found
    """
    holidays_dict = get_holidays_in_date_range(country_code, start_date, end_date, region_code)
    
    total_days = 0
    working_days = 0
    holiday_list = []
    
    current = start_date
    while current <= end_date:
        weekday = current.isoweekday()  # 1=Monday, 7=Sunday
        
        if weekday in selected_days:
            total_days += 1
            
            if current in holidays_dict:
                holiday_list.append({
                    "date": current.isoformat(),
                    "name": holidays_dict[current],
                    "weekday": weekday
                })
            else:
                working_days += 1
        
        current += timedelta(days=1)
    
    return total_days, working_days, holiday_list


async def get_store_region_code(store: dict) -> Optional[str]:
    """
    Get the regional code for a store based on its state/location.
    Maps store state to regional subdivision code.
    """
    state = store.get("state", "")
    country_id = store.get("country_id", "")
    
    # Get country code
    country = await db.countries.find_one({"id": country_id}, {"_id": 0, "code": 1})
    if not country:
        return None
    
    country_code = country.get("code", "")
    
    # Try to map state to regional code
    if country_code == "DE":
        # German states mapping
        state_to_code = {
            "baden-württemberg": "BW", "bw": "BW",
            "bayern": "BY", "bavaria": "BY", "by": "BY",
            "berlin": "BE",
            "brandenburg": "BB",
            "bremen": "HB",
            "hamburg": "HH",
            "hessen": "HE", "hesse": "HE",
            "mecklenburg-vorpommern": "MV",
            "niedersachsen": "NI", "lower saxony": "NI",
            "nordrhein-westfalen": "NW", "nrw": "NW", "north rhine-westphalia": "NW",
            "rheinland-pfalz": "RP", "rhineland-palatinate": "RP",
            "saarland": "SL",
            "sachsen": "SN", "saxony": "SN",
            "sachsen-anhalt": "ST", "saxony-anhalt": "ST",
            "schleswig-holstein": "SH",
            "thüringen": "TH", "thuringia": "TH",
        }
        return state_to_code.get(state.lower().strip(), None)
    
    elif country_code == "AT":
        state_to_code = {
            "burgenland": "1",
            "kärnten": "2", "carinthia": "2",
            "niederösterreich": "3", "lower austria": "3",
            "oberösterreich": "4", "upper austria": "4",
            "salzburg": "5",
            "steiermark": "6", "styria": "6",
            "tirol": "7", "tyrol": "7",
            "vorarlberg": "8",
            "wien": "9", "vienna": "9",
        }
        return state_to_code.get(state.lower().strip(), None)
    
    elif country_code == "CH":
        state_to_code = {
            "aargau": "AG", "ag": "AG",
            "bern": "BE", "berne": "BE",
            "basel-stadt": "BS", "basel": "BS",
            "basel-landschaft": "BL",
            "freiburg": "FR", "fribourg": "FR",
            "genf": "GE", "geneva": "GE", "genève": "GE",
            "graubünden": "GR", "grisons": "GR",
            "luzern": "LU", "lucerne": "LU",
            "st. gallen": "SG", "st.gallen": "SG",
            "tessin": "TI", "ticino": "TI",
            "waadt": "VD", "vaud": "VD",
            "wallis": "VS", "valais": "VS",
            "zürich": "ZH", "zurich": "ZH",
            "zug": "ZG",
        }
        return state_to_code.get(state.lower().strip(), None)
    
    return None


def get_available_regions(country_code: str) -> List[Dict]:
    """Get list of available regions for a country"""
    lib_country_code = COUNTRY_CODE_MAP.get(country_code, country_code)
    regions = REGIONAL_SUBDIVISIONS.get(lib_country_code, {})
    
    return [
        {"code": code, "name": name}
        for code, name in sorted(regions.items(), key=lambda x: x[1])
    ]


def get_holidays_summary(
    country_code: str,
    year: int,
    region_code: Optional[str] = None
) -> List[Dict]:
    """Get a summary list of holidays for display"""
    holidays_dict = get_holidays_for_country(country_code, year, region_code)
    
    result = []
    for holiday_date, name in sorted(holidays_dict.items()):
        result.append({
            "date": holiday_date.isoformat(),
            "name": name,
            "weekday": holiday_date.strftime("%A"),
            "weekday_num": holiday_date.isoweekday()
        })
    
    return result

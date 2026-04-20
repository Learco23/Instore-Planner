"""
Import routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
import pandas as pd
from io import BytesIO
import json
import uuid
import logging

from core.database import db
from core.auth import get_current_user
from core.config import get_contact_class

router = APIRouter(prefix="/import", tags=["Import"])
logger = logging.getLogger(__name__)


@router.post("/stores")
async def import_stores(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    """Import stores from JSON/CSV/Excel file with full AMC and inventory data."""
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
            
            country_code = location.get('country_code', player.get('country_code', ''))
            if not country_code:
                continue
            
            country_map = {
                "CHE": "CH", "AUT": "AT", "DEU": "DE", "ESP": "ES", "TUR": "TR", 
                "NLD": "NL", "POL": "PL", "HUN": "HU", "GBR": "GB"
            }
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
            
            store_name = location.get('name', player.get('name', ''))
            brand = "Saturn" if "Saturn" in store_name else "MediaMarkt"
            
            raw_subnet = (
                player.get('subnet') or player.get('Subnet') or
                player.get('sub_net') or player.get('Sub_Net') or
                player.get('SubNet') or player.get('network') or 
                location.get('subnet') or ''
            )
            
            raw_subnet = str(raw_subnet).strip()
            if not raw_subnet or raw_subnet.lower() in ['', 'null', 'none']:
                network = 'TV Department'
            elif 'InstoreTV Department' in raw_subnet:
                network = 'TV Department'
            else:
                network = raw_subnet
            
            contacts = player.get('contacts', {})
            weekly_impressions = contacts.get('weekly', 0)
            contact_class = get_contact_class(weekly_impressions)
            
            state = location.get('state_code', '')
            amc_data = player.get('amc', {})
            base_cpm_data = player.get('base_cpm', {})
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


@router.post("/stores-csv-selection")
async def import_stores_from_csv(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    """Import store selection from CSV for line items"""
    content = await file.read()
    
    try:
        if file.filename.endswith('.csv'):
            try:
                df = pd.read_csv(BytesIO(content))
                first_col = df.columns[0] if len(df.columns) > 0 else ""
                if str(first_col).startswith(('MMS', 'SP-', 'mms')) or str(first_col).replace('-','').replace('_','').isalnum():
                    df = pd.read_csv(BytesIO(content), header=None, names=['store_id'])
            except:
                df = pd.read_csv(BytesIO(content), header=None, names=['store_id'])
        elif file.filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(BytesIO(content))
        else:
            raise HTTPException(status_code=400, detail="Use CSV or Excel format")
        
        store_ids = []
        
        if len(df.columns) == 1 or not any(col in df.columns for col in ['store_id', 'external_id', 'mms_id', 'zip', 'city']):
            raw_ids = df.iloc[:, 0].dropna().astype(str).tolist()
        elif 'store_id' in df.columns or 'external_id' in df.columns or 'mms_id' in df.columns:
            col = 'mms_id' if 'mms_id' in df.columns else ('store_id' if 'store_id' in df.columns else 'external_id')
            raw_ids = df[col].dropna().astype(str).tolist()
        else:
            raw_ids = []
        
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

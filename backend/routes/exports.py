"""
Export routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from typing import Optional
import pandas as pd
from io import BytesIO
from datetime import datetime, timezone

from core.database import db
from core.auth import get_current_user

router = APIRouter(tags=["Export"])


@router.get("/inventory/export")
async def export_inventory(
    country_id: Optional[str] = None,
    format: str = "json",
    user: dict = Depends(get_current_user)
):
    """Export inventory data as JSON for external systems"""
    query = {"country_id": country_id} if country_id else {}
    stores = await db.stores.find(query, {"_id": 0}).to_list(10000)
    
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
            "contacts": {"weekly": store.get("weekly_impressions", 0)},
            "contact_class": store.get("contact_class", 4),
            "screen_count": store.get("screen_count", 1),
            "amc": store.get("amc_data", {}),
            "business_hours": store.get("business_hours", {}),
            "active": store.get("active", True)
        })
    
    return {"players": inventory, "total": len(inventory)}


@router.get("/export/campaign/{campaign_id}")
async def export_campaign(campaign_id: str, user: dict = Depends(get_current_user)):
    """Export campaign as Excel offer using MMS Offer Template format."""
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    customer = await db.customers.find_one({"id": campaign["customer_id"]}, {"_id": 0})
    country = await db.countries.find_one({"id": campaign.get("country_id")}, {"_id": 0}) if campaign.get("country_id") else None
    line_items = await db.line_items.find({"campaign_id": campaign_id}, {"_id": 0}).to_list(1000)
    
    all_store_ids = set()
    for li in line_items:
        all_store_ids.update(li.get("selected_stores", []))
    all_stores = await db.stores.find({"id": {"$in": list(all_store_ids)}}, {"_id": 0}).to_list(10000)
    
    output = BytesIO()
    is_programmatic = campaign.get("programmatic_guaranteed", False)
    
    with pd.ExcelWriter(output, engine='xlsxwriter') as writer:
        workbook = writer.book
        
        # Formats
        title_format = workbook.add_format({'bold': True, 'font_size': 14, 'font_color': '#DF0000'})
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
        total_format = workbook.add_format({'bold': True, 'border': 2, 'bg_color': '#F9FAFB', 'num_format': '€#,##0.00'})
        
        # Main Offer Sheet
        sheet_name = 'Offer Programmatic Guaranteed' if is_programmatic else 'Offer IO'
        ws = workbook.add_worksheet(sheet_name)
        
        ws.set_column('A:A', 15)
        ws.set_column('B:B', 15)
        ws.set_column('C:C', 20)
        ws.set_column('D:N', 14)
        
        ws.write('A1', sheet_name, title_format)
        ws.write('A4', 'Marketingplan', title_format)
        ws.write('A5', 'Client', label_format)
        ws.write('B5', customer["name"] if customer else "N/A", cell_format)
        ws.write('A6', 'Agency', label_format)
        ws.write('B6', customer.get("company", "Direct") if customer else "Direct", cell_format)
        ws.write('A7', 'Date', label_format)
        ws.write('B7', datetime.now(timezone.utc).strftime('%Y-%m-%d'), cell_format)
        ws.write('A8', 'Country', label_format)
        ws.write('B8', country["code"] if country else "DE", cell_format)
        
        total_impressions = sum(li.get("impressions", 0) for li in line_items)
        total_gross = sum(li.get("gross_price", 0) for li in line_items)
        avg_cpm = total_gross / (total_impressions / 1000) if total_impressions > 0 else 0
        
        ws.write('A9', 'Total Mediamarkt Saturn', label_format)
        ws.write('B9', total_gross, currency_format)
        ws.write('A10', 'Total overall', label_format)
        ws.write('B10', total_gross, currency_format)
        
        row = 12
        has_sov_items = any(li.get("calculation_mode") == "auto" and li.get("target_sov", 100) < 100 for li in line_items)
        has_frequency_items = any(li.get("calculation_mode") == "manual_frequency" for li in line_items)
        
        headers = ['region', 'Medium', 'company', 'Targeting']
        if is_programmatic:
            headers.append('SSP')
        headers.extend(['campaign start', 'campaign end', 'Selected Stores', 'Spot in Sec'])
        
        if has_sov_items:
            headers.extend(['Share of Voice', 'playouts campaign'])
        elif has_frequency_items:
            headers.extend(['Playouts per hour', 'playouts campaign'])
        
        headers.extend(['Impressions', 'CPM', 'Gross Media', 'Cash discount in %', 'N/-/-', 'AE %', 'N/N/-', 'Kommentare'])
        
        for col, header in enumerate(headers):
            ws.write(row, col, header, header_format)
        
        row += 1
        for li in line_items:
            col = 0
            stores_count = len(li.get("selected_stores", []))
            targeting = "Time" if (len(li.get("selected_days", [])) < 6 or len(li.get("selected_hours", [])) < 11) else "ROS"
            
            gross_price = li.get("gross_price", 0)
            discount_percent = li.get("discount_percent", 0)
            ae_percent = li.get("ae_percent", 0)
            net_price = gross_price * (1 - discount_percent / 100)
            net_net_price = net_price * (1 - ae_percent / 100)
            
            ws.write(row, col, "National", cell_format); col += 1
            ws.write(row, col, "Instore TV", cell_format); col += 1
            ws.write(row, col, "Mediamarkt Saturn", cell_format); col += 1
            ws.write(row, col, targeting, cell_format); col += 1
            
            if is_programmatic:
                ws.write(row, col, "SSP1", cell_format); col += 1
            
            ws.write(row, col, li["start_date"], date_format); col += 1
            ws.write(row, col, li["end_date"], date_format); col += 1
            ws.write(row, col, stores_count, number_format); col += 1
            ws.write(row, col, li.get("spot_length", 10), number_format); col += 1
            
            if has_sov_items:
                sov = li.get("share_of_voice", li.get("target_sov", 100))
                ws.write(row, col, sov / 100 if sov > 1 else sov, percent_format); col += 1
                ws.write(row, col, li.get("playouts", 0), number_format); col += 1
            elif has_frequency_items:
                frequency = li.get("manual_frequency", 48)
                ws.write(row, col, frequency, number_format); col += 1
                ws.write(row, col, li.get("playouts", 0), number_format); col += 1
            
            ws.write(row, col, li.get("impressions", 0), number_format); col += 1
            ws.write(row, col, li.get("cpm", 0), currency_format); col += 1
            ws.write(row, col, gross_price, currency_format); col += 1
            ws.write(row, col, discount_percent / 100, percent_format); col += 1
            ws.write(row, col, net_price, currency_format); col += 1
            ws.write(row, col, ae_percent / 100, percent_format); col += 1
            ws.write(row, col, net_net_price, currency_format); col += 1
            ws.write(row, col, li.get("name", ""), cell_format)
            
            row += 1
        
        # Line Items Detail Sheet
        ws2 = workbook.add_worksheet('Line Items Detail')
        ws2.set_column('A:P', 15)
        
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
        
        # Stores Sheet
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

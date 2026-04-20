"""
Salesforce routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends

from core.database import db
from core.auth import get_current_user

router = APIRouter(prefix="/salesforce", tags=["Salesforce"])


@router.post("/sync")
async def sync_to_salesforce(campaign_id: str, user: dict = Depends(get_current_user)):
    """Prepare data for Salesforce sync (impressions, CPM, budget)"""
    campaign = await db.campaigns.find_one({"id": campaign_id}, {"_id": 0})
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    
    customer = await db.customers.find_one({"id": campaign["customer_id"]}, {"_id": 0})
    line_items = await db.line_items.find({"campaign_id": campaign_id}, {"_id": 0}).to_list(1000)
    
    total_impressions = sum(li.get("impressions", 0) for li in line_items)
    total_budget = sum(li.get("gross_price", 0) for li in line_items)
    avg_cpm = (total_budget / (total_impressions / 1000)) if total_impressions > 0 else 0
    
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
    return {
        "status": "prepared",
        "message": "Salesforce sync data prepared. Configure SF credentials to enable auto-sync.",
        "payload": sf_payload
    }

"""
Pricing routes for DOOH Planning Tool
"""
from fastapi import APIRouter, Depends

from core.auth import get_current_user
from models.base import PricingPreviewRequest
from services.pricing import calculate_line_item_pricing

router = APIRouter(prefix="/pricing", tags=["Pricing"])


@router.post("/preview")
async def preview_pricing(request: PricingPreviewRequest, user: dict = Depends(get_current_user)):
    """Preview pricing calculation without creating a line item"""
    target_sov = request.target_sov if request.target_sov else 100.0
    pricing = await calculate_line_item_pricing(
        request.country_id, 
        request.start_date, 
        request.end_date, 
        request.spot_length,
        request.selected_stores, 
        request.selected_days, 
        request.selected_hours,
        request.selected_surcharges, 
        request.filter_countries, 
        None, 
        target_sov
    )
    return pricing

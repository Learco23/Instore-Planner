"""
Customers routes for DOOH Planning Tool
"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List
import uuid

from core.database import db
from core.auth import get_current_user
from models.base import CustomerCreate, CustomerResponse

router = APIRouter(prefix="/customers", tags=["Customers"])


@router.post("", response_model=CustomerResponse)
async def create_customer(customer: CustomerCreate, user: dict = Depends(get_current_user)):
    customer_id = str(uuid.uuid4())
    doc = {"id": customer_id, **customer.model_dump()}
    await db.customers.insert_one(doc)
    return CustomerResponse(**doc)


@router.get("", response_model=List[CustomerResponse])
async def get_customers(user: dict = Depends(get_current_user)):
    customers = await db.customers.find({}, {"_id": 0}).to_list(1000)
    return [CustomerResponse(**c) for c in customers]


@router.delete("/{customer_id}")
async def delete_customer(customer_id: str, user: dict = Depends(get_current_user)):
    result = await db.customers.delete_one({"id": customer_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Customer not found")
    return {"status": "deleted"}

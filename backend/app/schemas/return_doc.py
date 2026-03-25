from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class ReturnItemIn(BaseModel):
    product_id: int
    qty: Decimal


class ReturnItemOut(BaseModel):
    id: int
    product_id: int
    product_name: str | None = None
    unit: str | None = None
    qty: Decimal

    class Config:
        from_attributes = True


class ReturnCreate(BaseModel):
    items: list[ReturnItemIn]


class ReturnOut(BaseModel):
    id: int
    from_warehouse_id: int
    to_warehouse_id: int
    driver_user_id: int
    driver_name: str | None = None
    status: str
    created_at: datetime
    items: list[ReturnItemOut] = []

    class Config:
        from_attributes = True

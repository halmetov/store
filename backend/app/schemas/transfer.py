from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class TransferItemIn(BaseModel):
    product_id: int
    qty: Decimal


class TransferItemOut(BaseModel):
    id: int
    product_id: int
    product_name: str | None = None
    unit: str | None = None
    qty: Decimal

    class Config:
        from_attributes = True


class TransferCreate(BaseModel):
    driver_user_id: int
    items: list[TransferItemIn]


class TransferOut(BaseModel):
    id: int
    from_warehouse_id: int
    to_warehouse_id: int
    driver_user_id: int
    driver_name: str | None = None
    status: str
    created_by: int
    created_at: datetime
    items: list[TransferItemOut] = []

    class Config:
        from_attributes = True

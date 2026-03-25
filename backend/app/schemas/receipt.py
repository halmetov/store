from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class ReceiptItemIn(BaseModel):
    product_id: int
    qty: Decimal
    price: Decimal = Decimal("0")


class ReceiptItemOut(BaseModel):
    id: int
    product_id: int
    product_name: str | None = None
    qty: Decimal
    price: Decimal
    total: Decimal

    class Config:
        from_attributes = True


class ReceiptCreate(BaseModel):
    supplier_id: int | None = None
    supplier_name: str | None = None
    purchase_order_id: int | None = None
    warehouse_id: int | None = None
    items: list[ReceiptItemIn]


class ReceiptOut(BaseModel):
    id: int
    supplier_id: int | None = None
    supplier_name: str | None = None
    purchase_order_id: int | None = None
    warehouse_id: int
    status: str
    total: Decimal
    created_by: int
    created_at: datetime
    items: list[ReceiptItemOut] = []

    class Config:
        from_attributes = True

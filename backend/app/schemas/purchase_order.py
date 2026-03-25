from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class PurchaseOrderItemIn(BaseModel):
    product_id: int
    qty: Decimal
    price: Decimal = Decimal("0")


class PurchaseOrderItemOut(BaseModel):
    id: int
    product_id: int
    product_name: str | None = None
    qty: Decimal
    price: Decimal
    total: Decimal

    class Config:
        from_attributes = True


class PurchaseOrderCreate(BaseModel):
    supplier_id: int
    items: list[PurchaseOrderItemIn]
    note: str | None = None


class PurchaseOrderOut(BaseModel):
    id: int
    supplier_id: int
    supplier_name: str | None = None
    status: str
    total: Decimal
    paid_total: Decimal
    debt_total: Decimal
    payment_status: str
    note: str | None = None
    created_by: int
    created_at: datetime
    items: list[PurchaseOrderItemOut] = []

    class Config:
        from_attributes = True

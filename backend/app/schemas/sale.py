from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class SaleItemIn(BaseModel):
    product_id: int
    qty: Decimal
    price: Decimal


class SaleItemOut(BaseModel):
    id: int
    product_id: int
    product_name: str | None = None
    unit: str | None = None
    qty: Decimal
    price: Decimal
    total: Decimal

    class Config:
        from_attributes = True


class SaleCreate(BaseModel):
    customer_id: int | None = None
    counterparty_id: int | None = None
    payment_type: str  # cash / kaspi / debt / mixed
    items: list[SaleItemIn]
    paid_cash: Decimal = Decimal("0")
    paid_kaspi: Decimal = Decimal("0")


class SaleOut(BaseModel):
    id: int
    driver_user_id: int
    driver_name: str | None = None
    warehouse_id: int
    customer_id: int | None = None
    customer_name: str | None = None
    counterparty_id: int | None = None
    counterparty_name: str | None = None
    status: str
    payment_type: str
    total: Decimal
    paid_cash: Decimal
    paid_kaspi: Decimal
    debt_amount: Decimal
    created_at: datetime
    items: list[SaleItemOut] = []

    class Config:
        from_attributes = True

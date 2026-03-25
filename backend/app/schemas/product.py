from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class ProductCreate(BaseModel):
    name: str
    category_id: int
    unit: str  # kg / pcs
    barcode: str | None = None
    sale_price: Decimal = Decimal("0")
    purchase_price_default: Decimal | None = None
    min_stock: Decimal | None = None
    image_url: str | None = None


class ProductUpdate(BaseModel):
    name: str | None = None
    category_id: int | None = None
    unit: str | None = None
    barcode: str | None = None
    sale_price: Decimal | None = None
    purchase_price_default: Decimal | None = None
    min_stock: Decimal | None = None
    image_url: str | None = None
    is_active: bool | None = None


class ProductOut(BaseModel):
    id: int
    name: str
    category_id: int
    unit: str
    barcode: str | None = None
    sale_price: Decimal
    purchase_price_default: Decimal | None = None
    min_stock: Decimal | None = None
    image_url: str | None = None
    is_active: bool
    created_at: datetime
    category_name: str | None = None

    class Config:
        from_attributes = True

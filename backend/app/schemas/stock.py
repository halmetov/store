from decimal import Decimal

from pydantic import BaseModel


class StockOut(BaseModel):
    warehouse_id: int
    product_id: int
    product_name: str | None = None
    category_name: str | None = None
    unit: str | None = None
    sale_price: Decimal | None = None
    qty: Decimal

    class Config:
        from_attributes = True

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class PaymentCreate(BaseModel):
    entity_type: str  # purchase_order / customer_debt / sale
    entity_id: int
    method: str  # cash / kaspi
    amount: Decimal


class PaymentOut(BaseModel):
    id: int
    entity_type: str
    entity_id: int
    method: str
    amount: Decimal
    created_by: int
    created_at: datetime

    class Config:
        from_attributes = True

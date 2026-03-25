from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel


class ExpenseCreate(BaseModel):
    category: str
    amount: Decimal
    payment_method: str = "cash"
    note: str | None = None


class ExpenseOut(BaseModel):
    id: int
    driver_user_id: int
    category: str
    amount: Decimal
    payment_method: str = "cash"
    note: str | None = None
    created_at: datetime

    class Config:
        from_attributes = True

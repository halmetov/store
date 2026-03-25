from decimal import Decimal
from pydantic import BaseModel

class CounterpartyBase(BaseModel):
    name: str
    phone: str | None = None
    address: str | None = None
    is_active: bool = True

class CounterpartyCreate(CounterpartyBase):
    pass

class CounterpartyUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    address: str | None = None
    is_active: bool | None = None

class CounterpartyOut(CounterpartyBase):
    id: int
    debt: Decimal

    class Config:
        from_attributes = True

class DebtPayment(BaseModel):
    cash_amount: Decimal = Decimal("0")
    kaspi_amount: Decimal = Decimal("0")

from decimal import Decimal

from pydantic import BaseModel


class SupplierCreate(BaseModel):
    name: str
    phone: str | None = None
    address: str | None = None


class SupplierUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    address: str | None = None
    is_active: bool | None = None


class SupplierOut(BaseModel):
    id: int
    name: str
    phone: str | None = None
    address: str | None = None
    debt: Decimal = Decimal("0")
    is_active: bool

    class Config:
        from_attributes = True

from decimal import Decimal

from pydantic import BaseModel


class CustomerCreate(BaseModel):
    name: str
    phone: str | None = None
    address: str | None = None
    login: str | None = None
    password: str | None = None


class CustomerUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    address: str | None = None
    is_active: bool | None = None


class CustomerOut(BaseModel):
    id: int
    user_id: int | None = None
    login: str | None = None
    name: str
    phone: str | None = None
    address: str | None = None
    debt: Decimal = Decimal("0")
    is_active: bool

    class Config:
        from_attributes = True

from datetime import datetime

from pydantic import BaseModel


class UserCreate(BaseModel):
    full_name: str
    phone: str
    role: str
    password: str


class UserUpdate(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    role: str | None = None
    password: str | None = None
    is_active: bool | None = None


class UserOut(BaseModel):
    id: int
    full_name: str
    phone: str
    role: str
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

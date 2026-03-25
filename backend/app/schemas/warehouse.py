from datetime import datetime

from pydantic import BaseModel


class WarehouseCreate(BaseModel):
    name: str
    type: str  # main / driver
    driver_user_id: int | None = None


class WarehouseOut(BaseModel):
    id: int
    name: str
    type: str
    driver_user_id: int | None = None
    created_at: datetime

    class Config:
        from_attributes = True

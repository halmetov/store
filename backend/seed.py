"""Seed script: creates admin user and main warehouse."""
import asyncio

from app.core.constants import UserRole, WarehouseType
from app.core.security import hash_password
from app.db.session import async_session, engine
from app.models import *  # noqa
from app.db.base import Base
from app.models.user import User
from app.models.warehouse import Warehouse
from sqlalchemy import select


async def seed():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    async with async_session() as db:
        # Create admin
        result = await db.execute(select(User).where(User.phone == "admin"))
        if not result.scalar_one_or_none():
            admin = User(
                full_name="Администратор",
                phone="admin",
                role=UserRole.ADMIN,
                password_hash=hash_password("admin123"),
            )
            db.add(admin)
            print("Created admin user: phone=admin, password=admin123")

        # Create main warehouse
        result = await db.execute(
            select(Warehouse).where(Warehouse.type == WarehouseType.MAIN)
        )
        if not result.scalar_one_or_none():
            wh = Warehouse(name="Главный склад", type=WarehouseType.MAIN)
            db.add(wh)
            print("Created main warehouse")

        await db.commit()
    print("Seed complete!")


if __name__ == "__main__":
    asyncio.run(seed())

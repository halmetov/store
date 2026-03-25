import asyncio
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from sqlalchemy import text
from app.core.config import settings

engine = create_async_engine(settings.DATABASE_URL)
async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def test():
    async with async_session() as session:
        # Get Ilhom user ID
        user_res = await session.execute(text("SELECT id, full_name, role FROM users WHERE full_name LIKE '%Ilhom%'"))
        user = user_res.fetchone()
        print('User:', user)
        if not user: return
        uid = user[0]
        
        # Check sales
        q = text("SELECT sum(paid_cash), sum(paid_kaspi) FROM sales WHERE driver_user_id = :uid AND status = 'confirmed'")
        sales_res = await session.execute(q, {'uid': uid})
        print('Sales:', sales_res.fetchone())
        
        # Check expenses
        q2 = text("SELECT sum(amount) FROM expenses WHERE driver_user_id = :uid")
        exp_res = await session.execute(q2, {'uid': uid})
        print('Expenses:', exp_res.fetchone())

        # Check total payments
        q3 = text("SELECT method, sum(amount) FROM payments WHERE created_by = :uid GROUP BY method")
        pay_res = await session.execute(q3, {'uid': uid})
        print('Payments:', pay_res.fetchall())

asyncio.run(test())

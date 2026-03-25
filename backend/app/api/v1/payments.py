from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_db, require_admin_or_manager
from app.models.payment import Payment
from app.models.sale import Sale
from app.models.user import User
from app.schemas.payment import PaymentCreate, PaymentOut

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("", response_model=list[PaymentOut])
async def list_payments(
    entity_type: str | None = None,
    entity_id: int | None = None,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    q = select(Payment).order_by(Payment.id.desc())
    if entity_type:
        q = q.where(Payment.entity_type == entity_type)
    if entity_id:
        q = q.where(Payment.entity_id == entity_id)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("", response_model=PaymentOut, status_code=201)
async def create_payment(
    data: PaymentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    payment = Payment(
        entity_type=data.entity_type,
        entity_id=data.entity_id,
        method=data.method,
        amount=data.amount,
        created_by=current_user.id,
    )
    db.add(payment)

    # If paying customer_debt, reduce sale debt_amount
    if data.entity_type == "customer_debt":
        result = await db.execute(
            select(Sale).where(
                Sale.customer_id == data.entity_id,
                Sale.debt_amount > 0,
                Sale.status == "confirmed",
            ).order_by(Sale.id)
        )
        sales = list(result.scalars().all())
        remaining = data.amount
        for sale in sales:
            if remaining <= 0:
                break
            reduce = min(sale.debt_amount, remaining)
            sale.debt_amount -= reduce
            if data.method == "cash":
                sale.paid_cash += reduce
            else:
                sale.paid_kaspi += reduce
            remaining -= reduce

    await db.commit()
    await db.refresh(payment)
    return payment

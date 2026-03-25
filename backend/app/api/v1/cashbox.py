from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db, require_admin_or_manager
from app.models.cashbox_closure import CashboxClosure
from app.models.user import User
from app.services import reports as rpt

router = APIRouter(prefix="/cashbox", tags=["cashbox"])


class CloseRequest(BaseModel):
    note: str | None = None


@router.post("/close")
async def close_cashbox(
    data: CloseRequest | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    """Close the cashbox: snapshot current balances."""
    today = date.today()
    report = await rpt.cashbox_report(db, date_from=None, date_to=None)

    closure = CashboxClosure(
        closed_by=current_user.id,
        cash_balance=Decimal(str(report["balance_cash"])),
        kaspi_balance=Decimal(str(report["balance_kaspi"])),
        total_balance=Decimal(str(report["balance"])),
        note=data.note if data else None,
    )
    db.add(closure)
    await db.commit()
    await db.refresh(closure)
    return {
        "ok": True,
        "id": closure.id,
        "cash_balance": str(closure.cash_balance),
        "kaspi_balance": str(closure.kaspi_balance),
        "total_balance": str(closure.total_balance),
        "closed_at": closure.closed_at.isoformat() if closure.closed_at else None,
    }


@router.get("/closures")
async def list_closures(
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    q = (
        select(CashboxClosure, User.full_name.label("user_name"))
        .join(User, User.id == CashboxClosure.closed_by)
        .order_by(CashboxClosure.id.desc())
        .limit(50)
    )
    result = await db.execute(q)
    return [
        {
            "id": c.id,
            "closed_by": c.closed_by,
            "closed_by_name": uname,
            "closed_at": c.closed_at.isoformat() if c.closed_at else None,
            "cash_balance": float(c.cash_balance),
            "kaspi_balance": float(c.kaspi_balance),
            "total_balance": float(c.total_balance),
            "note": c.note,
        }
        for c, uname in result.all()
    ]


@router.get("/driver-submissions")
async def list_driver_submissions(
    date_from: date | None = None,
    date_to: date | None = None,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    from app.models.cash_submission import CashSubmission
    q = (
        select(CashSubmission, User.full_name.label("driver_name"))
        .join(User, User.id == CashSubmission.driver_user_id)
        .order_by(CashSubmission.id.desc())
        .limit(200)
    )
    if date_from:
        q = q.where(func.date(CashSubmission.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(CashSubmission.created_at) <= date_to)
        
    result = await db.execute(q)
    return [
        {
            "id": c.id,
            "driver_name": uname,
            "cash_amount": float(c.cash_amount),
            "kaspi_amount": float(c.kaspi_amount),
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c, uname in result.all()
    ]


@router.get("/debt-payments")
async def list_debt_payments(
    date_from: date | None = None,
    date_to: date | None = None,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    from app.models.payment import Payment
    from app.models.customer import Customer
    from app.models.counterparty import Counterparty
    
    q = (
        select(Payment, User.full_name.label("created_by_name"))
        .join(User, User.id == Payment.created_by)
        .where(
            Payment.entity_type.in_(["customer_debt", "counterparty_debt"]),
            User.role != "driver"
        )
        .order_by(Payment.id.desc())
        .limit(200)
    )
    if date_from:
        q = q.where(func.date(Payment.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(Payment.created_at) <= date_to)
        
    result = await db.execute(q)
    payments = result.all()

    out = []
    for p, uname in payments:
        entity_name = str(p.entity_id)
        if p.entity_type == "customer_debt":
            cq = await db.execute(select(Customer.name).where(Customer.id == p.entity_id))
            entity_name = cq.scalar() or entity_name
        elif p.entity_type == "counterparty_debt":
            cpq = await db.execute(select(Counterparty.name).where(Counterparty.id == p.entity_id))
            entity_name = cpq.scalar() or entity_name

        out.append({
            "id": p.id,
            "entity_type": p.entity_type,
            "entity_id": p.entity_id,
            "entity_name": entity_name,
            "amount": float(p.amount),
            "method": p.method,
            "created_by_name": uname,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        })
    return out

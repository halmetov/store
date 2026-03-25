from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_db
from app.models.expense import Expense
from app.models.user import User
from app.models.sale import Sale
from app.models.cash_submission import CashSubmission
from app.models.payment import Payment
from app.core.constants import DocumentStatus
from app.schemas.expense import ExpenseCreate, ExpenseOut

router = APIRouter(prefix="/expenses", tags=["expenses"])


async def _driver_balance(db: AsyncSession, driver_id: int) -> dict:
    """Compute available cash and kaspi for a driver."""
    sales_q = select(
        func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
        func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
    ).where(
        Sale.driver_user_id == driver_id,
        Sale.status == DocumentStatus.CONFIRMED,
    )
    sales_row = (await db.execute(sales_q)).one()

    # Debt payments collected
    debt_q = select(
        Payment.method,
        func.sum(Payment.amount).label("amount")
    ).where(
        Payment.created_by == driver_id,
        Payment.entity_type == "customer_debt"
    ).group_by(Payment.method)
    debt_rows = (await db.execute(debt_q)).all()
    debt_cash, debt_kaspi = 0.0, 0.0
    for method, amt in debt_rows:
        if method == "cash": debt_cash += float(amt)
        elif method == "kaspi": debt_kaspi += float(amt)

    # Already deposited
    dep_q = select(
        func.coalesce(func.sum(CashSubmission.cash_amount), 0).label("dep_cash"),
        func.coalesce(func.sum(CashSubmission.kaspi_amount), 0).label("dep_kaspi"),
    ).where(CashSubmission.driver_user_id == driver_id)
    dep_row = (await db.execute(dep_q)).one()

    # Expenses
    exp_cash_q = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.driver_user_id == driver_id, Expense.payment_method == "cash"
    )
    exp_cash = float((await db.execute(exp_cash_q)).scalar() or 0)
    exp_kaspi_q = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.driver_user_id == driver_id, Expense.payment_method == "kaspi"
    )
    exp_kaspi = float((await db.execute(exp_kaspi_q)).scalar() or 0)

    cash = float(sales_row.total_cash or 0) + debt_cash - float(dep_row.dep_cash or 0) - exp_cash
    kaspi = float(sales_row.total_kaspi or 0) + debt_kaspi - float(dep_row.dep_kaspi or 0) - exp_kaspi
    return {"cash": cash, "kaspi": kaspi}


@router.get("", response_model=list[ExpenseOut])
async def list_expenses(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db), 
    current_user: User = Depends(get_current_user)
):
    q = select(Expense).order_by(Expense.id.desc())
    if current_user.role == "driver":
        q = q.where(Expense.driver_user_id == current_user.id)
    if date_from:
        q = q.where(func.date(Expense.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(Expense.created_at) <= date_to)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("", response_model=ExpenseOut, status_code=201)
async def create_expense(
    data: ExpenseCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Balance check for drivers
    if current_user.role == "driver":
        balance = await _driver_balance(db, current_user.id)
        method = data.payment_method or "cash"
        available = balance.get(method, 0)
        if float(data.amount) > available:
            raise HTTPException(
                status_code=400,
                detail=f"Недостаточно средств. Доступно {method}: {available:.0f} ₸",
            )

    expense = Expense(
        driver_user_id=current_user.id,
        category=data.category,
        amount=data.amount,
        payment_method=data.payment_method,
        note=data.note,
    )
    db.add(expense)
    await db.commit()
    await db.refresh(expense)
    return expense

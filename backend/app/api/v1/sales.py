from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.constants import DocumentStatus, PaymentType
from app.core.deps import get_current_user, get_db, require_admin_or_manager
from app.models.cash_submission import CashSubmission
from app.models.customer import Customer
from app.models.payment import Payment
from app.models.sale import Sale, SaleItem
from app.models.user import User
from app.models.warehouse import Warehouse
from app.schemas.sale import SaleCreate, SaleOut
from app.services.documents import confirm_sale as svc_confirm
from app.services.documents import cancel_sale as svc_cancel
from app.utils.validators import DocumentStatusError, InsufficientStockError

router = APIRouter(prefix="/sales", tags=["sales"])


from app.models.counterparty import Counterparty

@router.get("", response_model=list[SaleOut])
async def list_sales(
    driver_id: int | None = Query(None),
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        select(Sale, Customer.name.label("c_name"), Counterparty.name.label("cp_name"), User.full_name.label("d_name"))
        .options(selectinload(Sale.items))
        .join(Customer, Customer.id == Sale.customer_id, isouter=True)
        .join(Counterparty, Counterparty.id == Sale.counterparty_id, isouter=True)
        .join(User, User.id == Sale.driver_user_id, isouter=True)
        .order_by(Sale.id.desc())
    )
    if current_user.role == "driver":
        q = q.where(Sale.driver_user_id == current_user.id)
    elif driver_id:
        q = q.where(Sale.driver_user_id == driver_id)
        
    if date_from:
        q = q.where(func.date(Sale.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(Sale.created_at) <= date_to)
        
    result = await db.execute(q)
    
    out = []
    for sale, c_name, cp_name, d_name in result.all():
        # Resolve product names
        pids = [item.product_id for item in sale.items]
        product_names: dict[int, str] = {}
        if pids:
            from app.models.product import Product
            pq = await db.execute(
                select(Product.id, Product.name, Product.unit).where(Product.id.in_(pids))
            )
            product_names = {pid: (pname, punit) for pid, pname, punit in pq.all()}

        out.append({
            "id": sale.id,
            "driver_user_id": sale.driver_user_id,
            "driver_name": d_name,
            "warehouse_id": sale.warehouse_id,
            "customer_id": sale.customer_id,
            "customer_name": c_name,
            "counterparty_id": sale.counterparty_id,
            "counterparty_name": cp_name,
            "status": sale.status,
            "payment_type": sale.payment_type,
            "total": sale.total,
            "paid_cash": sale.paid_cash,
            "paid_kaspi": sale.paid_kaspi,
            "debt_amount": sale.debt_amount,
            "created_at": sale.created_at,
            "items": [
                {
                    "id": item.id,
                    "product_id": item.product_id,
                    "product_name": product_names.get(item.product_id, ("", ""))[0],
                    "unit": product_names.get(item.product_id, ("", "pcs"))[1],
                    "qty": item.qty,
                    "price": item.price,
                    "total": item.total,
                }
                for item in sale.items
            ]
        })
    return out


@router.get("/driver-cash")
async def driver_cash(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return accumulated cash & kaspi for the current driver minus deposits (only for today)."""
    # 1. Sum from confirmed sales today
    sales_q = select(
        func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
        func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
    ).where(
        Sale.driver_user_id == current_user.id,
        Sale.status == DocumentStatus.CONFIRMED,
        func.date(Sale.created_at) == func.current_date()
    )
    sales_row = (await db.execute(sales_q)).one()

    # 2. Debt payments collected by driver today
    from app.models.payment import Payment
    debt_q = select(
        Payment.method,
        func.sum(Payment.amount).label("amount")
    ).where(
        Payment.created_by == current_user.id,
        Payment.entity_type == "customer_debt",
        func.date(Payment.created_at) == func.current_date()
    ).group_by(Payment.method)
    debt_rows = (await db.execute(debt_q)).all()
    debt_cash, debt_kaspi = 0.0, 0.0
    for method, amt in debt_rows:
        if method == "cash": debt_cash += float(amt)
        elif method == "kaspi": debt_kaspi += float(amt)

    # 3. Sum already deposited today
    dep_q = select(
        func.coalesce(func.sum(CashSubmission.cash_amount), 0).label("dep_cash"),
        func.coalesce(func.sum(CashSubmission.kaspi_amount), 0).label("dep_kaspi"),
    ).where(
        CashSubmission.driver_user_id == current_user.id,
        func.date(CashSubmission.created_at) == func.current_date()
    )
    dep_row = (await db.execute(dep_q)).one()

    # 4. Expenses — split by payment_method today
    from app.models.expense import Expense
    exp_cash_q = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.driver_user_id == current_user.id,
        Expense.payment_method == "cash",
        func.date(Expense.created_at) == func.current_date()
    )
    exp_cash = float((await db.execute(exp_cash_q)).scalar() or 0)

    exp_kaspi_q = select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.driver_user_id == current_user.id,
        Expense.payment_method == "kaspi",
        func.date(Expense.created_at) == func.current_date()
    )
    exp_kaspi = float((await db.execute(exp_kaspi_q)).scalar() or 0)

    # Cash and kaspi available
    cash = float(sales_row.total_cash or 0) + debt_cash - float(dep_row.dep_cash or 0) - exp_cash
    kaspi = float(sales_row.total_kaspi or 0) + debt_kaspi - float(dep_row.dep_kaspi or 0) - exp_kaspi

    # 5. "Own" calculation -> specific margins
    from app.models.sale import SaleItem
    from app.models.product import Product
    from sqlalchemy import join
    own_q = select(SaleItem.qty, SaleItem.price, Product.sale_price).select_from(
        join(Sale, SaleItem, Sale.id == SaleItem.sale_id)
        .join(Product, SaleItem.product_id == Product.id)
    ).where(
        Sale.driver_user_id == current_user.id,
        Sale.status == DocumentStatus.CONFIRMED
    )
    own_rows = (await db.execute(own_q)).all()
    own_total = 0.0
    for qty, price, sale_price in own_rows:
        diff = float(price) - float(sale_price)
        if diff > 0:
            own_total += diff * float(qty)

    rem_own = own_total
    
    # 1. Deduct from cash
    if cash >= rem_own:
        cash -= rem_own
        rem_own = 0
    else:
        rem_own -= cash
        cash = 0
        
    # 2. Deduct from kaspi if any own left
    if rem_own > 0:
        kaspi -= rem_own

    return {
        "cash": cash,
        "kaspi": kaspi,
        "own": own_total
    }


from pydantic import BaseModel
class DepositReq(BaseModel):
    cash: float
    kaspi: float

@router.post("/driver-cash/deposit")
async def driver_cash_deposit(
    data: DepositReq,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Driver submitting arbitrary cash and kaspi limits."""
    if data.cash < 0 or data.kaspi < 0:
        raise HTTPException(status_code=400, detail="Суммы не могут быть отрицательными")

    # Validate driver has enough balance
    # Reuse driver-cash logic inline
    sales_q = select(
        func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
        func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
    ).where(
        Sale.driver_user_id == current_user.id,
        Sale.status == DocumentStatus.CONFIRMED,
    )
    sr = (await db.execute(sales_q)).one()

    from app.models.payment import Payment as Pay
    debt_q = select(Pay.method, func.sum(Pay.amount).label("amt")).where(
        Pay.created_by == current_user.id, Pay.entity_type == "customer_debt"
    ).group_by(Pay.method)
    d_rows = (await db.execute(debt_q)).all()
    d_cash, d_kaspi = 0.0, 0.0
    for m, a in d_rows:
        if m == "cash": d_cash += float(a)
        elif m == "kaspi": d_kaspi += float(a)

    dep_q = select(
        func.coalesce(func.sum(CashSubmission.cash_amount), 0).label("dc"),
        func.coalesce(func.sum(CashSubmission.kaspi_amount), 0).label("dk"),
    ).where(CashSubmission.driver_user_id == current_user.id)
    dr = (await db.execute(dep_q)).one()

    from app.models.expense import Expense as Exp
    ec = float((await db.execute(
        select(func.coalesce(func.sum(Exp.amount), 0)).where(
            Exp.driver_user_id == current_user.id, Exp.payment_method == "cash")
    )).scalar() or 0)
    ek = float((await db.execute(
        select(func.coalesce(func.sum(Exp.amount), 0)).where(
            Exp.driver_user_id == current_user.id, Exp.payment_method == "kaspi")
    )).scalar() or 0)

    from app.models.sale import SaleItem
    from app.models.product import Product
    from sqlalchemy import join
    
    own_q = select(SaleItem.qty, SaleItem.price, Product.sale_price).select_from(
        join(Sale, SaleItem, Sale.id == SaleItem.sale_id)
        .join(Product, SaleItem.product_id == Product.id)
    ).where(
        Sale.driver_user_id == current_user.id,
        Sale.status == DocumentStatus.CONFIRMED
    )
    own_rows = (await db.execute(own_q)).all()
    own_total = 0.0
    for qty, price, sale_price in own_rows:
        diff = float(price) - float(sale_price)
        if diff > 0:
            own_total += diff * float(qty)

    avail_cash = float(sr.total_cash or 0) + d_cash - float(dr.dc or 0) - ec
    avail_kaspi = float(sr.total_kaspi or 0) + d_kaspi - float(dr.dk or 0) - ek
    
    rem_own = own_total
    
    if avail_cash >= rem_own:
        avail_cash -= rem_own
        rem_own = 0
    else:
        rem_own -= avail_cash
        avail_cash = 0
        
    if rem_own > 0:
        avail_kaspi -= rem_own

    if data.cash > avail_cash:
        raise HTTPException(status_code=400, detail=f"Недостаточно наличных. Доступно: {avail_cash:.0f} ₸")
    if data.kaspi > avail_kaspi:
        raise HTTPException(status_code=400, detail=f"Недостаточно Kaspi. Доступно: {avail_kaspi:.0f} ₸")

    submission = CashSubmission(
        driver_user_id=current_user.id,
        cash_amount=Decimal(str(data.cash)),
        kaspi_amount=Decimal(str(data.kaspi)),
    )
    db.add(submission)
    await db.commit()
    return {"ok": True, "cash_deposited": data.cash, "kaspi_deposited": data.kaspi}


@router.post("", response_model=SaleOut, status_code=201)
async def create_sale(
    data: SaleCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Determine warehouse based on user role
    if current_user.role in ("admin", "manager"):
        from app.core.constants import WarehouseType as WT2
        wh_result = await db.execute(
            select(Warehouse).where(Warehouse.type == WT2.MAIN)
        )
        wh = wh_result.scalar_one_or_none()
        if not wh:
            raise HTTPException(status_code=400, detail="Main warehouse not found")
    else:
        wh_result = await db.execute(
            select(Warehouse).where(Warehouse.driver_user_id == current_user.id)
        )
        wh = wh_result.scalar_one_or_none()
        if not wh:
            raise HTTPException(status_code=400, detail="Driver warehouse not found")

    # Validate debt requires customer
    if data.payment_type in (PaymentType.DEBT, PaymentType.MIXED) and not data.customer_id:
        debt_amt = Decimal("0")
        if data.payment_type == PaymentType.DEBT:
            debt_amt = Decimal("1")  # placeholder, real calc below
        else:
            # For mixed, calculate tentative debt
            pass
        # We'll check after calculating total

    total = Decimal("0")
    sale = Sale(
        driver_user_id=current_user.id,
        warehouse_id=wh.id,
        customer_id=data.customer_id,
        counterparty_id=data.counterparty_id,
        payment_type=data.payment_type,
        status=DocumentStatus.DRAFT,
        paid_cash=data.paid_cash,
        paid_kaspi=data.paid_kaspi,
    )
    db.add(sale)
    await db.flush()

    for it in data.items:
        item_total = it.qty * it.price
        total += item_total
        item = SaleItem(
            sale_id=sale.id,
            product_id=it.product_id,
            qty=it.qty,
            price=it.price,
            total=item_total,
        )
        db.add(item)

    sale.total = total

    # Calculate debt
    if data.payment_type == PaymentType.CASH:
        sale.paid_cash = total
        sale.debt_amount = Decimal("0")
    elif data.payment_type == PaymentType.KASPI:
        sale.paid_kaspi = total
        sale.debt_amount = Decimal("0")
    elif data.payment_type == PaymentType.DEBT:
        sale.paid_cash = Decimal("0")
        sale.paid_kaspi = Decimal("0")
        sale.debt_amount = total
    elif data.payment_type == PaymentType.MIXED:
        sale.debt_amount = max(total - data.paid_cash - data.paid_kaspi, Decimal("0"))

    # Validate: if there's debt, customer is required for drivers
    if sale.debt_amount > 0 and not data.customer_id:
        if current_user.role == "driver":
            raise HTTPException(
                status_code=400, detail="Customer ID is required when there is debt"
            )

    await db.commit()
    await db.refresh(sale, ["items"])
    return sale


@router.post("/{sid}/confirm")
async def confirm_sale(
    sid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        sale = await svc_confirm(db, sid, current_user.id)
        # Create payment records
        if sale.paid_cash > 0:
            db.add(Payment(
                entity_type="sale", entity_id=sale.id,
                method="cash", amount=sale.paid_cash, created_by=current_user.id
            ))
        if sale.paid_kaspi > 0:
            db.add(Payment(
                entity_type="sale", entity_id=sale.id,
                method="kaspi", amount=sale.paid_kaspi, created_by=current_user.id
            ))
        # Update customer debt
        if sale.debt_amount > 0 and sale.customer_id:
            cust_result = await db.execute(
                select(Customer).where(Customer.id == sale.customer_id)
            )
            customer = cust_result.scalar_one_or_none()
            if customer:
                customer.debt += sale.debt_amount
                
        # Update counterparty debt
        if sale.debt_amount > 0 and sale.counterparty_id:
            from app.models.counterparty import Counterparty
            cp_result = await db.execute(
                select(Counterparty).where(Counterparty.id == sale.counterparty_id)
            )
            cp = cp_result.scalar_one_or_none()
            if cp:
                cp.debt += sale.debt_amount
        await db.commit()
        return {"ok": True}
    except (DocumentStatusError, InsufficientStockError) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{sid}/cancel")
async def cancel_sale(
    sid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    try:
        await svc_cancel(db, sid, current_user.id)
        await db.commit()
        return {"ok": True}
    except (DocumentStatusError, InsufficientStockError) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))

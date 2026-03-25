from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import func, select, case, literal_column
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import DocumentStatus, WarehouseType
from app.models.cash_submission import CashSubmission
from app.models.counterparty import Counterparty
from app.models.customer import Customer
from app.models.expense import Expense
from app.models.payment import Payment
from app.models.product import Product
from app.models.return_doc import Return, ReturnItem
from app.models.sale import Sale, SaleItem
from app.models.stock import Stock
from app.models.supplier import Supplier
from app.models.transfer import Transfer, TransferItem
from app.models.user import User
from app.models.warehouse import Warehouse


def _date_filters(q, date_from, date_to, date_col):
    if date_from:
        if isinstance(date_from, datetime):
            q = q.where(date_col >= date_from)
        else:
            q = q.where(
                date_col >= datetime(date_from.year, date_from.month, date_from.day, tzinfo=timezone.utc)
            )
    if date_to:
        if isinstance(date_to, datetime):
            q = q.where(date_col <= date_to)
        else:
            to_dt = datetime(date_to.year, date_to.month, date_to.day, 23, 59, 59, tzinfo=timezone.utc)
            q = q.where(date_col <= to_dt)
    return q


# ──────────────────────────────────────────────────────────
# 1. Enhanced Summary (Сводка)
# ──────────────────────────────────────────────────────────
async def sales_summary(
    db: AsyncSession, date_from: date | None = None, date_to: date | None = None
) -> dict:
    # Sales aggregation
    sales_q = select(
        func.count(Sale.id).label("sales_count"),
        func.coalesce(func.sum(Sale.total), 0).label("total_sales"),
        func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
        func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
        func.coalesce(func.sum(Sale.debt_amount), 0).label("total_debt"),
    ).where(Sale.status == DocumentStatus.CONFIRMED)
    sales_q = _date_filters(sales_q, date_from, date_to, Sale.created_at)
    sales_row = (await db.execute(sales_q)).one()

    # Items sold (sum of SaleItem.qty for confirmed sales in period)
    items_sold_q = (
        select(func.coalesce(func.sum(SaleItem.qty), 0))
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(Sale.status == DocumentStatus.CONFIRMED)
    )
    items_sold_q = _date_filters(items_sold_q, date_from, date_to, Sale.created_at)
    items_sold = float((await db.execute(items_sold_q)).scalar() or 0)

    # Items transferred to drivers (confirmed transfers in period)
    items_transferred_q = (
        select(func.coalesce(func.sum(TransferItem.qty), 0))
        .join(Transfer, Transfer.id == TransferItem.transfer_id)
        .where(Transfer.status == DocumentStatus.CONFIRMED)
    )
    items_transferred_q = _date_filters(items_transferred_q, date_from, date_to, Transfer.created_at)
    items_transferred = float((await db.execute(items_transferred_q)).scalar() or 0)

    # Returns (confirmed returns in period)
    items_returned_q = (
        select(func.coalesce(func.sum(ReturnItem.qty), 0))
        .join(Return, Return.id == ReturnItem.return_id)
        .where(Return.status == DocumentStatus.CONFIRMED)
    )
    items_returned_q = _date_filters(items_returned_q, date_from, date_to, Return.created_at)
    items_returned = float((await db.execute(items_returned_q)).scalar() or 0)

    # Stock total (current, not date-filtered)
    stock_total_q = select(func.coalesce(func.sum(Stock.qty), 0))
    stock_total = float((await db.execute(stock_total_q)).scalar() or 0)
    
    # Stock value total (Main warehouse stock * sale_price)
    stock_val_q = (
        select(func.coalesce(func.sum(Stock.qty * Product.sale_price), 0))
        .join(Product, Stock.product_id == Product.id)
        .join(Warehouse, Stock.warehouse_id == Warehouse.id)
        .where(Warehouse.type == WarehouseType.MAIN)
    )
    stock_value_total = float((await db.execute(stock_val_q)).scalar() or 0)

    # Customer debts total (current)
    cust_debt_q = select(func.coalesce(func.sum(Customer.debt), 0)).where(Customer.debt > 0)
    customer_debts_total = float((await db.execute(cust_debt_q)).scalar() or 0)

    # Counterparty debts total (current)
    cp_debt_q = select(func.coalesce(func.sum(Counterparty.debt), 0)).where(Counterparty.debt > 0)
    counterparty_debts_total = float((await db.execute(cp_debt_q)).scalar() or 0)

    return {
        "sales_count": sales_row.sales_count,
        "total_sales": sales_row.total_sales,
        "total_cash": sales_row.total_cash,
        "total_kaspi": sales_row.total_kaspi,
        "total_debt": sales_row.total_debt,
        "items_sold": items_sold,
        "items_transferred": items_transferred,
        "items_returned": items_returned,
        "stock_total": stock_total,
        "stock_value_total": stock_value_total,
        "customer_debts_total": customer_debts_total,
        "counterparty_debts_total": counterparty_debts_total,
    }


# ──────────────────────────────────────────────────────────
# 2. Supplier Debts
# ──────────────────────────────────────────────────────────
async def supplier_debts(db: AsyncSession) -> list[dict]:
    q = (
        select(Supplier.id, Supplier.name, Supplier.debt)
        .where(Supplier.is_active == True, Supplier.debt > 0)
        .order_by(Supplier.name)
    )
    result = await db.execute(q)
    return [
        {"entity_id": r.id, "entity_name": r.name, "total_debt": r.debt}
        for r in result.all()
    ]


# ──────────────────────────────────────────────────────────
# 3. Customer Debts
# ──────────────────────────────────────────────────────────
async def customer_debts(db: AsyncSession) -> list[dict]:
    from app.models.customer import Customer as Cust
    q = (
        select(
            Cust.id,
            Cust.name,
            func.coalesce(func.sum(Sale.debt_amount), 0).label("total_debt"),
        )
        .join(Sale, Sale.customer_id == Cust.id)
        .where(Sale.status == DocumentStatus.CONFIRMED, Sale.debt_amount > 0)
        .group_by(Cust.id, Cust.name)
    )
    result = await db.execute(q)
    return [
        {"entity_id": r.id, "entity_name": r.name, "total_debt": r.total_debt}
        for r in result.all()
    ]


# ──────────────────────────────────────────────────────────
# 4. Sales by Driver
# ──────────────────────────────────────────────────────────
async def sales_by_driver(
    db: AsyncSession, date_from: date | None = None, date_to: date | None = None
) -> list[dict]:
    q = (
        select(
            User.id,
            User.full_name,
            func.count(Sale.id).label("sales_count"),
            func.coalesce(func.sum(Sale.total), 0).label("total_sales"),
            func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
            func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
            func.coalesce(func.sum(Sale.debt_amount), 0).label("total_debt"),
        )
        .join(Sale, Sale.driver_user_id == User.id)
        .where(Sale.status == DocumentStatus.CONFIRMED)
        .group_by(User.id, User.full_name)
    )
    q = _date_filters(q, date_from, date_to, Sale.created_at)

    result = await db.execute(q)
    return [
        {
            "driver_id": r.id,
            "driver_name": r.full_name,
            "sales_count": r.sales_count,
            "total_sales": r.total_sales,
            "total_cash": r.total_cash,
            "total_kaspi": r.total_kaspi,
            "total_debt": r.total_debt,
        }
        for r in result.all()
    ]


# ──────────────────────────────────────────────────────────
# 5. Stock Report
# ──────────────────────────────────────────────────────────
async def stock_report(db: AsyncSession, warehouse_id: int | None = None) -> list[dict]:
    q = (
        select(
            Warehouse.id.label("warehouse_id"),
            Warehouse.name.label("warehouse_name"),
            Product.id.label("product_id"),
            Product.name.label("product_name"),
            Product.unit,
            Product.sale_price,
            Stock.qty,
        )
        .join(Warehouse, Warehouse.id == Stock.warehouse_id)
        .join(Product, Product.id == Stock.product_id)
        .where(Stock.qty > 0)
    )
    if warehouse_id:
        q = q.where(Stock.warehouse_id == warehouse_id)

    result = await db.execute(q)
    return [
        {
            "warehouse_id": r.warehouse_id,
            "warehouse_name": r.warehouse_name,
            "product_id": r.product_id,
            "product_name": r.product_name,
            "unit": r.unit,
            "sale_price": float(r.sale_price or 0),
            "qty": float(r.qty),
        }
        for r in result.all()
    ]


# ──────────────────────────────────────────────────────────
# 6. Sales by Product
# ──────────────────────────────────────────────────────────
async def sales_by_product(
    db: AsyncSession, date_from: date | None = None, date_to: date | None = None
) -> list[dict]:
    q = (
        select(
            Product.id,
            Product.name,
            Product.unit,
            func.coalesce(func.sum(SaleItem.qty), 0).label("total_qty"),
            func.coalesce(func.sum(SaleItem.total), 0).label("total_amount"),
            func.count(func.distinct(Sale.id)).label("sales_count"),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(Sale.status == DocumentStatus.CONFIRMED)
        .group_by(Product.id, Product.name, Product.unit)
        .order_by(func.sum(SaleItem.total).desc())
    )
    q = _date_filters(q, date_from, date_to, Sale.created_at)

    result = await db.execute(q)
    rows = result.all()

    # Get receipt quantities (arrivals) per product in period
    from app.models.receipt import Receipt, ReceiptItem
    rcpt_q = (
        select(
            ReceiptItem.product_id,
            func.coalesce(func.sum(ReceiptItem.qty), 0).label("receipt_qty"),
        )
        .join(Receipt, Receipt.id == ReceiptItem.receipt_id)
        .where(Receipt.status == DocumentStatus.CONFIRMED)
        .group_by(ReceiptItem.product_id)
    )
    rcpt_q = _date_filters(rcpt_q, date_from, date_to, Receipt.created_at)
    rcpt_rows = (await db.execute(rcpt_q)).all()
    rcpt_map = {r.product_id: float(r.receipt_qty) for r in rcpt_rows}

    # Get current stock per product (all warehouses)
    stock_q = (
        select(
            Stock.product_id,
            func.coalesce(func.sum(Stock.qty), 0).label("stock_qty"),
        )
        .group_by(Stock.product_id)
    )
    stock_rows = (await db.execute(stock_q)).all()
    stock_map = {r.product_id: float(r.stock_qty) for r in stock_rows}

    return [
        {
            "product_id": r.id,
            "product_name": r.name,
            "unit": r.unit,
            "total_qty": r.total_qty,
            "total_amount": r.total_amount,
            "sales_count": r.sales_count,
            "receipt_qty": rcpt_map.get(r.id, 0),
            "current_stock": stock_map.get(r.id, 0),
        }
        for r in rows
    ]


# ──────────────────────────────────────────────────────────
# 7. Sales by Customer (Магазины)
# ──────────────────────────────────────────────────────────
async def sales_by_customer(
    db: AsyncSession, date_from: date | None = None, date_to: date | None = None
) -> list[dict]:
    q = (
        select(
            Customer.id,
            Customer.name,
            Customer.debt.label("customer_debt"),
            func.count(Sale.id).label("sales_count"),
            func.coalesce(func.sum(Sale.total), 0).label("total_amount"),
            func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
            func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
            func.coalesce(func.sum(Sale.debt_amount), 0).label("total_debt"),
        )
        .join(Sale, Sale.customer_id == Customer.id)
        .where(Sale.status == DocumentStatus.CONFIRMED)
        .group_by(Customer.id, Customer.name, Customer.debt)
        .order_by(func.sum(Sale.total).desc())
    )
    q = _date_filters(q, date_from, date_to, Sale.created_at)

    result = await db.execute(q)
    rows = result.all()

    # Get total qty per customer
    qty_q = (
        select(
            Sale.customer_id,
            func.coalesce(func.sum(SaleItem.qty), 0).label("total_qty"),
        )
        .join(SaleItem, SaleItem.sale_id == Sale.id)
        .where(Sale.status == DocumentStatus.CONFIRMED, Sale.customer_id.isnot(None))
        .group_by(Sale.customer_id)
    )
    qty_q = _date_filters(qty_q, date_from, date_to, Sale.created_at)
    qty_rows = (await db.execute(qty_q)).all()
    qty_map = {r.customer_id: float(r.total_qty) for r in qty_rows}

    # Get top product per customer (most purchased by qty)
    top_q = (
        select(
            Sale.customer_id,
            Product.name.label("product_name"),
            func.sum(SaleItem.qty).label("qty"),
        )
        .join(SaleItem, SaleItem.sale_id == Sale.id)
        .join(Product, Product.id == SaleItem.product_id)
        .where(Sale.status == DocumentStatus.CONFIRMED, Sale.customer_id.isnot(None))
        .group_by(Sale.customer_id, Product.name)
        .order_by(func.sum(SaleItem.qty).desc())
    )
    top_q = _date_filters(top_q, date_from, date_to, Sale.created_at)
    top_rows = (await db.execute(top_q)).all()
    top_map: dict[int, str] = {}
    for r in top_rows:
        if r.customer_id not in top_map:
            top_map[r.customer_id] = r.product_name

    # Get paid_in_period (debt payments for customers in period)
    from app.models.payment import Payment
    paid_q = (
        select(
            Payment.entity_id,
            func.coalesce(func.sum(Payment.amount), 0).label("paid"),
        )
        .where(Payment.entity_type == "customer_debt")
        .group_by(Payment.entity_id)
    )
    paid_q = _date_filters(paid_q, date_from, date_to, Payment.created_at)
    paid_rows = (await db.execute(paid_q)).all()
    paid_map = {r.entity_id: float(r.paid) for r in paid_rows}

    return [
        {
            "customer_id": r.id,
            "customer_name": r.name,
            "customer_debt": r.customer_debt,
            "sales_count": r.sales_count,
            "total_amount": r.total_amount,
            "total_cash": r.total_cash,
            "total_kaspi": r.total_kaspi,
            "total_debt": r.total_debt,
            "total_qty": qty_map.get(r.id, 0),
            "top_product": top_map.get(r.id, "—"),
            "paid_in_period": paid_map.get(r.id, 0),
        }
        for r in rows
    ]


# ──────────────────────────────────────────────────────────
# 8. Sales by Counterparty
# ──────────────────────────────────────────────────────────
async def sales_by_counterparty(
    db: AsyncSession, date_from: date | None = None, date_to: date | None = None
) -> list[dict]:
    q = (
        select(
            Counterparty.id,
            Counterparty.name,
            Counterparty.debt.label("current_debt"),
            func.count(Sale.id).label("sales_count"),
            func.coalesce(func.sum(Sale.total), 0).label("total_amount"),
            func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
            func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
            func.coalesce(func.sum(Sale.debt_amount), 0).label("total_debt"),
            func.max(Sale.created_at).label("last_purchase_date"),
        )
        .join(Sale, Sale.counterparty_id == Counterparty.id)
        .where(Sale.status == DocumentStatus.CONFIRMED)
        .group_by(Counterparty.id, Counterparty.name, Counterparty.debt)
        .order_by(func.sum(Sale.total).desc())
    )
    q = _date_filters(q, date_from, date_to, Sale.created_at)

    result = await db.execute(q)
    rows = result.all()

    # Get total qty per counterparty
    qty_q = (
        select(
            Sale.counterparty_id,
            func.coalesce(func.sum(SaleItem.qty), 0).label("total_qty"),
        )
        .join(SaleItem, SaleItem.sale_id == Sale.id)
        .where(Sale.status == DocumentStatus.CONFIRMED, Sale.counterparty_id.isnot(None))
        .group_by(Sale.counterparty_id)
    )
    qty_q = _date_filters(qty_q, date_from, date_to, Sale.created_at)
    qty_rows = (await db.execute(qty_q)).all()
    qty_map = {r.counterparty_id: float(r.total_qty) for r in qty_rows}

    # Top product per counterparty
    top_q = (
        select(
            Sale.counterparty_id,
            Product.name.label("product_name"),
            func.sum(SaleItem.qty).label("qty"),
        )
        .join(SaleItem, SaleItem.sale_id == Sale.id)
        .join(Product, Product.id == SaleItem.product_id)
        .where(Sale.status == DocumentStatus.CONFIRMED, Sale.counterparty_id.isnot(None))
        .group_by(Sale.counterparty_id, Product.name)
        .order_by(func.sum(SaleItem.qty).desc())
    )
    top_q = _date_filters(top_q, date_from, date_to, Sale.created_at)
    top_rows = (await db.execute(top_q)).all()
    top_map: dict[int, str] = {}
    for r in top_rows:
        if r.counterparty_id not in top_map:
            top_map[r.counterparty_id] = r.product_name

    # Debt payments in period
    from app.models.payment import Payment
    paid_q = (
        select(
            Payment.entity_id,
            func.coalesce(func.sum(Payment.amount), 0).label("paid"),
        )
        .where(Payment.entity_type == "counterparty_debt")
        .group_by(Payment.entity_id)
    )
    paid_q = _date_filters(paid_q, date_from, date_to, Payment.created_at)
    paid_rows = (await db.execute(paid_q)).all()
    paid_map = {r.entity_id: float(r.paid) for r in paid_rows}

    return [
        {
            "counterparty_id": r.id,
            "counterparty_name": r.name,
            "current_debt": r.current_debt,
            "sales_count": r.sales_count,
            "total_amount": r.total_amount,
            "total_cash": r.total_cash,
            "total_kaspi": r.total_kaspi,
            "total_debt": r.total_debt,
            "total_qty": qty_map.get(r.id, 0),
            "top_product": top_map.get(r.id, "—"),
            "paid_in_period": paid_map.get(r.id, 0),
            "last_purchase_date": r.last_purchase_date.isoformat() if r.last_purchase_date else None,
        }
        for r in rows
    ]


# ──────────────────────────────────────────────────────────
# 9. Cashbox Report (Касса)
# ──────────────────────────────────────────────────────────
async def cashbox_report(
    db: AsyncSession, date_from: date | datetime | None = None, date_to: date | datetime | None = None
) -> dict:
    # If no explicit date_from, use last cashbox closure as implicit start
    from app.models.cashbox_closure import CashboxClosure
    if date_from is None:
        last_closure_q = select(CashboxClosure.closed_at).order_by(CashboxClosure.id.desc()).limit(1)
        last_closure_dt = (await db.execute(last_closure_q)).scalar()
        if last_closure_dt:
            date_from = last_closure_dt
    # Total sales income (cash + kaspi), excluding driver sales
    sales_q = select(
        func.coalesce(func.sum(Sale.paid_cash), 0).label("sales_cash"),
        func.coalesce(func.sum(Sale.paid_kaspi), 0).label("sales_kaspi"),
        func.coalesce(func.sum(Sale.total), 0).label("sales_total"),
    ).join(User, User.id == Sale.driver_user_id).where(
        Sale.status == DocumentStatus.CONFIRMED,
        User.role != "driver"
    )
    sales_q = _date_filters(sales_q, date_from, date_to, Sale.created_at)
    sr = (await db.execute(sales_q)).one()

    # Total expenses
    exp_q = select(
        func.coalesce(func.sum(Expense.amount), 0).label("total_expenses"),
        func.coalesce(
            func.sum(case((Expense.payment_method == "cash", Expense.amount), else_=0)), 0
        ).label("expenses_cash"),
        func.coalesce(
            func.sum(case((Expense.payment_method == "kaspi", Expense.amount), else_=0)), 0
        ).label("expenses_kaspi"),
    )
    exp_q = _date_filters(exp_q, date_from, date_to, Expense.created_at)
    er = (await db.execute(exp_q)).one()

    # Driver deposits (CashSubmission)
    dep_q = select(
        func.coalesce(func.sum(CashSubmission.cash_amount), 0).label("dep_cash"),
        func.coalesce(func.sum(CashSubmission.kaspi_amount), 0).label("dep_kaspi"),
    )
    dep_q = _date_filters(dep_q, date_from, date_to, CashSubmission.created_at)
    dr = (await db.execute(dep_q)).one()

    sales_total = float(sr.sales_total or 0)
    sales_cash = float(sr.sales_cash or 0)
    sales_kaspi = float(sr.sales_kaspi or 0)
    expenses_total = float(er.total_expenses or 0)
    expenses_cash = float(er.expenses_cash or 0)
    expenses_kaspi = float(er.expenses_kaspi or 0)
    deposits_cash = float(dr.dep_cash or 0)
    deposits_kaspi = float(dr.dep_kaspi or 0)
    deposits_total = deposits_cash + deposits_kaspi

    # Debt payments collected by Admin/Manager
    pay_q = select(
        func.coalesce(
            func.sum(case((Payment.method == "cash", Payment.amount), else_=0)), 0
        ).label("pay_cash"),
        func.coalesce(
            func.sum(case((Payment.method == "kaspi", Payment.amount), else_=0)), 0
        ).label("pay_kaspi"),
    ).join(User, User.id == Payment.created_by).where(
        Payment.entity_type.in_(["customer_debt", "counterparty_debt"]),
        User.role != "driver"
    )
    pay_q = _date_filters(pay_q, date_from, date_to, Payment.created_at)
    pr = (await db.execute(pay_q)).one()
    
    pay_cash = float(pr.pay_cash or 0)
    pay_kaspi = float(pr.pay_kaspi or 0)

    sales_cash += pay_cash
    sales_kaspi += pay_kaspi
    sales_total += (pay_cash + pay_kaspi)

    return {
        "sales_total": sales_total,
        "sales_cash": sales_cash,
        "sales_kaspi": sales_kaspi,
        "expenses_total": expenses_total,
        "expenses_cash": expenses_cash,
        "expenses_kaspi": expenses_kaspi,
        "deposits_total": deposits_total,
        "deposits_cash": deposits_cash,
        "deposits_kaspi": deposits_kaspi,
        "balance": sales_cash + sales_kaspi + deposits_total - expenses_total,
        "balance_cash": sales_cash + deposits_cash - expenses_cash,
        "balance_kaspi": sales_kaspi + deposits_kaspi - expenses_kaspi,
    }


# ──────────────────────────────────────────────────────────
# 10. Driver Transfers Report (Водители — сводная таблица)
# ──────────────────────────────────────────────────────────
async def driver_transfers_report(
    db: AsyncSession, date_from: date | None = None, date_to: date | None = None
) -> list[dict]:
    # Sub-query: items taken per driver (confirmed transfers)
    taken_q = (
        select(
            Transfer.driver_user_id.label("driver_id"),
            func.coalesce(func.sum(TransferItem.qty), 0).label("taken_qty"),
        )
        .join(TransferItem, TransferItem.transfer_id == Transfer.id)
        .where(Transfer.status == DocumentStatus.CONFIRMED)
    )
    taken_q = _date_filters(taken_q, date_from, date_to, Transfer.created_at)
    taken_q = taken_q.group_by(Transfer.driver_user_id)
    taken_sub = taken_q.subquery("taken")

    # Sub-query: items sold per driver
    sold_q = (
        select(
            Sale.driver_user_id.label("driver_id"),
            func.coalesce(func.sum(SaleItem.qty), 0).label("sold_qty"),
            func.coalesce(func.sum(Sale.total), 0).label("total_money"),
            func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
            func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
        )
        .join(SaleItem, SaleItem.sale_id == Sale.id)
        .where(Sale.status == DocumentStatus.CONFIRMED)
    )
    sold_q = _date_filters(sold_q, date_from, date_to, Sale.created_at)
    sold_q = sold_q.group_by(Sale.driver_user_id)
    sold_sub = sold_q.subquery("sold")

    # Sub-query: items returned per driver
    ret_q = (
        select(
            Return.driver_user_id.label("driver_id"),
            func.coalesce(func.sum(ReturnItem.qty), 0).label("returned_qty"),
        )
        .join(ReturnItem, ReturnItem.return_id == Return.id)
        .where(Return.status == DocumentStatus.CONFIRMED)
    )
    ret_q = _date_filters(ret_q, date_from, date_to, Return.created_at)
    ret_q = ret_q.group_by(Return.driver_user_id)
    ret_sub = ret_q.subquery("ret")

    # Main query: join driver users with subqueries
    main_q = (
        select(
            User.id.label("driver_id"),
            User.full_name.label("driver_name"),
            func.coalesce(taken_sub.c.taken_qty, 0).label("taken_qty"),
            func.coalesce(sold_sub.c.sold_qty, 0).label("sold_qty"),
            func.coalesce(ret_sub.c.returned_qty, 0).label("returned_qty"),
            func.coalesce(sold_sub.c.total_money, 0).label("total_money"),
            func.coalesce(sold_sub.c.total_cash, 0).label("total_cash"),
            func.coalesce(sold_sub.c.total_kaspi, 0).label("total_kaspi"),
        )
        .outerjoin(taken_sub, taken_sub.c.driver_id == User.id)
        .outerjoin(sold_sub, sold_sub.c.driver_id == User.id)
        .outerjoin(ret_sub, ret_sub.c.driver_id == User.id)
        .where(User.role == "driver", User.is_active == True)
        .order_by(User.full_name)
    )

    result = await db.execute(main_q)
    rows = []
    for r in result.all():
        taken = float(r.taken_qty)
        sold = float(r.sold_qty)
        returned = float(r.returned_qty)
        rows.append({
            "driver_id": r.driver_id,
            "driver_name": r.driver_name,
            "taken_qty": taken,
            "sold_qty": sold,
            "returned_qty": returned,
            "remaining_qty": taken - sold - returned,
            "total_money": float(r.total_money),
            "total_cash": float(r.total_cash),
            "total_kaspi": float(r.total_kaspi),
        })
    return rows


# ──────────────────────────────────────────────────────────
# 11. Driver Detail Report (детали по конкретному водителю)
# ──────────────────────────────────────────────────────────
async def driver_detail_report(
    db: AsyncSession,
    driver_id: int,
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict:
    # Get driver name
    driver_q = select(User.full_name).where(User.id == driver_id)
    driver_name = (await db.execute(driver_q)).scalar() or "—"

    # Products taken (transfers confirmed)
    taken_q = (
        select(
            Product.id.label("product_id"),
            Product.name.label("product_name"),
            Product.unit,
            func.coalesce(func.sum(TransferItem.qty), 0).label("qty"),
        )
        .join(TransferItem, TransferItem.product_id == Product.id)
        .join(Transfer, Transfer.id == TransferItem.transfer_id)
        .where(
            Transfer.driver_user_id == driver_id,
            Transfer.status == DocumentStatus.CONFIRMED,
        )
        .group_by(Product.id, Product.name, Product.unit)
    )
    taken_q = _date_filters(taken_q, date_from, date_to, Transfer.created_at)
    taken_rows = (await db.execute(taken_q)).all()
    taken_map = {r.product_id: {"product_id": r.product_id, "product_name": r.product_name, "unit": r.unit, "taken": float(r.qty)} for r in taken_rows}

    # Products sold
    sold_q = (
        select(
            Product.id.label("product_id"),
            Product.name.label("product_name"),
            Product.unit,
            func.coalesce(func.sum(SaleItem.qty), 0).label("qty"),
            func.coalesce(func.sum(SaleItem.total), 0).label("amount"),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(
            Sale.driver_user_id == driver_id,
            Sale.status == DocumentStatus.CONFIRMED,
        )
        .group_by(Product.id, Product.name, Product.unit)
    )
    sold_q = _date_filters(sold_q, date_from, date_to, Sale.created_at)
    sold_rows = (await db.execute(sold_q)).all()
    sold_map = {r.product_id: {"sold": float(r.qty), "amount": float(r.amount)} for r in sold_rows}

    # Products returned
    ret_q = (
        select(
            Product.id.label("product_id"),
            func.coalesce(func.sum(ReturnItem.qty), 0).label("qty"),
        )
        .join(ReturnItem, ReturnItem.product_id == Product.id)
        .join(Return, Return.id == ReturnItem.return_id)
        .where(
            Return.driver_user_id == driver_id,
            Return.status == DocumentStatus.CONFIRMED,
        )
        .group_by(Product.id)
    )
    ret_q = _date_filters(ret_q, date_from, date_to, Return.created_at)
    ret_rows = (await db.execute(ret_q)).all()
    ret_map = {r.product_id: float(r.qty) for r in ret_rows}

    # Merge all product keys
    all_pids = set(taken_map.keys()) | set(sold_map.keys())
    products = []
    total_amount = 0.0
    for pid in sorted(all_pids):
        taken_info = taken_map.get(pid, {})
        sold_info = sold_map.get(pid, {})
        taken_qty = taken_info.get("taken", 0)
        sold_qty = sold_info.get("sold", 0)
        returned_qty = ret_map.get(pid, 0)
        amount = sold_info.get("amount", 0)
        total_amount += amount
        products.append({
            "product_id": pid,
            "product_name": taken_info.get("product_name", "") or sold_rows[0].product_name if sold_rows else "",
            "unit": taken_info.get("unit", "pcs"),
            "taken": taken_qty,
            "sold": sold_qty,
            "returned": returned_qty,
            "remaining": taken_qty - sold_qty - returned_qty,
            "amount": amount,
        })

    # Fix product_name fallback for products only in sold_map
    for p in products:
        if not p["product_name"]:
            for sr in sold_rows:
                if sr.product_id == p["product_id"]:
                    p["product_name"] = sr.product_name
                    p["unit"] = sr.unit
                    break

    return {
        "driver_id": driver_id,
        "driver_name": driver_name,
        "products": products,
        "total_amount": total_amount,
    }


# ──────────────────────────────────────────────────────────
# 12. Top Products Report (аналитика товаров)
# ──────────────────────────────────────────────────────────
async def top_products_report(
    db: AsyncSession, date_from: date | None = None, date_to: date | None = None
) -> dict:
    """Return top products by qty and by profit."""
    # Top by quantity sold
    qty_q = (
        select(
            Product.id,
            Product.name,
            Product.unit,
            Product.sale_price,
            Product.purchase_price_default,
            func.coalesce(func.sum(SaleItem.qty), 0).label("total_qty"),
            func.coalesce(func.sum(SaleItem.total), 0).label("total_amount"),
            func.count(func.distinct(Sale.id)).label("sales_count"),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(Sale.status == DocumentStatus.CONFIRMED)
        .group_by(Product.id, Product.name, Product.unit, Product.sale_price, Product.purchase_price_default)
    )
    qty_q = _date_filters(qty_q, date_from, date_to, Sale.created_at)

    # Top by qty
    by_qty_q = qty_q.order_by(func.sum(SaleItem.qty).desc()).limit(10)
    by_qty_rows = (await db.execute(by_qty_q)).all()

    # Top by profit
    by_profit_q = qty_q.order_by(
        (func.sum(SaleItem.total) - func.sum(SaleItem.qty) * func.coalesce(Product.purchase_price_default, 0)).desc()
    ).limit(10)
    by_profit_rows = (await db.execute(by_profit_q)).all()

    def row_to_dict(r):
        purchase = float(r.purchase_price_default or 0)
        profit = float(r.total_amount) - (purchase * float(r.total_qty))
        return {
            "product_id": r.id,
            "product_name": r.name,
            "unit": r.unit,
            "total_qty": float(r.total_qty),
            "total_amount": float(r.total_amount),
            "sales_count": r.sales_count,
            "profit": round(profit, 2),
        }

    return {
        "by_qty": [row_to_dict(r) for r in by_qty_rows],
        "by_profit": [row_to_dict(r) for r in by_profit_rows],
    }


async def entity_top_products_report(
    db: AsyncSession, entity_type: str, entity_id: int, date_from: date | None = None, date_to: date | None = None
) -> list[dict]:
    """Return top products for a specific customer or counterparty."""
    qty_q = (
        select(
            Product.id,
            Product.name,
            Product.unit,
            Product.sale_price,
            func.coalesce(func.sum(SaleItem.qty), 0).label("total_qty"),
            func.coalesce(func.sum(SaleItem.total), 0).label("total_amount"),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(Sale.status == DocumentStatus.CONFIRMED)
    )

    if entity_type == "customer":
        qty_q = qty_q.where(Sale.customer_id == entity_id)
    else:
        qty_q = qty_q.where(Sale.counterparty_id == entity_id)

    qty_q = _date_filters(qty_q, date_from, date_to, Sale.created_at)
    qty_q = qty_q.group_by(Product.id, Product.name, Product.unit, Product.sale_price)
    qty_q = qty_q.order_by(func.sum(SaleItem.qty).desc()).limit(20)

    rows = (await db.execute(qty_q)).all()

    return [
        {
            "product_id": r.id,
            "product_name": r.name,
            "unit": r.unit,
            "total_qty": float(r.total_qty),
            "total_amount": float(r.total_amount),
        }
        for r in rows
    ]


# ──────────────────────────────────────────────────────────
# 13. Debt Detail Report (for modals)
# ──────────────────────────────────────────────────────────
async def debt_detail_report(
    db: AsyncSession, entity_type: str
) -> list[dict]:
    """Return detailed debt info for customers or counterparties."""
    from app.models.payment import Payment

    if entity_type == "customer":
        Entity = Customer
        sale_fk = Sale.customer_id
        payment_type = "customer_debt"
    else:
        Entity = Counterparty
        sale_fk = Sale.counterparty_id
        payment_type = "counterparty_debt"

    # Get entities with debt > 0
    entities_q = select(Entity).where(Entity.debt > 0, Entity.is_active == True).order_by(Entity.debt.desc())
    entities = (await db.execute(entities_q)).scalars().all()

    result = []
    for e in entities:
        # Count confirmed sales
        ops_q = select(func.count(Sale.id)).where(
            sale_fk == e.id, Sale.status == DocumentStatus.CONFIRMED
        )
        ops_count = (await db.execute(ops_q)).scalar() or 0

        # Last payment
        last_pay_q = (
            select(Payment.created_at, Payment.amount)
            .where(Payment.entity_type == payment_type, Payment.entity_id == e.id)
            .order_by(Payment.id.desc())
            .limit(1)
        )
        last_pay = (await db.execute(last_pay_q)).first()

        result.append({
            "id": e.id,
            "name": e.name,
            "debt": float(e.debt),
            "operations_count": ops_count,
            "last_payment_date": last_pay[0].isoformat() if last_pay else None,
            "last_payment_amount": float(last_pay[1]) if last_pay else None,
        })

    return result


# ──────────────────────────────────────────────────────────
# Driver-specific reports
# ──────────────────────────────────────────────────────────
async def driver_sales_summary(
    db: AsyncSession, driver_user_id: int,
    date_from: date | None = None, date_to: date | None = None
) -> dict:
    """Return sales count and total amount for a specific driver."""
    sales_q = select(
        func.count(Sale.id).label("sales_count"),
        func.coalesce(func.sum(Sale.total), 0).label("total_sales"),
        func.coalesce(func.sum(Sale.paid_cash), 0).label("total_cash"),
        func.coalesce(func.sum(Sale.paid_kaspi), 0).label("total_kaspi"),
        func.coalesce(func.sum(Sale.debt_amount), 0).label("total_debt"),
    ).where(
        Sale.status == DocumentStatus.CONFIRMED,
        Sale.driver_user_id == driver_user_id,
    )
    sales_q = _date_filters(sales_q, date_from, date_to, Sale.created_at)
    row = (await db.execute(sales_q)).one()
    return {
        "sales_count": row.sales_count,
        "total_sales": float(row.total_sales),
        "total_cash": float(row.total_cash),
        "total_kaspi": float(row.total_kaspi),
        "total_debt": float(row.total_debt),
    }


async def driver_cash_returns(
    db: AsyncSession, driver_user_id: int,
    date_from: date | None = None, date_to: date | None = None
) -> list[dict]:
    """Return CashSubmission history for a specific driver within period."""
    q = select(CashSubmission).where(
        CashSubmission.driver_user_id == driver_user_id
    ).order_by(CashSubmission.created_at.desc())
    q = _date_filters(q, date_from, date_to, CashSubmission.created_at)
    result = await db.execute(q)
    submissions = result.scalars().all()
    return [
        {
            "id": s.id,
            "cash_amount": float(s.cash_amount),
            "kaspi_amount": float(s.kaspi_amount),
            "total": float(s.cash_amount) + float(s.kaspi_amount),
            "created_at": s.created_at.isoformat(),
        }
        for s in submissions
    ]


# ──────────────────────────────────────────────────────────
# 15. Shop Summary
# ──────────────────────────────────────────────────────────
async def shop_summary(db: AsyncSession, user_id: int, date_from: date | None, date_to: date | None) -> dict:
    from app.models.shop_order import ShopOrder, ShopOrderItem
    from app.models.product import Product

    # Since shops place ShopOrders directly tied to their user_id, we aggregate those.
    # Exclude purely 'pending' orders if you only want confirmed ones, but let's
    # include anything NOT 'closed' conceptually, or just everything not 'pending'
    # Actually, to show them what they ordered, let's include all non-cancelled orders.
    # We will include ALL their orders for transparency, or filter if we explicitly want "shipped/closed".
    # We'll filter `status != "pending"` to show confirmed history, or maybe just include all?
    # Usually a shop wants to see ALL orders they placed. Let's include everything.

    # Total amount spent over period (summing qty * sale_price)
    q_total = (
        select(func.coalesce(func.sum(ShopOrderItem.qty * Product.sale_price), 0))
        .select_from(ShopOrderItem)
        .join(ShopOrder, ShopOrder.id == ShopOrderItem.order_id)
        .join(Product, Product.id == ShopOrderItem.product_id)
        .where(ShopOrder.shop_user_id == user_id)
    )
    q_total = _date_filters(q_total, date_from, date_to, ShopOrder.created_at)
    total_amount = (await db.execute(q_total)).scalar_one_or_none() or 0

    # Top products by qty over period
    q_top = (
        select(
            Product.id.label("product_id"),
            Product.name.label("product_name"),
            Product.unit,
            func.coalesce(func.sum(ShopOrderItem.qty), 0).label("total_qty"),
            func.coalesce(func.sum(ShopOrderItem.qty * Product.sale_price), 0).label("total_amount"),
        )
        .select_from(ShopOrderItem)
        .join(ShopOrder, ShopOrder.id == ShopOrderItem.order_id)
        .join(Product, Product.id == ShopOrderItem.product_id)
        .where(ShopOrder.shop_user_id == user_id)
        .group_by(Product.id, Product.name, Product.unit, Product.sale_price)
        .order_by(func.sum(ShopOrderItem.qty).desc())
        .limit(10)
    )
    q_top = _date_filters(q_top, date_from, date_to, ShopOrder.created_at)
    res_top = await db.execute(q_top)

    top_products = [
        {
            "product_id": r.product_id,
            "product_name": r.product_name,
            "unit": r.unit,
            "total_qty": float(r.total_qty),
            "total_amount": float(r.total_amount),
        }
        for r in res_top.all()
    ]

    return {
        "total_amount": float(total_amount),
        "top_products": top_products,
    }

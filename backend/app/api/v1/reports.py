from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db, require_admin, require_admin_or_manager, get_current_user
from app.models.user import User
from app.services import reports as rpt

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("/sales-summary")
async def sales_summary(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(get_current_user),
):
    return await rpt.sales_summary(db, date_from, date_to)


@router.get("/supplier-debts")
async def supplier_debts(
    db: AsyncSession = Depends(get_db), _=Depends(require_admin)
):
    return await rpt.supplier_debts(db)


@router.get("/customer-debts")
async def customer_debts(
    db: AsyncSession = Depends(get_db), _=Depends(get_current_user)
):
    return await rpt.customer_debts(db)


@router.get("/sales-by-driver")
async def sales_by_driver(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin),
):
    return await rpt.sales_by_driver(db, date_from, date_to)


@router.get("/stock")
async def stock_report(
    warehouse_id: int | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(get_current_user),
):
    return await rpt.stock_report(db, warehouse_id)


@router.get("/sales-by-product")
async def sales_by_product(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(get_current_user),
):
    return await rpt.sales_by_product(db, date_from, date_to)


@router.get("/sales-by-customer")
async def sales_by_customer(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(get_current_user),
):
    return await rpt.sales_by_customer(db, date_from, date_to)


@router.get("/sales-by-counterparty")
async def sales_by_counterparty(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(get_current_user),
):
    return await rpt.sales_by_counterparty(db, date_from, date_to)


@router.get("/cashbox")
async def cashbox(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    return await rpt.cashbox_report(db, date_from, date_to)


@router.get("/drivers-transfers")
async def drivers_transfers(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    return await rpt.driver_transfers_report(db, date_from, date_to)


@router.get("/driver-detail/{driver_id}")
async def driver_detail(
    driver_id: int,
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Drivers can only view their own report
    if current_user.role == "driver" and current_user.id != driver_id:
        from fastapi import HTTPException
        raise HTTPException(status_code=403, detail="Access denied")
    return await rpt.driver_detail_report(db, driver_id, date_from, date_to)


@router.get("/top-products")
async def top_products(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(get_current_user),
):
    return await rpt.top_products_report(db, date_from, date_to)


@router.get("/customer/{customer_id}/top-products")
async def customer_top_products(
    customer_id: int,
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    return await rpt.entity_top_products_report(db, "customer", customer_id, date_from, date_to)


@router.get("/counterparty/{counterparty_id}/top-products")
async def counterparty_top_products(
    counterparty_id: int,
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    return await rpt.entity_top_products_report(db, "counterparty", counterparty_id, date_from, date_to)


@router.get("/debt-detail/{entity_type}")
async def debt_detail(
    entity_type: str,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    if entity_type not in ("customer", "counterparty"):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="Invalid entity_type")
    return await rpt.debt_detail_report(db, entity_type)


@router.get("/driver-summary")
async def driver_summary(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return sales summary for the current driver only."""
    return await rpt.driver_sales_summary(db, current_user.id, date_from, date_to)


@router.get("/driver-cash-returns")
async def driver_cash_returns(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return CashSubmission history for the current driver."""
    return await rpt.driver_cash_returns(db, current_user.id, date_from, date_to)


@router.get("/shop-summary")
async def shop_summary(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return sales summary and top products for the current shop user."""
    return await rpt.shop_summary(db, current_user.id, date_from, date_to)

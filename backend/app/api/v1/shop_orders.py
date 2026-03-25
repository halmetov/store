from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.deps import get_current_user, get_db, require_admin_or_manager
from app.core.constants import DocumentStatus, WarehouseType
from app.models.product import Product
from app.models.shop_order import ShopOrder, ShopOrderItem
from app.models.transfer import Transfer, TransferItem
from app.models.warehouse import Warehouse
from app.models.stock import Stock
from app.models.user import User
from app.services import inventory as inv

router = APIRouter(prefix="/shop-orders", tags=["shop-orders"])


# ──── Schemas ────
class OrderItemIn(BaseModel):
    product_id: int
    qty: float


class OrderCreate(BaseModel):
    items: list[OrderItemIn]
    note: str | None = None

class AdvanceData(BaseModel):
    driver_user_id: int | None = None


# ──── Helpers ────
async def _enrich(db: AsyncSession, orders: list[ShopOrder]) -> list[dict]:
    """Return orders with product names and shop user name."""
    out = []
    # Collect all product IDs across all orders
    all_pids = set()
    all_uids = set()
    for o in orders:
        for it in o.items:
            all_pids.add(it.product_id)
        all_uids.add(o.shop_user_id)

    product_map: dict[int, tuple[str, str]] = {}
    if all_pids:
        pq = await db.execute(
            select(Product.id, Product.name, Product.unit).where(Product.id.in_(all_pids))
        )
        product_map = {pid: (pname, punit) for pid, pname, punit in pq.all()}

    user_map: dict[int, str] = {}
    if all_uids:
        uq = await db.execute(
            select(User.id, User.full_name).where(User.id.in_(all_uids))
        )
        user_map = {uid: uname for uid, uname in uq.all()}

    for o in orders:
        out.append({
            "id": o.id,
            "shop_user_id": o.shop_user_id,
            "shop_name": user_map.get(o.shop_user_id, ""),
            "status": o.status,
            "note": o.note,
            "created_at": o.created_at.isoformat() if o.created_at else None,
            "updated_at": o.updated_at.isoformat() if o.updated_at else None,
            "items": [
                {
                    "id": it.id,
                    "product_id": it.product_id,
                    "product_name": product_map.get(it.product_id, ("", "pcs"))[0],
                    "unit": product_map.get(it.product_id, ("", "pcs"))[1],
                    "qty": float(it.qty),
                }
                for it in o.items
            ],
        })
    return out


STATUS_FLOW = {
    "pending": "confirmed",
    "confirmed": "shipped",
    "shipped": "closed",
}


# ──── Endpoints ────
@router.post("")
async def create_order(
    data: OrderCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Shop creates a new order."""
    order = ShopOrder(
        shop_user_id=current_user.id,
        status="pending",
        note=data.note,
    )
    db.add(order)
    await db.flush()

    for it in data.items:
        item = ShopOrderItem(
            order_id=order.id,
            product_id=it.product_id,
            qty=it.qty,
        )
        db.add(item)

    await db.commit()
    await db.refresh(order, ["items"])
    enriched = await _enrich(db, [order])
    return enriched[0]


@router.get("/my")
async def my_orders(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Shop sees their own orders."""
    q = (
        select(ShopOrder)
        .options(selectinload(ShopOrder.items))
        .where(ShopOrder.shop_user_id == current_user.id)
        .order_by(ShopOrder.id.desc())
    )
    if date_from:
        q = q.where(func.date(ShopOrder.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(ShopOrder.created_at) <= date_to)
    result = await db.execute(q)
    orders = result.scalars().all()
    return await _enrich(db, list(orders))


@router.get("")
async def all_orders(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    """Admin/Manager sees all shop orders."""
    q = (
        select(ShopOrder)
        .options(selectinload(ShopOrder.items))
        .order_by(ShopOrder.id.desc())
    )
    if date_from:
        q = q.where(func.date(ShopOrder.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(ShopOrder.created_at) <= date_to)
    result = await db.execute(q)
    orders = result.scalars().all()
    return await _enrich(db, list(orders))


@router.get("/driver-assigned")
async def driver_assigned_orders(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Driver sees shop orders assigned to them that are shipped."""
    q = (
        select(ShopOrder)
        .options(selectinload(ShopOrder.items))
        .where(
            ShopOrder.driver_user_id == current_user.id,
            ShopOrder.status == "shipped"
        )
        .order_by(ShopOrder.id.desc())
    )
    if date_from:
        q = q.where(func.date(ShopOrder.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(ShopOrder.created_at) <= date_to)
    result = await db.execute(q)
    orders = result.scalars().unique().all()
    return await _enrich(db, list(orders))


@router.get("/{oid}")
async def get_order(
    oid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get single order details."""
    q = (
        select(ShopOrder)
        .options(selectinload(ShopOrder.items))
        .where(ShopOrder.id == oid)
    )
    result = await db.execute(q)
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    enriched = await _enrich(db, [order])
    return enriched[0]


@router.post("/{oid}/advance")
async def advance_status(
    oid: int,
    data: AdvanceData | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Advance order to the next status."""
    result = await db.execute(
        select(ShopOrder).where(ShopOrder.id == oid).options(selectinload(ShopOrder.items))
    )
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    next_status = STATUS_FLOW.get(order.status)
    if not next_status:
        raise HTTPException(status_code=400, detail=f"Cannot advance from '{order.status}'")

    # Only admin/manager can confirm or ship; shop/driver can close
    if next_status in ("confirmed", "shipped") and current_user.role not in ("admin", "manager"):
        raise HTTPException(status_code=403, detail="Only admin/manager can perform this action")

    if next_status == "shipped":
        if not data or not data.driver_user_id:
            raise HTTPException(status_code=400, detail="driver_user_id is required to ship an order")
        
        driver_user_id = data.driver_user_id
        
        # Get MAIN warehouse
        main_wh = (await db.execute(select(Warehouse).where(Warehouse.type == WarehouseType.MAIN))).scalar_one_or_none()
        if not main_wh:
            raise HTTPException(status_code=400, detail="Main warehouse not found")

        # Get DRIVER warehouse
        driver_wh = (await db.execute(select(Warehouse).where(Warehouse.driver_user_id == driver_user_id))).scalar_one_or_none()
        if not driver_wh:
            driver_user = (await db.execute(select(User).where(User.id == driver_user_id))).scalar_one_or_none()
            if not driver_user:
                raise HTTPException(status_code=400, detail="Driver user not found")
            driver_wh = Warehouse(name=f"Склад — {driver_user.full_name}", type="driver", driver_user_id=driver_user_id)
            db.add(driver_wh)
            await db.flush()

        # Validate stock
        for it in order.items:
            stock_qty = (await db.execute(select(Stock.qty).where(Stock.warehouse_id == main_wh.id, Stock.product_id == it.product_id))).scalar_one_or_none() or 0
            if stock_qty < it.qty:
                prod_name = (await db.execute(select(Product.name).where(Product.id == it.product_id))).scalar_one_or_none() or f"#{it.product_id}"
                raise HTTPException(status_code=400, detail=f"Недостаточно на складе: {prod_name} (есть {stock_qty}, нужно {it.qty})")

        # Create Transfer
        transfer = Transfer(
            from_warehouse_id=main_wh.id,
            to_warehouse_id=driver_wh.id,
            driver_user_id=driver_user_id,
            status=DocumentStatus.DRAFT,
            created_by=current_user.id,
        )
        db.add(transfer)
        await db.flush()

        for it in order.items:
            db.add(TransferItem(transfer_id=transfer.id, product_id=it.product_id, qty=it.qty))
            await inv.decrease_stock(db, warehouse_id=main_wh.id, product_id=it.product_id, qty=it.qty, doc_type="transfer", doc_id=transfer.id, user_id=current_user.id)

        order.driver_user_id = driver_user_id

    order.status = next_status
    await db.commit()
    return {"ok": True, "new_status": next_status}

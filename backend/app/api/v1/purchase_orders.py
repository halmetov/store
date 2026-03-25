from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.constants import DocumentStatus
from app.core.deps import get_current_user, get_db, require_admin_or_manager
from app.models.product import Product
from app.models.purchase_order import PurchaseOrder, PurchaseOrderItem
from app.models.payment import Payment
from app.models.supplier import Supplier
from app.models.user import User
from app.schemas.purchase_order import PurchaseOrderCreate, PurchaseOrderOut

router = APIRouter(prefix="/purchase-orders", tags=["purchase-orders"])


async def _enrich_order(db: AsyncSession, order: PurchaseOrder, supplier_name: str | None = None) -> dict:
    """Build order dict with product names resolved."""
    # Collect product IDs
    pids = [it.product_id for it in order.items]
    product_names: dict[int, str] = {}
    if pids:
        result = await db.execute(select(Product.id, Product.name).where(Product.id.in_(pids)))
        product_names = {pid: pname for pid, pname in result.all()}

    items = []
    for it in order.items:
        items.append({
            "id": it.id,
            "product_id": it.product_id,
            "product_name": product_names.get(it.product_id, ""),
            "qty": it.qty,
            "price": it.price,
            "total": it.total,
        })
    return {
        "id": order.id,
        "supplier_id": order.supplier_id,
        "supplier_name": supplier_name,
        "status": order.status,
        "total": order.total,
        "paid_total": order.paid_total,
        "debt_total": order.debt_total,
        "payment_status": order.payment_status,
        "note": order.note,
        "created_by": order.created_by,
        "created_at": order.created_at,
        "items": items,
    }


@router.get("", response_model=list[PurchaseOrderOut])
async def list_orders(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db), 
    _=Depends(require_admin_or_manager)
):
    q = (
        select(PurchaseOrder, Supplier.name)
        .join(Supplier, Supplier.id == PurchaseOrder.supplier_id, isouter=True)
        .options(selectinload(PurchaseOrder.items))
        .order_by(PurchaseOrder.id.desc())
    )
    if date_from:
        q = q.where(func.date(PurchaseOrder.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(PurchaseOrder.created_at) <= date_to)
    result = await db.execute(q)
    out = []
    for o, sn in result.all():
        out.append(await _enrich_order(db, o, sn))
    return out


@router.get("/{oid}", response_model=PurchaseOrderOut)
async def get_order(
    oid: int, db: AsyncSession = Depends(get_db), _=Depends(require_admin_or_manager)
):
    q = (
        select(PurchaseOrder, Supplier.name)
        .join(Supplier, Supplier.id == PurchaseOrder.supplier_id, isouter=True)
        .options(selectinload(PurchaseOrder.items))
        .where(PurchaseOrder.id == oid)
    )
    result = await db.execute(q)
    row = result.one_or_none()
    if not row:
        raise HTTPException(status_code=404, detail="Not found")
    return await _enrich_order(db, row[0], row[1])


@router.post("", response_model=PurchaseOrderOut, status_code=201)
async def create_order(
    data: PurchaseOrderCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    total = Decimal("0")
    order = PurchaseOrder(
        supplier_id=data.supplier_id,
        status=DocumentStatus.DRAFT,
        created_by=current_user.id,
        note=data.note,
    )
    db.add(order)
    await db.flush()

    for it in data.items:
        item_total = it.qty * it.price
        total += item_total
        item = PurchaseOrderItem(
            order_id=order.id,
            product_id=it.product_id,
            qty=it.qty,
            price=it.price,
            total=item_total,
        )
        db.add(item)

    order.total = total
    order.debt_total = total
    await db.commit()
    await db.refresh(order, ["items"])
    return await _enrich_order(db, order)


@router.post("/{oid}/pay")
async def pay_order(
    oid: int,
    method: str,
    amount: Decimal,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    result = await db.execute(
        select(PurchaseOrder).where(PurchaseOrder.id == oid)
    )
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Not found")

    payment = Payment(
        entity_type="purchase_order",
        entity_id=oid,
        method=method,
        amount=amount,
        created_by=current_user.id,
    )
    db.add(payment)
    order.paid_total += amount
    order.debt_total = max(order.total - order.paid_total, Decimal("0"))
    if order.debt_total == 0:
        order.payment_status = "paid_full"
    else:
        order.payment_status = "paid_partial"
    await db.commit()
    return {"ok": True, "paid_total": str(order.paid_total), "debt_total": str(order.debt_total)}


@router.post("/{oid}/cancel")
async def cancel_order(
    oid: int,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    result = await db.execute(
        select(PurchaseOrder).where(PurchaseOrder.id == oid)
    )
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Not found")
    order.status = DocumentStatus.CANCELLED
    await db.commit()
    return {"ok": True}

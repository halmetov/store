from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.constants import DocumentStatus, WarehouseType
from app.core.deps import get_current_user, get_db, require_admin_or_manager
from app.models.receipt import Receipt, ReceiptItem
from app.models.product import Product
from app.models.purchase_order import PurchaseOrder
from app.models.supplier import Supplier
from app.models.payment import Payment
from app.models.user import User
from app.models.warehouse import Warehouse
from app.schemas.receipt import ReceiptCreate, ReceiptOut
from app.services.documents import confirm_receipt as svc_confirm
from app.services.documents import cancel_receipt as svc_cancel
from app.utils.validators import DocumentStatusError, InsufficientStockError

router = APIRouter(prefix="/receipts", tags=["receipts"])


class ConfirmPayment(BaseModel):
    paid_cash: Decimal = Decimal("0")
    paid_kaspi: Decimal = Decimal("0")
    paid_off_cash: Decimal = Decimal("0")  # paid outside of cashbox
    # Legacy fields for backward compat
    paid_amount: Decimal | None = None
    payment_method: str | None = None


async def _get_main_warehouse(db: AsyncSession) -> Warehouse:
    result = await db.execute(
        select(Warehouse).where(Warehouse.type == WarehouseType.MAIN)
    )
    wh = result.scalar_one_or_none()
    if not wh:
        raise HTTPException(status_code=400, detail="Main warehouse not found")
    return wh


@router.get("", response_model=list[ReceiptOut])
async def list_receipts(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db), 
    _=Depends(require_admin_or_manager)
):
    q = (
        select(Receipt, Supplier.name.label("s_name"))
        .join(Supplier, Supplier.id == Receipt.supplier_id, isouter=True)
        .options(selectinload(Receipt.items))
        .order_by(Receipt.id.desc())
    )
    if date_from:
        q = q.where(func.date(Receipt.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(Receipt.created_at) <= date_to)
    result = await db.execute(q)
    out = []
    for receipt, s_name in result.all():
        # Resolve product names
        pids = [it.product_id for it in receipt.items]
        product_names: dict[int, str] = {}
        if pids:
            pq = await db.execute(
                select(Product.id, Product.name).where(Product.id.in_(pids))
            )
            product_names = {pid: pname for pid, pname in pq.all()}

        items = []
        for it in receipt.items:
            items.append({
                "id": it.id,
                "product_id": it.product_id,
                "product_name": product_names.get(it.product_id, ""),
                "qty": it.qty,
                "price": it.price,
                "total": it.total,
            })
        out.append({
            "id": receipt.id,
            "supplier_id": receipt.supplier_id,
            "supplier_name": receipt.supplier_name or s_name,
            "purchase_order_id": receipt.purchase_order_id,
            "warehouse_id": receipt.warehouse_id,
            "status": receipt.status,
            "total": receipt.total,
            "created_by": receipt.created_by,
            "created_at": receipt.created_at,
            "items": items,
        })
    return out


@router.post("", response_model=ReceiptOut, status_code=201)
async def create_receipt(
    data: ReceiptCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    # Auto-detect main warehouse if not provided
    warehouse_id = data.warehouse_id
    if not warehouse_id:
        wh = await _get_main_warehouse(db)
        warehouse_id = wh.id

    receipt = Receipt(
        supplier_id=data.supplier_id,
        supplier_name=data.supplier_name,
        purchase_order_id=data.purchase_order_id,
        warehouse_id=warehouse_id,
        status=DocumentStatus.DRAFT,
        created_by=current_user.id,
    )
    db.add(receipt)
    await db.flush()

    total = Decimal("0")
    for it in data.items:
        item_total = it.qty * it.price
        total += item_total
        item = ReceiptItem(
            receipt_id=receipt.id,
            product_id=it.product_id,
            qty=it.qty,
            price=it.price,
            total=item_total,
        )
        db.add(item)

    receipt.total = total
    await db.commit()
    await db.refresh(receipt, ["items"])
    return receipt


@router.post("/{rid}/confirm")
async def confirm_receipt(
    rid: int,
    payment: ConfirmPayment | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    try:
        receipt = await svc_confirm(db, rid, current_user.id)

        # Support both new split format and legacy format
        if payment and payment.paid_amount is not None:
            paid_cash = payment.paid_amount if (payment.payment_method or "cash") == "cash" else Decimal("0")
            paid_kaspi = payment.paid_amount if payment.payment_method == "kaspi" else Decimal("0")
            paid_off_cash = Decimal("0")
        else:
            paid_cash = payment.paid_cash if payment else Decimal("0")
            paid_kaspi = payment.paid_kaspi if payment else Decimal("0")
            paid_off_cash = payment.paid_off_cash if payment else Decimal("0")

        # Validate cashbox has enough funds for cash/kaspi payments
        if paid_cash > 0 or paid_kaspi > 0:
            from app.services import reports as rpt
            cashbox = await rpt.cashbox_report(db)
            if paid_cash > 0 and float(paid_cash) > cashbox["balance_cash"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"Недостаточно наличных в кассе. Доступно: {cashbox['balance_cash']:.0f} ₸",
                )
            if paid_kaspi > 0 and float(paid_kaspi) > cashbox["balance_kaspi"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"Недостаточно средств Kaspi в кассе. Доступно: {cashbox['balance_kaspi']:.0f} ₸",
                )

        total_paid = paid_cash + paid_kaspi + paid_off_cash
        debt = receipt.total - total_paid

        # Record cash payment (goes through cashbox)
        if paid_cash > 0:
            db.add(Payment(
                entity_type="receipt",
                entity_id=rid,
                method="cash",
                amount=paid_cash,
                created_by=current_user.id,
            ))

        # Record kaspi payment (goes through cashbox)
        if paid_kaspi > 0:
            db.add(Payment(
                entity_type="receipt",
                entity_id=rid,
                method="kaspi",
                amount=paid_kaspi,
                created_by=current_user.id,
            ))

        # Record off-cash payment (does NOT affect cashbox)
        if paid_off_cash > 0:
            db.add(Payment(
                entity_type="receipt",
                entity_id=rid,
                method="off_cash",
                amount=paid_off_cash,
                created_by=current_user.id,
            ))

        # Auto-create supplier if new name and there is debt
        if not receipt.supplier_id and receipt.supplier_name and debt > 0:
            new_supplier = Supplier(name=receipt.supplier_name, debt=Decimal("0"))
            db.add(new_supplier)
            await db.flush()
            receipt.supplier_id = new_supplier.id

        # Update supplier debt
        if receipt.supplier_id and debt > 0:
            result = await db.execute(
                select(Supplier).where(Supplier.id == receipt.supplier_id)
            )
            supplier = result.scalar_one_or_none()
            if supplier:
                supplier.debt += debt

        # Update linked purchase order
        if receipt.purchase_order_id:
            result = await db.execute(
                select(PurchaseOrder).where(PurchaseOrder.id == receipt.purchase_order_id)
            )
            order = result.scalar_one_or_none()
            if order:
                order.paid_total += total_paid
                order.debt_total += debt
                if order.debt_total <= 0:
                    order.payment_status = "paid_full"
                elif order.paid_total > 0:
                    order.payment_status = "paid_partial"
                order.status = DocumentStatus.RECEIVED

        await db.commit()
        return {"ok": True, "total": str(receipt.total), "paid": str(total_paid), "debt": str(debt)}
    except (DocumentStatusError, Exception) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{rid}/cancel")
async def cancel_receipt(
    rid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    try:
        await svc_cancel(db, rid, current_user.id)
        await db.commit()
        return {"ok": True}
    except (DocumentStatusError, InsufficientStockError) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/from-order/{order_id}", response_model=ReceiptOut, status_code=201)
async def create_from_order(
    order_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    """Create a receipt from a purchase order, copying all items."""
    result = await db.execute(
        select(PurchaseOrder)
        .options(selectinload(PurchaseOrder.items))
        .where(PurchaseOrder.id == order_id)
    )
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    wh = await _get_main_warehouse(db)

    receipt = Receipt(
        supplier_id=order.supplier_id,
        purchase_order_id=order.id,
        warehouse_id=wh.id,
        status=DocumentStatus.DRAFT,
        created_by=current_user.id,
    )
    db.add(receipt)
    await db.flush()

    total = Decimal("0")
    for oi in order.items:
        item_total = oi.qty * oi.price
        total += item_total
        item = ReceiptItem(
            receipt_id=receipt.id,
            product_id=oi.product_id,
            qty=oi.qty,
            price=oi.price,
            total=item_total,
        )
        db.add(item)

    receipt.total = total
    await db.commit()
    await db.refresh(receipt, ["items"])
    return receipt

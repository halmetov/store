from datetime import datetime, timezone, date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.constants import DocumentStatus, WarehouseType
from app.core.deps import get_current_user, get_db, require_admin_or_manager
from app.models.transfer import Transfer, TransferItem
from app.models.product import Product
from app.models.stock import Stock
from app.models.user import User
from app.models.warehouse import Warehouse
from app.schemas.transfer import TransferCreate, TransferOut
from app.services.documents import confirm_transfer as svc_confirm
from app.services.documents import cancel_transfer as svc_cancel
from app.services import inventory as inv
from app.utils.validators import DocumentStatusError, InsufficientStockError

router = APIRouter(prefix="/transfers", tags=["transfers"])


@router.get("", response_model=list[TransferOut])
async def list_transfers(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db), 
    _=Depends(require_admin_or_manager)
):
    q = (
        select(Transfer, User.full_name)
        .outerjoin(User, User.id == Transfer.driver_user_id)
        .options(selectinload(Transfer.items))
        .order_by(Transfer.id.desc())
    )
    if date_from:
        q = q.where(func.date(Transfer.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(Transfer.created_at) <= date_to)
    result = await db.execute(q)
    
    out = []
    for transfer, d_name in result.all():
        pids = [item.product_id for item in transfer.items]
        product_names = {}
        if pids:
            pq = await db.execute(
                select(Product.id, Product.name, Product.unit).where(Product.id.in_(pids))
            )
            product_names = {pid: (pname, punit) for pid, pname, punit in pq.all()}

        out.append({
            "id": transfer.id,
            "from_warehouse_id": transfer.from_warehouse_id,
            "to_warehouse_id": transfer.to_warehouse_id,
            "driver_user_id": transfer.driver_user_id,
            "driver_name": d_name,
            "status": transfer.status,
            "created_by": transfer.created_by,
            "created_at": transfer.created_at,
            "items": [
                {
                    "id": item.id,
                    "product_id": item.product_id,
                    "product_name": product_names.get(item.product_id, ("", ""))[0],
                    "unit": product_names.get(item.product_id, ("", "pcs"))[1],
                    "qty": float(item.qty),
                }
                for item in transfer.items
            ],
        })
    return out


@router.get("/my")
async def my_transfers(
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return all transfers for the current driver (all statuses) with product names."""
    q = (
        select(Transfer, User.full_name)
        .outerjoin(User, User.id == Transfer.driver_user_id)
        .options(selectinload(Transfer.items))
        .where(Transfer.driver_user_id == current_user.id)
        .order_by(Transfer.id.desc())
    )
    if date_from:
        q = q.where(func.date(Transfer.created_at) >= date_from)
    if date_to:
        q = q.where(func.date(Transfer.created_at) <= date_to)
    result = await db.execute(q)
    
    out = []
    for transfer, d_name in result.all():
        pids = [item.product_id for item in transfer.items]
        product_names = {}
        if pids:
            pq = await db.execute(
                select(Product.id, Product.name, Product.unit).where(Product.id.in_(pids))
            )
            product_names = {pid: (pname, punit) for pid, pname, punit in pq.all()}

        out.append({
            "id": transfer.id,
            "from_warehouse_id": transfer.from_warehouse_id,
            "to_warehouse_id": transfer.to_warehouse_id,
            "driver_user_id": transfer.driver_user_id,
            "driver_name": d_name,
            "status": transfer.status,
            "created_by": transfer.created_by,
            "created_at": transfer.created_at,
            "items": [
                {
                    "id": item.id,
                    "product_id": item.product_id,
                    "product_name": product_names.get(item.product_id, ("", ""))[0],
                    "unit": product_names.get(item.product_id, ("", "pcs"))[1],
                    "qty": float(item.qty),
                }
                for item in transfer.items
            ],
        })
    return out


@router.get("/pending", response_model=list[TransferOut])
async def pending_transfers(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return draft/pending transfers assigned to the current driver."""
    q = (
        select(Transfer)
        .options(selectinload(Transfer.items))
        .where(
            Transfer.driver_user_id == current_user.id,
            Transfer.status.in_([DocumentStatus.DRAFT, DocumentStatus.PENDING]),
        )
        .order_by(Transfer.id.desc())
    )
    result = await db.execute(q)
    transfers = result.scalars().unique().all()
    
    out = []
    for transfer in transfers:
        pids = [item.product_id for item in transfer.items]
        product_names = {}
        if pids:
            from app.models.product import Product
            pq = await db.execute(
                select(Product.id, Product.name, Product.unit).where(Product.id.in_(pids))
            )
            product_names = {pid: (pname, punit) for pid, pname, punit in pq.all()}

        out.append({
            "id": transfer.id,
            "from_warehouse_id": transfer.from_warehouse_id,
            "to_warehouse_id": transfer.to_warehouse_id,
            "driver_user_id": transfer.driver_user_id,
            "status": transfer.status,
            "created_by": transfer.created_by,
            "created_at": transfer.created_at,
            "items": [
                {
                    "id": item.id,
                    "product_id": item.product_id,
                    "product_name": product_names.get(item.product_id, ("", ""))[0],
                    "unit": product_names.get(item.product_id, ("", "pcs"))[1],
                    "qty": item.qty,
                }
                for item in transfer.items
            ],
        })
    return out
@router.get("/pending-approval")
async def pending_approval_transfers(
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    """Return transfers awaiting admin approval (status=pending)."""
    q = (
        select(Transfer, User.full_name.label("driver_name"))
        .join(User, User.id == Transfer.driver_user_id)
        .options(selectinload(Transfer.items))
        .where(Transfer.status == DocumentStatus.PENDING)
        .order_by(Transfer.id.desc())
    )
    result = await db.execute(q)
    out = []
    for transfer, driver_name in result.all():
        # Resolve product names
        pids = [item.product_id for item in transfer.items]
        product_names = {}
        if pids:
            pq = await db.execute(
                select(Product.id, Product.name, Product.unit).where(Product.id.in_(pids))
            )
            product_names = {pid: (pname, punit) for pid, pname, punit in pq.all()}

        out.append({
            "id": transfer.id,
            "from_warehouse_id": transfer.from_warehouse_id,
            "to_warehouse_id": transfer.to_warehouse_id,
            "driver_user_id": transfer.driver_user_id,
            "driver_name": driver_name,
            "status": transfer.status,
            "created_by": transfer.created_by,
            "created_at": transfer.created_at,
            "items": [
                {
                    "id": item.id,
                    "product_id": item.product_id,
                    "product_name": product_names.get(item.product_id, ("", ""))[0],
                    "unit": product_names.get(item.product_id, ("", "pcs"))[1],
                    "qty": float(item.qty),
                }
                for item in transfer.items
            ],
        })
    return out


@router.post("/{tid}/accept")
async def accept_transfer(
    tid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Driver accepts a pending transfer — triggers confirm (stock move)."""
    result = await db.execute(
        select(Transfer).where(Transfer.id == tid)
    )
    transfer = result.scalar_one_or_none()
    if not transfer:
        raise HTTPException(status_code=404, detail="Transfer not found")
    if transfer.driver_user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not your transfer")
    if transfer.status != DocumentStatus.DRAFT:
        raise HTTPException(status_code=400, detail="Transfer is not pending")
    try:
        await svc_confirm(db, tid, current_user.id)
        await db.commit()
        return {"ok": True}
    except (DocumentStatusError, InsufficientStockError) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


@router.post("", response_model=TransferOut, status_code=201)
async def create_transfer(
    data: TransferCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Create a transfer. 
    - Admin/Manager: creates with status=draft, stock deducted immediately
    - Driver: creates with status=pending, stock NOT deducted (needs admin approval)
    """
    is_driver = current_user.role == "driver"

    # Get MAIN warehouse
    main_result = await db.execute(
        select(Warehouse).where(Warehouse.type == WarehouseType.MAIN)
    )
    main_wh = main_result.scalar_one_or_none()
    if not main_wh:
        raise HTTPException(status_code=400, detail="Main warehouse not found")

    # Determine driver_user_id
    driver_user_id = current_user.id if is_driver else data.driver_user_id

    # Get DRIVER warehouse — auto-create if missing
    driver_result = await db.execute(
        select(Warehouse).where(Warehouse.driver_user_id == driver_user_id)
    )
    driver_wh = driver_result.scalar_one_or_none()
    if not driver_wh:
        # Look up driver name
        user_result = await db.execute(
            select(User).where(User.id == driver_user_id)
        )
        driver_user = user_result.scalar_one_or_none()
        if not driver_user:
            raise HTTPException(status_code=400, detail="Driver user not found")
        driver_wh = Warehouse(
            name=f"Склад — {driver_user.full_name}",
            type="driver",
            driver_user_id=driver_user_id,
        )
        db.add(driver_wh)
        await db.flush()

    # Validate stock availability
    for it in data.items:
        stock_result = await db.execute(
            select(Stock.qty).where(
                Stock.warehouse_id == main_wh.id,
                Stock.product_id == it.product_id
            )
        )
        stock_qty = stock_result.scalar_one_or_none() or 0
        if stock_qty < it.qty:
            # Get product name for error message
            prod_result = await db.execute(
                select(Product.name).where(Product.id == it.product_id)
            )
            prod_name = prod_result.scalar_one_or_none() or f"#{it.product_id}"
            raise HTTPException(
                status_code=400,
                detail=f"Недостаточно на складе: {prod_name} (есть {stock_qty}, нужно {it.qty})"
            )

    initial_status = DocumentStatus.PENDING if is_driver else DocumentStatus.DRAFT

    transfer = Transfer(
        from_warehouse_id=main_wh.id,
        to_warehouse_id=driver_wh.id,
        driver_user_id=driver_user_id,
        status=initial_status,
        created_by=current_user.id,
    )
    db.add(transfer)
    await db.flush()

    for it in data.items:
        item = TransferItem(
            transfer_id=transfer.id, product_id=it.product_id, qty=it.qty
        )
        db.add(item)

    await db.flush()

    # Only deduct stock from main warehouse if admin/manager created it
    if not is_driver:
        for it in data.items:
            await inv.decrease_stock(
                db,
                warehouse_id=main_wh.id,
                product_id=it.product_id,
                qty=it.qty,
                doc_type="transfer",
                doc_id=transfer.id,
                user_id=current_user.id,
            )

    await db.commit()
    await db.refresh(transfer, ["items"])
    return transfer


@router.post("/{tid}/approve")
async def approve_transfer(
    tid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    """Admin approves a pending driver transfer — deduct stock and set to draft, then confirm."""
    result = await db.execute(
        select(Transfer).options(selectinload(Transfer.items)).where(Transfer.id == tid)
    )
    transfer = result.scalar_one_or_none()
    if not transfer:
        raise HTTPException(status_code=404, detail="Transfer not found")
    if transfer.status != DocumentStatus.PENDING:
        raise HTTPException(status_code=400, detail="Transfer is not pending")

    # Deduct stock from main warehouse
    for item in transfer.items:
        await inv.decrease_stock(
            db,
            warehouse_id=transfer.from_warehouse_id,
            product_id=item.product_id,
            qty=item.qty,
            doc_type="transfer",
            doc_id=transfer.id,
            user_id=current_user.id,
        )

    # Set to draft first (so confirm_transfer works)
    transfer.status = DocumentStatus.DRAFT
    transfer.confirmed_by = current_user.id
    transfer.confirmed_at = datetime.now(timezone.utc)
    await db.flush()

    # Now confirm (moves stock to driver warehouse)
    try:
        await svc_confirm(db, tid, current_user.id)
        await db.commit()
        return {"ok": True}
    except (DocumentStatusError, InsufficientStockError) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{tid}/reject")
async def reject_transfer(
    tid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    """Admin rejects a pending driver transfer."""
    result = await db.execute(
        select(Transfer).where(Transfer.id == tid)
    )
    transfer = result.scalar_one_or_none()
    if not transfer:
        raise HTTPException(status_code=404, detail="Transfer not found")
    if transfer.status != DocumentStatus.PENDING:
        raise HTTPException(status_code=400, detail="Transfer is not pending")

    transfer.status = DocumentStatus.CANCELLED
    transfer.confirmed_by = current_user.id
    transfer.confirmed_at = datetime.now(timezone.utc)
    await db.commit()
    return {"ok": True}


@router.post("/{tid}/confirm")
async def confirm_transfer(
    tid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    try:
        await svc_confirm(db, tid, current_user.id)
        await db.commit()
        return {"ok": True}
    except (DocumentStatusError, InsufficientStockError) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/{tid}/cancel")
async def cancel_transfer(
    tid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_or_manager),
):
    try:
        await svc_cancel(db, tid, current_user.id)
        await db.commit()
        return {"ok": True}
    except (DocumentStatusError, InsufficientStockError) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))

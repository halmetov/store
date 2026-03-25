from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.constants import DocumentStatus, WarehouseType
from app.core.deps import get_current_user, get_db
from app.models.return_doc import Return, ReturnItem
from app.models.user import User
from app.models.warehouse import Warehouse
from app.schemas.return_doc import ReturnCreate, ReturnOut
from app.services.documents import confirm_return as svc_confirm
from app.utils.validators import DocumentStatusError, InsufficientStockError

router = APIRouter(prefix="/returns", tags=["returns"])


@router.get("", response_model=list[ReturnOut])
async def list_returns(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = select(Return).options(selectinload(Return.items)).order_by(Return.id.desc())
    if current_user.role == "driver":
        q = q.where(Return.driver_user_id == current_user.id)
    result = await db.execute(q)
    return result.scalars().all()


@router.post("", response_model=ReturnOut, status_code=201)
async def create_return(
    data: ReturnCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Get driver warehouse
    driver_result = await db.execute(
        select(Warehouse).where(Warehouse.driver_user_id == current_user.id)
    )
    driver_wh = driver_result.scalar_one_or_none()
    if not driver_wh:
        raise HTTPException(status_code=400, detail="Driver warehouse not found")

    # Get main warehouse
    main_result = await db.execute(
        select(Warehouse).where(Warehouse.type == WarehouseType.MAIN)
    )
    main_wh = main_result.scalar_one_or_none()
    if not main_wh:
        raise HTTPException(status_code=400, detail="Main warehouse not found")

    ret = Return(
        from_warehouse_id=driver_wh.id,
        to_warehouse_id=main_wh.id,
        driver_user_id=current_user.id,
        status=DocumentStatus.DRAFT,
    )
    db.add(ret)
    await db.flush()

    for it in data.items:
        item = ReturnItem(return_id=ret.id, product_id=it.product_id, qty=it.qty)
        db.add(item)

    await db.commit()
    await db.refresh(ret, ["items"])
    return ret


@router.post("/{rid}/confirm")
async def confirm_return(
    rid: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        await svc_confirm(db, rid, current_user.id)
        await db.commit()
        return {"ok": True}
    except (DocumentStatusError, InsufficientStockError) as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))

from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db, require_admin_or_manager
from app.models.payment import Payment
from app.models.supplier import Supplier
from app.schemas.supplier import SupplierCreate, SupplierOut, SupplierUpdate

router = APIRouter(prefix="/suppliers", tags=["suppliers"])


class PayDebtIn(BaseModel):
    cash_amount: Decimal = Decimal("0")
    kaspi_amount: Decimal = Decimal("0")


@router.get("", response_model=list[SupplierOut])
async def list_suppliers(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Supplier).where(Supplier.is_active == True).order_by(Supplier.name)
    )
    return result.scalars().all()


@router.post("", response_model=SupplierOut, status_code=201)
async def create_supplier(
    data: SupplierCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    s = Supplier(**data.model_dump())
    db.add(s)
    await db.commit()
    await db.refresh(s)
    return s


@router.put("/{sid}", response_model=SupplierOut)
async def update_supplier(
    sid: int,
    data: SupplierUpdate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    result = await db.execute(select(Supplier).where(Supplier.id == sid))
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Supplier not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    await db.commit()
    await db.refresh(s)
    return s


@router.delete("/{sid}")
async def delete_supplier(
    sid: int,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    result = await db.execute(select(Supplier).where(Supplier.id == sid))
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Supplier not found")
    s.is_active = False
    await db.commit()
    return {"ok": True}


@router.post("/{sid}/pay-debt")
async def pay_supplier_debt(
    sid: int,
    data: PayDebtIn,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_admin_or_manager),
):
    """Pay off supplier debt (partially or fully)."""
    result = await db.execute(select(Supplier).where(Supplier.id == sid))
    s = result.scalar_one_or_none()
    if not s:
        raise HTTPException(status_code=404, detail="Supplier not found")
        
    total_payment = data.cash_amount + data.kaspi_amount
    if total_payment <= 0:
        raise HTTPException(status_code=400, detail="Amount must be > 0")
    if total_payment > s.debt:
        raise HTTPException(status_code=400, detail="Amount exceeds debt")

    s.debt -= total_payment

    if data.cash_amount > 0:
        db.add(Payment(
            entity_type="supplier_debt",
            entity_id=sid,
            method="cash",
            amount=data.cash_amount,
            created_by=current_user.id,
        ))
    if data.kaspi_amount > 0:
        db.add(Payment(
            entity_type="supplier_debt",
            entity_id=sid,
            method="kaspi",
            amount=data.kaspi_amount,
            created_by=current_user.id,
        ))
        
    await db.commit()
    return {"ok": True, "remaining_debt": str(s.debt)}

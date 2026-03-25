from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_db, require_admin_or_manager
from app.models.counterparty import Counterparty
from app.models.payment import Payment
from app.schemas.counterparty import CounterpartyCreate, CounterpartyOut, CounterpartyUpdate, DebtPayment
from app.models.user import User

router = APIRouter(prefix="/counterparties", tags=["counterparties"])

@router.get("", response_model=list[CounterpartyOut])
async def list_counterparties(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Counterparty).order_by(Counterparty.name))
    return result.scalars().all()

@router.post("", response_model=CounterpartyOut, status_code=201)
async def create_counterparty(
    data: CounterpartyCreate, 
    db: AsyncSession = Depends(get_db), 
    _=Depends(require_admin_or_manager)
):
    cp = Counterparty(**data.model_dump())
    db.add(cp)
    await db.commit()
    await db.refresh(cp)
    return cp

@router.put("/{cid}", response_model=CounterpartyOut)
async def update_counterparty(
    cid: int, 
    data: CounterpartyUpdate, 
    db: AsyncSession = Depends(get_db), 
    _=Depends(require_admin_or_manager)
):
    cp = await db.get(Counterparty, cid)
    if not cp:
        raise HTTPException(status_code=404, detail="Counterparty not found")
    
    update_data = data.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(cp, k, v)
        
    await db.commit()
    await db.refresh(cp)
    return cp

@router.post("/{cid}/pay-debt")
async def pay_debt(
    cid: int, 
    payment: DebtPayment, 
    db: AsyncSession = Depends(get_db), 
    current_user: User = Depends(require_admin_or_manager)
):
    cp = await db.get(Counterparty, cid)
    if not cp:
        raise HTTPException(status_code=404, detail="Counterparty not found")
        
    total_paid = payment.cash_amount + payment.kaspi_amount
    if total_paid <= 0:
        raise HTTPException(status_code=400, detail="Amount must be > 0")
        
    if payment.cash_amount > 0:
        p_cash = Payment(
            entity_type="counterparty_debt",
            entity_id=cid,
            method="cash",
            amount=payment.cash_amount,
            created_by=current_user.id
        )
        db.add(p_cash)
        
    if payment.kaspi_amount > 0:
        p_kaspi = Payment(
            entity_type="counterparty_debt",
            entity_id=cid,
            method="kaspi",
            amount=payment.kaspi_amount,
            created_by=current_user.id
        )
        db.add(p_kaspi)
        
    cp.debt -= total_paid
    await db.commit()
    
    return {"ok": True, "remaining_debt": str(cp.debt)}

@router.delete("/{cid}")
async def delete_counterparty(
    cid: int, 
    db: AsyncSession = Depends(get_db), 
    _=Depends(require_admin_or_manager)
):
    cp = await db.get(Counterparty, cid)
    if not cp:
        raise HTTPException(status_code=404, detail="Counterparty not found")
        
    await db.delete(cp)
    await db.commit()
    return {"ok": True}

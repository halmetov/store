from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_user, get_db, require_admin_or_manager
from app.core.security import hash_password
from app.models.customer import Customer
from app.models.payment import Payment
from app.models.user import User
from app.schemas.customer import CustomerCreate, CustomerOut, CustomerUpdate
from sqlalchemy import func

router = APIRouter(prefix="/customers", tags=["customers"])


@router.get("/payment-history")
async def payment_history(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get debt payment history, filtered to current driver if driver role."""
    q = (
        select(Payment, Customer.name.label("customer_name"))
        .join(Customer, Customer.id == Payment.entity_id, isouter=True)
        .where(Payment.entity_type == "customer_debt")
        .order_by(Payment.id.desc())
        .limit(100)
    )
    if current_user.role == "driver":
        q = q.where(Payment.created_by == current_user.id)

    result = await db.execute(q)
    return [
        {
            "id": p.id,
            "customer_name": cname or "—",
            "amount": float(p.amount),
            "method": p.method,
            "comment": p.comment,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        }
        for p, cname in result.all()
    ]


@router.get("", response_model=list[CustomerOut])
async def list_customers(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Customer, User.phone.label("login"))
        .outerjoin(User, Customer.user_id == User.id)
        .where(Customer.is_active == True)
        .order_by(Customer.name)
    )
    items = []
    for c, login in result.all():
        row_dict = {k: getattr(c, k) for k in c.__mapper__.columns.keys()}
        row_dict["login"] = login
        items.append(row_dict)
    return items


@router.get("/me", response_model=CustomerOut)
async def get_my_customer(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get the customer record associated with the currently logged in user (e.g. shop)."""
    result = await db.execute(select(Customer).where(Customer.user_id == current_user.id))
    c = result.scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Customer record not found for this user")
    return c


@router.post("", response_model=CustomerOut, status_code=201)
async def create_customer(
    data: CustomerCreate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    # Optional login/password for creating a shop user
    user_id = None
    if data.login and data.password:
        # Check if login already exists
        exist_u = await db.execute(select(User).where(User.phone == data.login))
        if exist_u.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="User with this login (phone) already exists")

        new_user = User(
            full_name=data.name,
            phone=data.login,
            role="shop",
            password_hash=hash_password(data.password),
        )
        db.add(new_user)
        await db.flush()  # To get new_user.id
        user_id = new_user.id

    c = Customer(
        name=data.name,
        phone=data.phone,
        address=data.address,
        user_id=user_id,
    )
    db.add(c)
    await db.commit()
    await db.refresh(c)
    return c


@router.put("/{cid}", response_model=CustomerOut)
async def update_customer(
    cid: int,
    data: CustomerUpdate,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    result = await db.execute(select(Customer).where(Customer.id == cid))
    c = result.scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    update_data = data.model_dump(exclude_unset=True)
    login = update_data.pop("login", None)
    password = update_data.pop("password", None)

    if login or password:
        if c.user_id:
            res_u = await db.execute(select(User).where(User.id == c.user_id))
            u = res_u.scalar_one_or_none()
            if u:
                if login:
                    u.phone = login
                if password:
                    u.password_hash = hash_password(password)
        else:
            if login and password:
                new_user = User(
                    full_name=update_data.get("name", c.name),
                    phone=login,
                    role="shop",
                    password_hash=hash_password(password),
                )
                db.add(new_user)
                await db.flush()
                c.user_id = new_user.id

    for k, v in update_data.items():
        setattr(c, k, v)
        
    await db.commit()
    await db.refresh(c)
    
    out_login = login
    if not out_login and c.user_id:
         res_u = await db.execute(select(User.phone).where(User.id == c.user_id))
         out_login = res_u.scalar_one_or_none()
         
    row_dict = {k: getattr(c, k) for k in c.__mapper__.columns.keys()}
    row_dict["login"] = out_login
    return row_dict


@router.delete("/{cid}")
async def delete_customer(
    cid: int,
    db: AsyncSession = Depends(get_db),
    _=Depends(require_admin_or_manager),
):
    result = await db.execute(select(Customer).where(Customer.id == cid))
    c = result.scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Customer not found")
    c.is_active = False
    await db.commit()
    return {"ok": True}


class DebtPayment(BaseModel):
    cash_amount: Decimal = Decimal("0")
    kaspi_amount: Decimal = Decimal("0")


@router.post("/{cid}/pay-debt")
async def pay_customer_debt(
    cid: int,
    data: DebtPayment,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(select(Customer).where(Customer.id == cid))
    c = result.scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Customer not found")
    
    total_payment = data.cash_amount + data.kaspi_amount
    if total_payment <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")
    if total_payment > c.debt:
        raise HTTPException(status_code=400, detail="Amount exceeds debt")

    c.debt -= total_payment
    
    if data.cash_amount > 0:
        db.add(Payment(
            entity_type="customer_debt",
            entity_id=cid,
            method="cash",
            amount=data.cash_amount,
            created_by=current_user.id,
        ))
    if data.kaspi_amount > 0:
        db.add(Payment(
            entity_type="customer_debt",
            entity_id=cid,
            method="kaspi",
            amount=data.kaspi_amount,
            created_by=current_user.id,
        ))
        
    await db.commit()
    await db.refresh(c)
    return {"ok": True, "new_debt": str(c.debt)}

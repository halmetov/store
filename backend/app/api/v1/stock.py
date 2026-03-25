from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import WarehouseType
from app.core.deps import get_current_user, get_db
from app.models.product import Product
from app.models.category import Category
from app.models.stock import Stock
from app.models.user import User
from app.models.warehouse import Warehouse
from app.schemas.stock import StockOut

router = APIRouter(prefix="/stock", tags=["stock"])


async def _get_stock_list(
    db: AsyncSession, warehouse_id: int, search: str | None = None
) -> list[StockOut]:
    q = (
        select(Stock, Product.name, Product.unit, Product.sale_price, Category.name.label("cat_name"))
        .join(Product, Product.id == Stock.product_id)
        .join(Category, Category.id == Product.category_id, isouter=True)
        .where(Stock.warehouse_id == warehouse_id, Stock.qty > 0)
    )
    if search:
        q = q.where(Product.name.ilike(f"%{search}%"))
    q = q.order_by(Product.name)
    result = await db.execute(q)
    out = []
    for stock, p_name, p_unit, p_price, cat_name in result.all():
        out.append(
            StockOut(
                warehouse_id=stock.warehouse_id,
                product_id=stock.product_id,
                product_name=p_name,
                category_name=cat_name,
                unit=p_unit,
                sale_price=p_price,
                qty=stock.qty,
            )
        )
    return out


async def _main_stock_handler(
    search: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Warehouse).where(Warehouse.type == WarehouseType.MAIN)
    )
    wh = result.scalar_one_or_none()
    if not wh:
        return []
    return await _get_stock_list(db, wh.id, search)


@router.get("", response_model=list[StockOut])
async def stock_list(
    search: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await _main_stock_handler(search, db, current_user)


@router.get("/main", response_model=list[StockOut])
async def main_stock(
    search: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await _main_stock_handler(search, db, current_user)


@router.get("/my", response_model=list[StockOut])
async def my_stock(
    search: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Warehouse).where(Warehouse.driver_user_id == current_user.id)
    )
    wh = result.scalar_one_or_none()
    if not wh:
        return []
    return await _get_stock_list(db, wh.id, search)

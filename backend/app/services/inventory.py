from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.constants import DocType
from app.models.movement import StockMovement
from app.models.product import Product
from app.models.stock import Stock
from app.models.stock_batch import StockBatch
from app.utils.validators import (
    InsufficientStockError,
    QtyValidationError,
    validate_qty_by_unit,
)


async def get_stock(db: AsyncSession, warehouse_id: int, product_id: int) -> Decimal:
    result = await db.execute(
        select(Stock).where(
            Stock.warehouse_id == warehouse_id, Stock.product_id == product_id
        )
    )
    stock = result.scalar_one_or_none()
    return stock.qty if stock else Decimal("0")


async def get_or_create_stock(
    db: AsyncSession, warehouse_id: int, product_id: int
) -> Stock:
    result = await db.execute(
        select(Stock).where(
            Stock.warehouse_id == warehouse_id, Stock.product_id == product_id
        )
    )
    stock = result.scalar_one_or_none()
    if not stock:
        stock = Stock(warehouse_id=warehouse_id, product_id=product_id, qty=Decimal("0"))
        db.add(stock)
        await db.flush()
    return stock


async def validate_product_qty(db: AsyncSession, product_id: int, qty: Decimal) -> None:
    result = await db.execute(select(Product).where(Product.id == product_id))
    product = result.scalar_one_or_none()
    if not product:
        raise QtyValidationError(f"Product {product_id} not found")
    validate_qty_by_unit(product.unit, qty)


# ── FIFO batch helpers ──────────────────────────────────────────────

async def add_batch(
    db: AsyncSession,
    warehouse_id: int,
    product_id: int,
    qty: Decimal,
    purchase_price: Decimal,
) -> None:
    """Add a FIFO batch (used on receipt)."""
    batch = StockBatch(
        warehouse_id=warehouse_id,
        product_id=product_id,
        purchase_price=purchase_price,
        qty=qty,
    )
    db.add(batch)


async def consume_batches_fifo(
    db: AsyncSession,
    warehouse_id: int,
    product_id: int,
    qty: Decimal,
) -> list[tuple[Decimal, Decimal]]:
    """Consume qty using FIFO ordering. Returns list of (consumed_qty, purchase_price)."""
    result = await db.execute(
        select(StockBatch)
        .where(
            StockBatch.warehouse_id == warehouse_id,
            StockBatch.product_id == product_id,
            StockBatch.qty > 0,
        )
        .order_by(StockBatch.created_at.asc(), StockBatch.id.asc())
    )
    batches = result.scalars().all()

    remaining = qty
    consumed: list[tuple[Decimal, Decimal]] = []

    for batch in batches:
        if remaining <= 0:
            break
        take = min(batch.qty, remaining)
        batch.qty -= take
        remaining -= take
        consumed.append((take, batch.purchase_price))

    # If batches didn't cover all qty, that's OK — old stock without batches
    return consumed


async def move_batches_fifo(
    db: AsyncSession,
    from_warehouse_id: int,
    to_warehouse_id: int,
    product_id: int,
    qty: Decimal,
) -> None:
    """Move qty of batches from one warehouse to another using FIFO."""
    result = await db.execute(
        select(StockBatch)
        .where(
            StockBatch.warehouse_id == from_warehouse_id,
            StockBatch.product_id == product_id,
            StockBatch.qty > 0,
        )
        .order_by(StockBatch.created_at.asc(), StockBatch.id.asc())
    )
    batches = result.scalars().all()

    remaining = qty
    for batch in batches:
        if remaining <= 0:
            break
        take = min(batch.qty, remaining)
        batch.qty -= take
        remaining -= take

        # Add batch in destination warehouse
        new_batch = StockBatch(
            warehouse_id=to_warehouse_id,
            product_id=product_id,
            purchase_price=batch.purchase_price,
            qty=take,
        )
        db.add(new_batch)


# ── Stock operations ────────────────────────────────────────────────

async def increase_stock(
    db: AsyncSession,
    warehouse_id: int,
    product_id: int,
    qty: Decimal,
    doc_type: str,
    doc_id: int,
    user_id: int | None = None,
    purchase_price: Decimal | None = None,
) -> None:
    await validate_product_qty(db, product_id, qty)
    stock = await get_or_create_stock(db, warehouse_id, product_id)
    stock.qty += qty

    # Create FIFO batch if purchase_price is provided
    if purchase_price is not None:
        await add_batch(db, warehouse_id, product_id, qty, purchase_price)

    movement = StockMovement(
        doc_type=doc_type,
        doc_id=doc_id,
        from_warehouse_id=None,
        to_warehouse_id=warehouse_id,
        product_id=product_id,
        qty=qty,
        created_by=user_id,
    )
    db.add(movement)


async def decrease_stock(
    db: AsyncSession,
    warehouse_id: int,
    product_id: int,
    qty: Decimal,
    doc_type: str,
    doc_id: int,
    user_id: int | None = None,
) -> list[tuple[Decimal, Decimal]]:
    """Decrease stock and consume FIFO batches. Returns consumed batches."""
    await validate_product_qty(db, product_id, qty)
    stock = await get_or_create_stock(db, warehouse_id, product_id)
    if stock.qty < qty:
        raise InsufficientStockError(
            f"Insufficient stock for product {product_id} in warehouse {warehouse_id}: "
            f"available {stock.qty}, requested {qty}"
        )
    stock.qty -= qty

    # Consume FIFO batches
    consumed = await consume_batches_fifo(db, warehouse_id, product_id, qty)

    movement = StockMovement(
        doc_type=doc_type,
        doc_id=doc_id,
        from_warehouse_id=warehouse_id,
        to_warehouse_id=None,
        product_id=product_id,
        qty=qty,
        created_by=user_id,
    )
    db.add(movement)
    return consumed


async def move_stock(
    db: AsyncSession,
    from_warehouse_id: int,
    to_warehouse_id: int,
    product_id: int,
    qty: Decimal,
    doc_type: str,
    doc_id: int,
    user_id: int | None = None,
) -> None:
    await validate_product_qty(db, product_id, qty)

    from_stock = await get_or_create_stock(db, from_warehouse_id, product_id)
    if from_stock.qty < qty:
        raise InsufficientStockError(
            f"Insufficient stock for product {product_id} in warehouse {from_warehouse_id}: "
            f"available {from_stock.qty}, requested {qty}"
        )
    from_stock.qty -= qty

    to_stock = await get_or_create_stock(db, to_warehouse_id, product_id)
    to_stock.qty += qty

    # Move FIFO batches
    await move_batches_fifo(db, from_warehouse_id, to_warehouse_id, product_id, qty)

    movement = StockMovement(
        doc_type=doc_type,
        doc_id=doc_id,
        from_warehouse_id=from_warehouse_id,
        to_warehouse_id=to_warehouse_id,
        product_id=product_id,
        qty=qty,
        created_by=user_id,
    )
    db.add(movement)

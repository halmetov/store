from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class StockBatch(Base):
    """FIFO batch: each receipt creates a batch with purchase_price."""
    __tablename__ = "stock_batches"

    id: Mapped[int] = mapped_column(primary_key=True)
    warehouse_id: Mapped[int] = mapped_column(ForeignKey("warehouses.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    purchase_price: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    qty: Mapped[Decimal] = mapped_column(Numeric(14, 3), default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

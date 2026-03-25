from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class CashboxClosure(Base):
    __tablename__ = "cashbox_closures"

    id: Mapped[int] = mapped_column(primary_key=True)
    closed_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    closed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    cash_balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    kaspi_balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    total_balance: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)

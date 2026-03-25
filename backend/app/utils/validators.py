from decimal import Decimal

from app.core.constants import UnitType


class QtyValidationError(Exception):
    pass


class InsufficientStockError(Exception):
    pass


class DocumentStatusError(Exception):
    pass


def validate_qty_by_unit(unit: str, qty: Decimal) -> None:
    """Validate quantity based on product unit type."""
    if qty <= 0:
        raise QtyValidationError("Quantity must be positive")
    if unit == UnitType.PCS:
        if qty != int(qty):
            raise QtyValidationError(
                f"Quantity for PCS products must be an integer, got {qty}"
            )

from decimal import Decimal

from pydantic import BaseModel


class SalesSummary(BaseModel):
    total_sales: Decimal = Decimal("0")
    total_cash: Decimal = Decimal("0")
    total_kaspi: Decimal = Decimal("0")
    total_debt: Decimal = Decimal("0")
    sales_count: int = 0


class DebtSummary(BaseModel):
    entity_id: int
    entity_name: str
    total_debt: Decimal


class StockSummary(BaseModel):
    warehouse_id: int
    warehouse_name: str
    product_id: int
    product_name: str
    unit: str
    qty: Decimal


class DriverSalesSummary(BaseModel):
    driver_id: int
    driver_name: str
    total_sales: Decimal = Decimal("0")
    total_cash: Decimal = Decimal("0")
    total_kaspi: Decimal = Decimal("0")
    total_debt: Decimal = Decimal("0")
    sales_count: int = 0

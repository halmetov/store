from fastapi import APIRouter

from app.api.v1 import (
    auth,
    cashbox,
    categories,
    customers,
    counterparties,
    payments,
    products,
    purchase_orders,
    receipts,
    reports,
    returns,
    sales,
    stock,
    suppliers,
    transfers,
    users,
    warehouses,
    expenses,
    shop_orders,
)

api_router = APIRouter(prefix="/api/v1")

api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(categories.router)
api_router.include_router(products.router)
api_router.include_router(suppliers.router)
api_router.include_router(customers.router)
api_router.include_router(counterparties.router)
api_router.include_router(warehouses.router)
api_router.include_router(stock.router)
api_router.include_router(purchase_orders.router)
api_router.include_router(receipts.router)
api_router.include_router(transfers.router)
api_router.include_router(sales.router)
api_router.include_router(returns.router)
api_router.include_router(payments.router)
api_router.include_router(reports.router)
api_router.include_router(expenses.router)
api_router.include_router(cashbox.router)
api_router.include_router(shop_orders.router)


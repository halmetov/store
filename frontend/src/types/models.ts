export interface User {
    id: number;
    full_name: string;
    phone: string;
    role: 'admin' | 'manager' | 'driver' | 'shop';
    is_active: boolean;
    created_at: string;
}

export interface Category {
    id: number;
    name: string;
}

export interface Product {
    id: number;
    name: string;
    category_id: number;
    category_name?: string;
    unit: 'kg' | 'pcs';
    barcode?: string;
    sale_price: number;
    purchase_price_default?: number;
    min_stock?: number;
    image_url?: string;
    is_active: boolean;
    created_at: string;
}

export interface Supplier {
    id: number;
    name: string;
    phone?: string;
    address?: string;
    debt: number;
    is_active: boolean;
}

export interface Customer {
    id: number;
    user_id?: number;
    login?: string;
    name: string;
    phone?: string;
    address?: string;
    debt: number;
    is_active: boolean;
}

export interface Counterparty {
    id: number;
    name: string;
    phone?: string;
    address?: string;
    debt: number;
    is_active: boolean;
}

export interface Warehouse {
    id: number;
    name: string;
    type: 'main' | 'driver';
    driver_user_id?: number;
    created_at: string;
}

export interface StockItem {
    warehouse_id: number;
    product_id: number;
    product_name: string;
    category_name?: string;
    unit: string;
    sale_price: number;
    qty: number;
}

export interface PurchaseOrderItem {
    id: number;
    product_id: number;
    product_name?: string;
    qty: number;
    price: number;
    total: number;
}

export interface PurchaseOrder {
    id: number;
    supplier_id: number;
    supplier_name?: string;
    status: string;
    total: number;
    paid_total: number;
    debt_total: number;
    payment_status: string;
    note?: string;
    created_by: number;
    created_at: string;
    items: PurchaseOrderItem[];
}

export interface ReceiptItem {
    id: number;
    product_id: number;
    product_name?: string;
    qty: number;
    price: number;
    total: number;
}

export interface Receipt {
    id: number;
    supplier_id?: number;
    supplier_name?: string;
    purchase_order_id?: number;
    warehouse_id: number;
    status: string;
    total: number;
    created_by: number;
    created_at: string;
    items: ReceiptItem[];
}

export interface TransferItem {
    id: number;
    product_id: number;
    product_name?: string;
    unit?: string;
    qty: number;
}

export interface Transfer {
    id: number;
    from_warehouse_id: number;
    to_warehouse_id: number;
    driver_user_id: number;
    driver_name?: string;
    status: string;
    created_by: number;
    created_at: string;
    items: TransferItem[];
}

export interface SaleItem {
    id: number;
    product_id: number;
    product_name?: string;
    unit?: string;
    qty: number;
    price: number;
    total: number;
}

export interface Sale {
    id: number;
    driver_user_id: number;
    driver_name?: string;
    warehouse_id: number;
    customer_id?: number;
    customer_name?: string;
    counterparty_id?: number;
    counterparty_name?: string;
    status: string;
    payment_type: string;
    total: number;
    paid_cash: number;
    paid_kaspi: number;
    debt_amount: number;
    created_at: string;
    items: SaleItem[];
}

export interface ReturnItem {
    id: number;
    product_id: number;
    product_name?: string;
    unit?: string;
    qty: number;
}

export interface ReturnDoc {
    id: number;
    from_warehouse_id: number;
    to_warehouse_id: number;
    driver_user_id: number;
    driver_name?: string;
    status: string;
    created_at: string;
    items: ReturnItem[];
}

export interface Payment {
    id: number;
    entity_type: string;
    entity_id: number;
    method: string;
    amount: number;
    created_by: number;
    created_at: string;
}

export interface CartItem {
    product_id: number;
    product_name: string;
    unit: string;
    qty: number;
    price: number;
    total: number;
}

export interface DebtSummary {
    entity_id: number;
    entity_name: string;
    total_debt: number;
}

export interface Expense {
    id: number;
    driver_user_id: number;
    category: string;
    amount: number;
    note?: string;
    created_at: string;
}

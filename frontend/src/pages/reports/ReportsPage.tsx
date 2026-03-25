import { useEffect, useState } from 'react';
import api from '../../api/http';
import { useAuthStore } from '../../store/auth.store';
import {
    BarChart3, TrendingUp, Building2, Store, Package, Truck, ShoppingBag,
    Eye, X, ArrowDownRight, ArrowUpRight, Boxes,
} from 'lucide-react';

/* ───── Types ───── */
interface Summary {
    sales_count: number; total_sales: number; total_cash: number; total_kaspi: number; total_debt: number;
    items_sold: number; items_transferred: number; items_returned: number;
    stock_total: number; stock_value_total: number; customer_debts_total: number; counterparty_debts_total: number;
}
interface ShopSummary { total_amount: number; top_products: TopProduct[]; }
interface ProductSales { product_id: number; product_name: string; unit: string; total_qty: number; total_amount: number; sales_count: number; receipt_qty: number; current_stock: number; }
interface CustomerSales { customer_id: number; customer_name: string; customer_debt: number; sales_count: number; total_amount: number; total_cash: number; total_kaspi: number; total_debt: number; total_qty: number; top_product: string; paid_in_period: number; }
interface CounterpartySales { counterparty_id: number; counterparty_name: string; current_debt: number; sales_count: number; total_amount: number; total_cash: number; total_kaspi: number; total_debt: number; total_qty: number; top_product: string; paid_in_period: number; last_purchase_date: string | null; }
interface DriverRow { driver_id: number; driver_name: string; taken_qty: number; sold_qty: number; returned_qty: number; remaining_qty: number; total_money: number; total_cash: number; total_kaspi: number; }
interface StockRow { warehouse_id: number; warehouse_name: string; product_id: number; product_name: string; unit: string; sale_price: number; qty: number; }

interface DriverDetailProduct { product_id: number; product_name: string; unit: string; taken: number; sold: number; returned: number; remaining: number; amount: number; }
interface DriverDetail { driver_id: number; driver_name: string; products: DriverDetailProduct[]; total_amount: number; }
interface TopProduct { product_id: number; product_name: string; unit: string; total_qty: number; total_amount: number; sales_count: number; profit: number; }
interface TopProducts { by_qty: TopProduct[]; by_profit: TopProduct[]; }
interface DebtDetailRow { id: number; name: string; debt: number; operations_count: number; last_payment_date: string | null; last_payment_amount: number | null; }

type Tab = 'summary' | 'byProduct' | 'byCustomer' | 'byCounterparty' | 'drivers' | 'stock' | 'cashReturns';

interface CashReturn { id: number; cash_amount: number; kaspi_amount: number; total: number; created_at: string; }

export default function ReportsPage() {
    const { user } = useAuthStore();
    const isDriver = user?.role === 'driver';
    const isShop = user?.role === 'shop';
    const today = new Date().toISOString().slice(0, 10);
    const getMonthStart = () => {
        const d = new Date();
        return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
    };
    const [tab, setTab] = useState<Tab>('summary');
    const [dateFrom, setDateFrom] = useState(getMonthStart());
    const [dateTo, setDateTo] = useState(today);

    const setQuickRange = (type: 'today' | 'week' | 'month') => {
        setDateTo(today);
        if (type === 'today') setDateFrom(today);
        else if (type === 'week') {
            const w = new Date(); w.setDate(w.getDate() - 7);
            setDateFrom(w.toISOString().slice(0, 10));
        } else setDateFrom(getMonthStart());
    };
    const [loading, setLoading] = useState(false);

    // Data
    const [summary, setSummary] = useState<Summary | null>(null);
    const [productSales, setProductSales] = useState<ProductSales[]>([]);
    const [customerSales, setCustomerSales] = useState<CustomerSales[]>([]);
    const [counterpartySales, setCounterpartySales] = useState<CounterpartySales[]>([]);
    const [driverRows, setDriverRows] = useState<DriverRow[]>([]);
    const [stockRows, setStockRows] = useState<StockRow[]>([]);
    const [topProducts, setTopProducts] = useState<TopProducts | null>(null);
    const [cashReturns, setCashReturns] = useState<CashReturn[]>([]);
    const [shopSummary, setShopSummary] = useState<ShopSummary | null>(null);

    // Debt detail modal
    const [debtModal, setDebtModal] = useState<{ type: 'customer' | 'counterparty'; rows: DebtDetailRow[] } | null>(null);
    const [debtLoading, setDebtLoading] = useState(false);

    // Driver detail modal
    const [driverDetail, setDriverDetail] = useState<DriverDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    // Entity top products modal
    const [entityTopProducts, setEntityTopProducts] = useState<{ name: string; type: 'customer' | 'counterparty'; rows: TopProduct[] } | null>(null);
    const [entityTopProductsLoading, setEntityTopProductsLoading] = useState(false);

    // Driver cash (for driver profile)
    const [driverCash, setDriverCash] = useState<{ cash: number; kaspi: number; own: number } | null>(null);

    const qp = () => {
        const params: any = {};
        if (dateFrom) params.date_from = dateFrom;
        if (dateTo) params.date_to = dateTo;
        return { params };
    };

    const loadTab = async (t: Tab) => {
        setLoading(true);
        try {
            if (t === 'summary') {
                if (isDriver) {
                    const sr = await api.get('/reports/driver-summary', qp());
                    setSummary(sr.data);
                } else if (isShop) {
                    const r = await api.get('/reports/shop-summary', qp());
                    setShopSummary(r.data);
                } else {
                    const [sr, tp] = await Promise.all([
                        api.get('/reports/sales-summary', qp()),
                        api.get('/reports/top-products', qp()),
                    ]);
                    setSummary(sr.data);
                    setTopProducts(tp.data);
                }
            }
            if (t === 'byProduct') { const r = await api.get('/reports/sales-by-product', qp()); setProductSales(r.data); }
            if (t === 'byCustomer') { const r = await api.get('/reports/sales-by-customer', qp()); setCustomerSales(r.data); }
            if (t === 'byCounterparty') { const r = await api.get('/reports/sales-by-counterparty', qp()); setCounterpartySales(r.data); }
            if (t === 'drivers') { const r = await api.get('/reports/drivers-transfers', qp()); setDriverRows(r.data); }
            if (t === 'stock') { const r = await api.get('/reports/stock'); setStockRows(r.data); }
            if (t === 'cashReturns') { const r = await api.get('/reports/driver-cash-returns', qp()); setCashReturns(r.data); }
        } catch (e) { console.error(e); }
        setLoading(false);
    };

    useEffect(() => { loadTab(tab); }, [tab, dateFrom, dateTo]);

    useEffect(() => {
        if (isDriver) {
            api.get('/sales/driver-cash').then(r => setDriverCash(r.data)).catch(() => { });
        }
    }, [isDriver]);

    const openDriverDetail = async (driverId: number) => {
        setDetailLoading(true);
        try {
            const r = await api.get(`/reports/driver-detail/${driverId}`, qp());
            setDriverDetail(r.data);
        } catch (e) { console.error(e); }
        setDetailLoading(false);
    };

    // Tab lists
    const allTabs: { key: Tab; label: string; icon: any }[] = [
        { key: 'summary', label: 'Сводка', icon: BarChart3 },
        { key: 'byProduct', label: 'Товары', icon: ShoppingBag },
        { key: 'byCustomer', label: 'Магазины', icon: Store },
        { key: 'byCounterparty', label: 'Контрагенты', icon: Building2 },
        { key: 'drivers', label: 'Водители', icon: Truck },
        { key: 'stock', label: 'Склады', icon: Package },
    ];
    const driverTabs: { key: Tab; label: string; icon: any }[] = [
        { key: 'summary', label: 'Сводка', icon: BarChart3 },
        { key: 'byCustomer', label: 'Магазины', icon: Store },
        { key: 'cashReturns', label: 'Возвраты', icon: Boxes },
    ];
    const shopTabs: { key: Tab; label: string; icon: any }[] = [
        { key: 'summary', label: 'Сводка', icon: BarChart3 }
    ];
    const tabs = isShop ? shopTabs : (isDriver ? driverTabs : allTabs);

    const fmt = (n: number) => Number(n || 0).toLocaleString('ru-RU');
    const fmtD = (n: number) => Number(n || 0).toLocaleString('ru-RU', { maximumFractionDigits: 1 });

    return (
        <div>
            <div className="page-header"><h2>Отчёты</h2></div>

            {/* Driver balance (driver profile) */}
            {isDriver && driverCash && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 16 }}>
                    <div className="card" style={{ padding: '10px 8px', textAlign: 'center', marginBottom: 0 }}>
                        <div style={{ fontSize: 10, color: 'var(--gray-500)' }}>Наличные</div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--success)' }}>{fmt(driverCash.cash)} ₸</div>
                    </div>
                    <div className="card" style={{ padding: '10px 8px', textAlign: 'center', marginBottom: 0 }}>
                        <div style={{ fontSize: 10, color: 'var(--gray-500)' }}>Каспи</div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: '#f59e0b' }}>{fmt(driverCash.kaspi)} ₸</div>
                    </div>
                    <div className="card" style={{ padding: '10px 8px', textAlign: 'center', marginBottom: 0 }}>
                        <div style={{ fontSize: 10, color: 'var(--gray-500)' }}>Свой</div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary)' }}>{fmt(driverCash.own)} ₸</div>
                    </div>
                </div>
            )}

            {/* Date filters */}
            <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <button className={`btn btn-outline btn-sm ${dateFrom === today ? 'btn-primary' : ''}`}
                    onClick={() => setQuickRange('today')} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                    Сегодня
                </button>
                <button className={`btn btn-outline btn-sm`}
                    onClick={() => setQuickRange('week')} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                    Неделя
                </button>
                <button className={`btn btn-outline btn-sm ${dateFrom === getMonthStart() && dateTo === today ? 'btn-primary' : ''}`}
                    onClick={() => setQuickRange('month')} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                    Месяц
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '1 1 100px', minWidth: 0 }}>
                    <span style={{ fontSize: 12, color: 'var(--gray-500)', flexShrink: 0 }}>с</span>
                    <input type="date" className="form-control" value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)} style={{ fontSize: 12, padding: '4px 6px', minWidth: 0 }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '1 1 100px', minWidth: 0 }}>
                    <span style={{ fontSize: 12, color: 'var(--gray-500)', flexShrink: 0 }}>по</span>
                    <input type="date" className="form-control" value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)} style={{ fontSize: 12, padding: '4px 6px', minWidth: 0 }} />
                </div>
            </div>

            {/* Tabs */}
            <div className="page-tabs" style={{ marginTop: 16 }}>
                {tabs.map(t => (
                    <button key={t.key} className={`page-tab ${tab === t.key ? 'active' : ''}`}
                        onClick={() => setTab(t.key)}>
                        <t.icon size={14} /> {t.label}
                    </button>
                ))}
            </div>

            {loading && <div style={{ textAlign: 'center', padding: 40 }}>Загрузка...</div>}

            {/* ═══════ SHOP SUMMARY ═══════ */}
            {!loading && tab === 'summary' && isShop && shopSummary && (
                <div>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8, marginTop: 16 }}>
                        <ShoppingBag size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Популярные товары
                    </div>
                    {shopSummary.top_products.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><ShoppingBag size={48} strokeWidth={1} /></div>
                            <div>Нет заказов за этот период</div>
                        </div>
                    ) : (
                        <div className="product-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
                            {shopSummary.top_products.map((p, i) => (
                                <div key={p.product_id} className="card" style={{ padding: 12, marginBottom: 0, position: 'relative', overflow: 'hidden' }}>
                                    <div style={{ position: 'absolute', top: -5, right: -5, background: 'var(--primary)', color: '#fff', fontSize: 10, fontWeight: 800, width: 24, height: 24, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        {i + 1}
                                    </div>
                                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{p.product_name}</div>
                                    <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Куплено: <span style={{ fontWeight: 600, color: 'var(--gray-800)' }}>{fmtD(p.total_qty)} {p.unit === 'kg' ? 'кг' : 'шт'}</span></div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* ═══════ SUMMARY ═══════ */}
            {!loading && tab === 'summary' && !isShop && summary && (
                <div>
                    {/* Hero card */}
                    <div className="card" style={{ background: 'linear-gradient(135deg, var(--primary), #3b82f6)', color: '#fff' }}>
                        <div style={{ fontSize: 13, opacity: 0.8 }}>{isDriver ? 'Мой доход' : 'Общая продажа'}</div>
                        <div style={{ fontSize: 28, fontWeight: 800 }}>{fmt(summary.total_sales)} ₸</div>
                        <div style={{ fontSize: 13, opacity: 0.8, marginTop: 4 }}>{summary.sales_count} продаж</div>
                    </div>

                    {/* KPI cards — sales breakdown */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 8 }}>
                        <div className="card" style={{ padding: '10px 8px', marginBottom: 0 }}>
                            <div className="text-muted" style={{ fontSize: 11 }}>Наличные</div>
                            <div className="font-bold" style={{ fontSize: 14 }}>{fmt(summary.total_cash)} ₸</div>
                        </div>
                        <div className="card" style={{ padding: '10px 8px', marginBottom: 0 }}>
                            <div className="text-muted" style={{ fontSize: 11 }}>Каспи</div>
                            <div className="font-bold" style={{ fontSize: 14 }}>{fmt(summary.total_kaspi)} ₸</div>
                        </div>
                        <div className="card" style={{ padding: '10px 8px', marginBottom: 0 }}>
                            <div className="text-muted" style={{ fontSize: 11 }}>В долг</div>
                            <div className="font-bold" style={{ color: '#dc2626', fontSize: 14 }}>{fmt(summary.total_debt)} ₸</div>
                        </div>
                    </div>

                    {/* Top products analytics */}
                    {!isDriver && topProducts && (
                        <div>
                            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8, marginTop: 8 }}>
                                <TrendingUp size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />Аналитика товаров
                            </div>

                            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: 'var(--primary)' }}>Самые продаваемые</div>
                            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', marginBottom: 16 }}>
                                <table className="table-simple" style={{ minWidth: 400 }}>
                                    <thead><tr>
                                        <th>Товар</th><th style={{ textAlign: 'center' }}>Продаж</th>
                                        <th style={{ textAlign: 'right' }}>Кол-во</th><th style={{ textAlign: 'right' }}>Сумма</th>
                                        <th style={{ textAlign: 'right' }}>Прибыль</th>
                                    </tr></thead>
                                    <tbody>
                                        {topProducts.by_qty.map(p => (
                                            <tr key={p.product_id}>
                                                <td style={{ fontSize: 12 }}>{p.product_name}</td>
                                                <td style={{ textAlign: 'center' }}>{p.sales_count}</td>
                                                <td style={{ textAlign: 'right' }}>{fmtD(p.total_qty)} {p.unit === 'kg' ? 'кг' : 'шт'}</td>
                                                <td style={{ textAlign: 'right' }}>{fmt(p.total_amount)} ₸</td>
                                                <td style={{ textAlign: 'right', color: p.profit > 0 ? '#059669' : '#dc2626', fontWeight: 600 }}>{fmt(p.profit)} ₸</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#059669' }}>Самые прибыльные</div>
                            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                                <table className="table-simple" style={{ minWidth: 400 }}>
                                    <thead><tr>
                                        <th>Товар</th><th style={{ textAlign: 'center' }}>Продаж</th>
                                        <th style={{ textAlign: 'right' }}>Кол-во</th><th style={{ textAlign: 'right' }}>Сумма</th>
                                        <th style={{ textAlign: 'right' }}>Прибыль</th>
                                    </tr></thead>
                                    <tbody>
                                        {topProducts.by_profit.map(p => (
                                            <tr key={p.product_id}>
                                                <td style={{ fontSize: 12 }}>{p.product_name}</td>
                                                <td style={{ textAlign: 'center' }}>{p.sales_count}</td>
                                                <td style={{ textAlign: 'right' }}>{fmtD(p.total_qty)} {p.unit === 'kg' ? 'кг' : 'шт'}</td>
                                                <td style={{ textAlign: 'right' }}>{fmt(p.total_amount)} ₸</td>
                                                <td style={{ textAlign: 'right', color: p.profit > 0 ? '#059669' : '#dc2626', fontWeight: 600 }}>{fmt(p.profit)} ₸</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ═══════ BY PRODUCT ═══════ */}
            {!loading && tab === 'byProduct' && (
                <div>
                    {!isDriver && summary && (
                        <div style={{ marginBottom: 16 }}>
                            <div className="card" style={{ padding: '10px 12px', marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 32, height: 32, borderRadius: 8, background: '#E0F2FE', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                    <Package size={16} color="#0284C7" />
                                </div>
                                <div>
                                    <div className="text-muted" style={{ fontSize: 11 }}>Сумма товаров</div>
                                    <div className="font-bold" style={{ fontSize: 15, color: '#0284C7' }}>{fmt(summary.stock_value_total)} ₸</div>
                                </div>
                            </div>
                        </div>
                    )}
                    {productSales.length === 0 ? (
                        <div className="empty-state"><div className="empty-icon"><ShoppingBag size={48} strokeWidth={1} /></div><div>Нет данных</div></div>
                    ) : productSales.map(p => (
                        <div key={p.product_id} className="card">
                            <div className="flex justify-between items-center" style={{ gap: 8 }}>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div className="font-bold" style={{ fontSize: 14 }}>{p.product_name}</div>
                                    <div className="text-xs text-muted">{p.sales_count} продаж • {fmtD(p.total_qty)} {p.unit === 'kg' ? 'кг' : 'шт'}</div>
                                </div>
                                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--primary)', whiteSpace: 'nowrap' }}>{fmt(p.total_amount)} ₸</div>
                            </div>
                            <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--gray-500)', marginTop: 6, borderTop: '1px solid var(--gray-100)', paddingTop: 6 }}>
                                <span>Приход: {fmtD(p.receipt_qty)}</span>
                                <span>Остаток: {fmtD(p.current_stock)}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ═══════ BY CUSTOMER ═══════ */}
            {!loading && tab === 'byCustomer' && (
                <div>
                    {!isDriver && summary && (
                        <div style={{ marginBottom: 16 }}>
                            <div className="card" style={{ padding: '10px 12px', marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                                onClick={async () => {
                                    setDebtLoading(true); setDebtModal(null);
                                    try {
                                        const r = await api.get('/reports/debt-detail/customer');
                                        setDebtModal({ type: 'customer', rows: r.data });
                                    } catch(e) { console.error(e); }
                                    setDebtLoading(false);
                                }}>
                                <div style={{ width: 32, height: 32, borderRadius: 8, background: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                    <Store size={16} color="#D97706" />
                                </div>
                                <div>
                                    <div className="text-muted" style={{ fontSize: 11 }}>Долги магазинов</div>
                                    <div className="font-bold" style={{ fontSize: 15, color: '#dc2626' }}>
                                        {fmt(summary.customer_debts_total)} ₸
                                        {customerSales.reduce((acc, c) => acc + (c.paid_in_period || 0), 0) > 0 && (
                                            <span style={{ color: '#059669', marginLeft: 6, fontWeight: 500, fontSize: 13 }}>
                                                (Оплачено за период: {fmt(customerSales.reduce((acc, c) => acc + (c.paid_in_period || 0), 0))} ₸)
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    {customerSales.length === 0 ? (
                        <div className="empty-state"><div className="empty-icon"><Store size={48} strokeWidth={1} /></div><div>Нет данных</div></div>
                    ) : customerSales.map(c => (
                        <div key={c.customer_id} className="card" style={{ cursor: 'pointer' }} onClick={async () => {
                            setEntityTopProductsLoading(true); setEntityTopProducts(null);
                            try {
                                const r = await api.get(`/reports/customer/${c.customer_id}/top-products`, qp());
                                setEntityTopProducts({ name: c.customer_name, type: 'customer', rows: r.data });
                            } catch (e) { console.error(e); }
                            setEntityTopProductsLoading(false);
                        }}>
                            <div className="flex justify-between items-start" style={{ marginBottom: 4 }}>
                                <div>
                                    <div className="font-bold" style={{ fontSize: 14 }}>{c.customer_name}</div>
                                    {c.customer_debt > 0 && (
                                        <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600, marginTop: 2 }}>
                                            Долг: {fmt(c.customer_debt)} ₸ 
                                            {c.paid_in_period > 0 && <span style={{ color: '#059669', marginLeft: 6, fontWeight: 500 }}>(Уже оплачено: {fmt(c.paid_in_period)} ₸)</span>}
                                        </div>
                                    )}
                                </div>
                                <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--primary)', whiteSpace: 'nowrap' }}>{fmt(c.total_amount)} ₸</div>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', fontSize: 12, color: 'var(--gray-500)' }}>
                                <span>{c.sales_count} продаж</span>
                                <span>{fmtD(c.total_qty)} шт</span>
                                <span>Нал: {fmt(c.total_cash)}</span>
                                <span>Каспи: {fmt(c.total_kaspi)}</span>
                                {c.total_debt > 0 && <span style={{ color: '#dc2626' }}>В долг: {fmt(c.total_debt)}</span>}
                            </div>
                            <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--gray-500)', marginTop: 6, borderTop: '1px solid var(--gray-100)', paddingTop: 6 }}>
                                <span>Топ товар: {c.top_product}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ═══════ BY COUNTERPARTY ═══════ */}
            {!loading && tab === 'byCounterparty' && (
                <div>
                    {!isDriver && summary && (
                        <div style={{ marginBottom: 16 }}>
                            <div className="card" style={{ padding: '10px 12px', marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
                                onClick={async () => {
                                    setDebtLoading(true); setDebtModal(null);
                                    try {
                                        const r = await api.get('/reports/debt-detail/counterparty');
                                        setDebtModal({ type: 'counterparty', rows: r.data });
                                    } catch(e) { console.error(e); }
                                    setDebtLoading(false);
                                }}>
                                <div style={{ width: 32, height: 32, borderRadius: 8, background: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                    <Building2 size={16} color="#D97706" />
                                </div>
                                <div>
                                    <div className="text-muted" style={{ fontSize: 11 }}>Долги контрагентов</div>
                                    <div className="font-bold" style={{ fontSize: 15, color: '#dc2626' }}>
                                        {fmt(summary.counterparty_debts_total)} ₸
                                        {counterpartySales.reduce((acc, c) => acc + (c.paid_in_period || 0), 0) > 0 && (
                                            <span style={{ color: '#059669', marginLeft: 6, fontWeight: 500, fontSize: 13 }}>
                                                (Оплачено за период: {fmt(counterpartySales.reduce((acc, c) => acc + (c.paid_in_period || 0), 0))} ₸)
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    {counterpartySales.length === 0 ? (
                        <div className="empty-state"><div className="empty-icon"><Building2 size={48} strokeWidth={1} /></div><div>Нет данных</div></div>
                    ) : counterpartySales.map(c => (
                        <div key={c.counterparty_id} className="card" style={{ cursor: 'pointer' }} onClick={async () => {
                            setEntityTopProductsLoading(true); setEntityTopProducts(null);
                            try {
                                const r = await api.get(`/reports/counterparty/${c.counterparty_id}/top-products`, qp());
                                setEntityTopProducts({ name: c.counterparty_name, type: 'counterparty', rows: r.data });
                            } catch (e) { console.error(e); }
                            setEntityTopProductsLoading(false);
                        }}>
                            <div className="flex justify-between items-start" style={{ marginBottom: 4 }}>
                                <div>
                                    <div className="font-bold" style={{ fontSize: 14 }}>{c.counterparty_name}</div>
                                    {c.current_debt > 0 && (
                                        <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600, marginTop: 2 }}>
                                            Долг: {fmt(c.current_debt)} ₸
                                            {c.paid_in_period > 0 && <span style={{ color: '#059669', marginLeft: 6, fontWeight: 500 }}>(Уже оплачено: {fmt(c.paid_in_period)} ₸)</span>}
                                        </div>
                                    )}
                                </div>
                                <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--primary)', whiteSpace: 'nowrap' }}>{fmt(c.total_amount)} ₸</div>
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', fontSize: 12, color: 'var(--gray-500)' }}>
                                <span>{c.sales_count} продаж</span>
                                <span>{fmtD(c.total_qty)} шт</span>
                                <span>Нал: {fmt(c.total_cash)}</span>
                                <span>Каспи: {fmt(c.total_kaspi)}</span>
                                {c.total_debt > 0 && <span style={{ color: '#dc2626' }}>В долг: {fmt(c.total_debt)}</span>}
                            </div>
                            <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--gray-500)', marginTop: 6, borderTop: '1px solid var(--gray-100)', paddingTop: 6 }}>
                                <span>Топ товар: {c.top_product}</span>
                                {c.last_purchase_date && <span>Послед. покупка: {new Date(c.last_purchase_date).toLocaleDateString('ru')}</span>}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ═══════ DRIVERS (Водители) ═══════ */}
            {!loading && tab === 'drivers' && (
                <div>
                    {driverRows.length === 0 ? (
                        <div className="empty-state"><div className="empty-icon"><Truck size={48} strokeWidth={1} /></div><div>Нет данных</div></div>
                    ) : (
                        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                            <table className="table-simple" style={{ minWidth: 600 }}>
                                <thead>
                                    <tr>
                                        <th>Водитель</th>
                                        <th style={{ textAlign: 'center' }}>Взял</th>
                                        <th style={{ textAlign: 'center' }}>Продал</th>
                                        <th style={{ textAlign: 'center' }}>Возврат</th>
                                        <th style={{ textAlign: 'center' }}>Остаток</th>
                                        <th style={{ textAlign: 'right' }}>Деньги</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {driverRows.map(d => (
                                        <tr key={d.driver_id}>
                                            <td style={{ fontWeight: 600 }}>{d.driver_name}</td>
                                            <td style={{ textAlign: 'center' }}>{fmtD(d.taken_qty)}</td>
                                            <td style={{ textAlign: 'center' }}>{fmtD(d.sold_qty)}</td>
                                            <td style={{ textAlign: 'center' }}>{fmtD(d.returned_qty)}</td>
                                            <td style={{ textAlign: 'center', fontWeight: 600, color: d.remaining_qty > 0 ? '#D97706' : '#059669' }}>{fmtD(d.remaining_qty)}</td>
                                            <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--primary)' }}>{fmt(d.total_money)} ₸</td>
                                            <td>
                                                <button className="btn btn-ghost btn-sm" onClick={() => openDriverDetail(d.driver_id)}>
                                                    <Eye size={14} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* ═══════ STOCK (Склады) ═══════ */}
            {!loading && tab === 'stock' && (
                <div>
                    {stockRows.length === 0 ? (
                        <div className="empty-state"><div className="empty-icon"><Package size={48} strokeWidth={1} /></div><div>Склад пуст</div></div>
                    ) : (() => {
                        // Group by warehouse
                        const groups: Record<string, { name: string; items: StockRow[]; totalQty: number; totalSum: number }> = {};
                        stockRows.forEach(s => {
                            const key = String(s.warehouse_id);
                            if (!groups[key]) groups[key] = { name: s.warehouse_name, items: [], totalQty: 0, totalSum: 0 };
                            groups[key].items.push(s);
                            groups[key].totalQty += s.qty;
                            groups[key].totalSum += s.qty * s.sale_price;
                        });
                        return Object.entries(groups).map(([wid, g]) => (
                            <div key={wid} style={{ marginBottom: 16 }}>
                                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <span>{g.name}</span>
                                    <span style={{ fontSize: 12, color: 'var(--gray-500)', fontWeight: 500 }}>
                                        {fmtD(g.totalQty)} шт • {fmt(g.totalSum)} ₸
                                    </span>
                                </div>
                                {g.items.map(s => (
                                    <div key={s.product_id} className="card" style={{ marginBottom: 6 }}>
                                        <div className="flex justify-between items-center" style={{ gap: 8 }}>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: 13, fontWeight: 500 }}>{s.product_name}</div>
                                            </div>
                                            <div style={{ fontWeight: 700, fontSize: 14, whiteSpace: 'nowrap' }}>{fmtD(s.qty)} {s.unit === 'kg' ? 'кг' : 'шт'}</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ));
                    })()}
                </div>
            )}


            {/* ═══════ CASH RETURNS (Возвраты денег) ═══════ */}
            {!loading && tab === 'cashReturns' && (
                <div>
                    {cashReturns.length === 0 ? (
                        <div className="empty-state"><div className="empty-icon"><Package size={48} strokeWidth={1} /></div><div>Нет возвратов за период</div></div>
                    ) : (
                        <>
                            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                                <table className="table-simple" style={{ minWidth: 360 }}>
                                    <thead>
                                        <tr>
                                            <th>Дата</th>
                                            <th style={{ textAlign: 'right' }}>Наличные</th>
                                            <th style={{ textAlign: 'right' }}>Kaspi</th>
                                            <th style={{ textAlign: 'right' }}>Итого</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {cashReturns.map(cr => (
                                            <tr key={cr.id}>
                                                <td style={{ fontSize: 12 }}>{new Date(cr.created_at).toLocaleString('ru')}</td>
                                                <td style={{ textAlign: 'right' }}>{fmt(cr.cash_amount)} ₸</td>
                                                <td style={{ textAlign: 'right' }}>{fmt(cr.kaspi_amount)} ₸</td>
                                                <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--primary)' }}>{fmt(cr.total)} ₸</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="sum-row" style={{ marginTop: 12 }}>
                                <span>Всего возвращено:</span>
                                <span style={{ fontWeight: 700, color: 'var(--primary)' }}>{fmt(cashReturns.reduce((s, cr) => s + cr.total, 0))} ₸</span>
                            </div>
                        </>
                    )}
                </div>
            )}


            {/* ═══════ DRIVER DETAIL MODAL ═══════ */}
            {(driverDetail || detailLoading) && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setDriverDetail(null); } }}>
                    <div className="modal-content" style={{ maxWidth: 550 }}>
                        {detailLoading ? (
                            <div style={{ textAlign: 'center', padding: 40 }}>Загрузка...</div>
                        ) : driverDetail && (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                    <div className="modal-title" style={{ marginBottom: 0 }}>
                                        {driverDetail.driver_name}
                                    </div>
                                    <button className="btn btn-ghost btn-sm" onClick={() => setDriverDetail(null)}>
                                        <X size={18} />
                                    </button>
                                </div>

                                <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                                    <table className="table-simple" style={{ minWidth: 450 }}>
                                        <thead>
                                            <tr>
                                                <th>Товар</th>
                                                <th style={{ textAlign: 'center', width: 60 }}>Взял</th>
                                                <th style={{ textAlign: 'center', width: 65 }}>Продал</th>
                                                <th style={{ textAlign: 'center', width: 55 }}>Возвр.</th>
                                                <th style={{ textAlign: 'center', width: 60 }}>Ост.</th>
                                                <th style={{ textAlign: 'right', width: 80 }}>Сумма</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {driverDetail.products.map(p => (
                                                <tr key={p.product_id}>
                                                    <td style={{ fontSize: 12 }}>{p.product_name}</td>
                                                    <td style={{ textAlign: 'center' }}>{fmtD(p.taken)}</td>
                                                    <td style={{ textAlign: 'center' }}>{fmtD(p.sold)}</td>
                                                    <td style={{ textAlign: 'center' }}>{fmtD(p.returned)}</td>
                                                    <td style={{ textAlign: 'center', fontWeight: 600, color: p.remaining > 0 ? '#D97706' : '#059669' }}>{fmtD(p.remaining)}</td>
                                                    <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmt(p.amount)} ₸</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="sum-row" style={{ marginTop: 8 }}>
                                    <span style={{ fontWeight: 700 }}>Итого:</span>
                                    <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: 16 }}>{fmt(driverDetail.total_amount)} ₸</span>
                                </div>

                                <div className="flex gap-2 mt-4">
                                    <button className="btn btn-outline flex-1" onClick={() => setDriverDetail(null)}>Закрыть</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* ═══════ DEBT DETAIL MODAL ═══════ */}
            {(debtModal || debtLoading) && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setDebtModal(null); } }}>
                    <div className="modal-content" style={{ maxWidth: 550 }}>
                        {debtLoading ? (
                            <div style={{ textAlign: 'center', padding: 40 }}>Загрузка...</div>
                        ) : debtModal && (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                    <div className="modal-title" style={{ marginBottom: 0 }}>
                                        {debtModal.type === 'customer' ? 'Долги магазинов' : 'Долги контрагентов'}
                                    </div>
                                    <button className="btn btn-ghost btn-sm" onClick={() => setDebtModal(null)}>
                                        <X size={18} />
                                    </button>
                                </div>

                                {debtModal.rows.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: 20, color: 'var(--gray-500)' }}>Нет должников</div>
                                ) : (
                                    <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                                        <table className="table-simple" style={{ minWidth: 400 }}>
                                            <thead><tr>
                                                <th>{debtModal.type === 'customer' ? 'Магазин' : 'Контрагент'}</th>
                                                <th style={{ textAlign: 'right' }}>Долг</th>
                                                <th style={{ textAlign: 'center' }}>Посл. оплата</th>
                                                <th style={{ textAlign: 'center' }}>Операций</th>
                                            </tr></thead>
                                            <tbody>
                                                {debtModal.rows.map(r => (
                                                    <tr key={r.id}>
                                                        <td style={{ fontWeight: 500, fontSize: 12 }}>{r.name}</td>
                                                        <td style={{ textAlign: 'right', fontWeight: 600, color: '#dc2626' }}>{fmt(r.debt)} ₸</td>
                                                        <td style={{ textAlign: 'center', fontSize: 11 }}>
                                                            {r.last_payment_date ? new Date(r.last_payment_date).toLocaleDateString('ru') : '—'}
                                                        </td>
                                                        <td style={{ textAlign: 'center' }}>{r.operations_count}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                <div className="flex gap-2 mt-4">
                                    <button className="btn btn-outline flex-1" onClick={() => setDebtModal(null)}>Закрыть</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
            {/* ═══════ ENTITY TOP PRODUCTS MODAL ═══════ */}
            {(entityTopProducts || entityTopProductsLoading) && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setEntityTopProducts(null); } }}>
                    <div className="modal-content" style={{ maxWidth: 550 }}>
                        {entityTopProductsLoading ? (
                            <div style={{ textAlign: 'center', padding: 40 }}>Загрузка...</div>
                        ) : entityTopProducts && (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                    <div className="modal-title" style={{ marginBottom: 0 }}>
                                        Топ товары: {entityTopProducts.name}
                                    </div>
                                    <button className="btn btn-ghost btn-sm" onClick={() => setEntityTopProducts(null)}>
                                        <X size={18} />
                                    </button>
                                </div>

                                {entityTopProducts.rows.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: 20, color: 'var(--gray-500)' }}>Нет покупок в этом периоде</div>
                                ) : (
                                    <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                                        <table className="table-simple" style={{ minWidth: 400 }}>
                                            <thead><tr>
                                                <th>Товар</th>
                                                <th style={{ textAlign: 'right' }}>Кол-во</th>
                                                <th style={{ textAlign: 'right' }}>Сумма</th>
                                            </tr></thead>
                                            <tbody>
                                                {entityTopProducts.rows.map(r => (
                                                    <tr key={r.product_id}>
                                                        <td style={{ fontWeight: 500, fontSize: 12 }}>{r.product_name}</td>
                                                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmt(r.total_qty)} {r.unit === 'kg' ? 'кг' : 'шт'}</td>
                                                        <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--primary)' }}>{fmt(r.total_amount)} ₸</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                <div className="flex gap-2 mt-4">
                                    <button className="btn btn-outline flex-1" onClick={() => setEntityTopProducts(null)}>Закрыть</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

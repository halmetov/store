import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Product, Category, Customer, StockItem, Sale, Counterparty } from '../../types/models';
import { Search, ShoppingCart, Trash2, CreditCard, Banknote, Package, History, FileText, ShoppingBag, Eye, Printer, FileDown } from 'lucide-react';
import DateFilter, { getMonthStart, getToday } from '../../components/DateFilter';
import { useAuthStore } from '../../store/auth.store';

interface CartItem {
    product_id: number;
    product_name: string;
    unit: string;
    qty: number;
    price: number;
    total: number;
}

const POS_CART_KEY = 'pos_admin_cart';
const POS_CART_TS = 'pos_admin_cart_ts';
const TTL = 10 * 60 * 1000;

function loadCart(): CartItem[] {
    try {
        const ts = localStorage.getItem(POS_CART_TS);
        if (ts && Date.now() - Number(ts) > TTL) {
            localStorage.removeItem(POS_CART_KEY);
            localStorage.removeItem(POS_CART_TS);
            return [];
        }
        const raw = localStorage.getItem(POS_CART_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch { return []; }
}

function saveCart(items: CartItem[]) {
    if (items.length === 0) {
        localStorage.removeItem(POS_CART_KEY);
        localStorage.removeItem(POS_CART_TS);
    } else {
        localStorage.setItem(POS_CART_KEY, JSON.stringify(items));
        localStorage.setItem(POS_CART_TS, String(Date.now()));
    }
}

export default function POSPage() {
    const { user } = useAuthStore();
    const [tab, setTab] = useState<'products' | 'cart' | 'history' | 'shop_orders'>('products');
    const [products, setProducts] = useState<Product[]>([]);
    const [stock, setStock] = useState<StockItem[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [counterparties, setCounterparties] = useState<Counterparty[]>([]);
    const [activeCat, setActiveCat] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [cart, setCart] = useState<CartItem[]>(loadCart);
    const [history, setHistory] = useState<Sale[]>([]);
    const [histDateFrom, setHistDateFrom] = useState(getMonthStart());
    const [histDateTo, setHistDateTo] = useState(getToday());

    const [shopOrders, setShopOrders] = useState<any[]>([]);
    const [fulfillingShopOrder, setFulfillingShopOrder] = useState<number | null>(null);

    // Qty modal
    const [qtyModal, setQtyModal] = useState<Product | null>(null);
    const [qty, setQty] = useState('');
    const [modalPrice, setModalPrice] = useState('');

    // Payment modal
    const [payModal, setPayModal] = useState(false);
    const [paidCash, setPaidCash] = useState('');
    const [paidKaspi, setPaidKaspi] = useState('');
    const [customerId, setCustomerId] = useState(0);
    const [counterpartyId, setCounterpartyId] = useState(0);
    const [saving, setSaving] = useState(false);

    // Detail modal for history
    const [detailSale, setDetailSale] = useState<Sale | null>(null);

    const isDriver = user?.role === 'driver';

    useEffect(() => {
        api.get('/products').then((r) => setProducts(r.data));
        api.get('/categories').then((r) => setCategories(r.data));
        api.get('/customers').then((r) => setCustomers(r.data));
        if (isDriver) {
            api.get('/stock/my').then((r) => setStock(r.data));
        } else {
            api.get('/stock').then((r) => setStock(r.data));
            api.get('/counterparties').then((r) => setCounterparties(r.data));
        }
    }, []);

    const loadHistory = () => {
        api.get('/sales', { params: { date_from: histDateFrom, date_to: histDateTo } }).then((r) => setHistory(r.data));
    };

    useEffect(() => {
        if (tab === 'history') {
            loadHistory();
        } else if (tab === 'shop_orders' && isDriver) {
            api.get('/shop-orders/driver-assigned').then((r) => setShopOrders(r.data));
        }
    }, [tab, isDriver]);

    const getStockQty = (pid: number) => {
        const s = stock.find((i) => i.product_id === pid);
        return s ? s.qty : 0;
    };

    const filtered = products.filter((p) => {
        if (activeCat && p.category_id !== activeCat) return false;
        if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
        if (isDriver && getStockQty(p.id) <= 0) return false;
        return true;
    });

    const cartTotal = cart.reduce((s, it) => s + it.total, 0);

    const updateCart = (newCart: CartItem[]) => {
        setCart(newCart);
        saveCart(newCart);
    };

    const getCartQty = (pid: number) => {
        const item = cart.find(c => c.product_id === pid);
        return item ? item.qty : 0;
    };

    const addToCart = () => {
        if (!qtyModal || !qty || Number(qty) <= 0) return;
        const stockAvailable = getStockQty(qtyModal.id);
        const alreadyInCart = getCartQty(qtyModal.id);
        if (alreadyInCart + Number(qty) > stockAvailable) return;
        const price = Number(modalPrice) || qtyModal.sale_price;
        const existingIdx = cart.findIndex(c => c.product_id === qtyModal.id);
        let newCart;
        if (existingIdx >= 0) {
            newCart = [...cart];
            newCart[existingIdx].qty += Number(qty);
            newCart[existingIdx].price = price;
            newCart[existingIdx].total = newCart[existingIdx].qty * price;
        } else {
            newCart = [...cart, {
                product_id: qtyModal.id,
                product_name: qtyModal.name,
                unit: qtyModal.unit,
                qty: Number(qty),
                price,
                total: Number(qty) * price,
            }];
        }
        updateCart(newCart);
        setQtyModal(null);
        setQty('');
        setModalPrice('');
    };

    const removeFromCart = (idx: number) => {
        updateCart(cart.filter((_, i) => i !== idx));
    };

    const handleFulfillShopOrder = (o: any) => {
        const newCart = o.items.map((it: any) => {
            const p: any = products.find((prod: any) => prod.id === it.product_id || prod.product_id === it.product_id);
            const price = p ? Number(p.sale_price) : 0;
            return {
                product_id: it.product_id,
                product_name: it.product_name,
                unit: it.unit,
                qty: Number(it.qty),
                price: price,
                total: Number(it.qty) * price,
            };
        });
        updateCart(newCart);
        
        const shopCustomer = customers.find(c => c.user_id === o.shop_user_id);
        if (shopCustomer) setCustomerId(shopCustomer.id);
        
        setFulfillingShopOrder(o.id);
        setTab('cart');
    };

    const handlePrint = (title: string, items: any[], total: number, extraHtml: string = '') => {
        const trs = items.map(it => `
            <tr>
                <td style="padding: 6px; border-bottom: 1px solid #ddd;">${it.product_name || '-'}</td>
                <td style="padding: 6px; border-bottom: 1px solid #ddd; text-align: center;">${it.qty}</td>
                <td style="padding: 6px; border-bottom: 1px solid #ddd; text-align: right;">${it.price} ₸</td>
                <td style="padding: 6px; border-bottom: 1px solid #ddd; text-align: right; font-weight: bold;">${it.total} ₸</td>
            </tr>
        `).join('');

        const html = `
            <!DOCTYPE html>
            <html>
            <head>
                <title>${title}</title>
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <style>
                    body { font-family: sans-serif; padding: 20px; color: #000; }
                    table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px; }
                    th { border-bottom: 2px solid #000; padding: 6px; text-align: left; }
                    .header { text-align: center; margin-bottom: 20px; }
                    .header h2 { margin: 0 0 10px 0; }
                    .header p { margin: 4px 0; font-size: 14px; color: #555; }
                    .total { text-align: right; margin-top: 20px; font-size: 18px; font-weight: bold; }
                    @media print {
                        @page { margin: 5mm; }
                        body { padding: 0; }
                    }
                </style>
            </head>
            <body>
                <div class="header">
                    <h2>${title}</h2>
                    ${extraHtml}
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>Товар</th>
                            <th style="text-align: center;">Кол-во</th>
                            <th style="text-align: right;">Цена</th>
                            <th style="text-align: right;">Сумма</th>
                        </tr>
                    </thead>
                    <tbody>${trs}</tbody>
                </table>
                <div class="total">Итого: ${total} ₸</div>
                <script>
                    window.onload = () => { setTimeout(() => { window.print(); window.close(); }, 300); }
                </script>
            </body>
            </html>
        `;
        const win = window.open('', '_blank');
        if (win) { win.document.write(html); win.document.close(); }
    };

    const printCart = () => {
        handlePrint('Предварительный чек', cart, cartTotal, `<p>Дата: ${new Date().toLocaleString('ru')}</p>`);
    };

    const printSale = (s: Sale) => {
        let extra = `<p>Дата: ${new Date(s.created_at).toLocaleString('ru')}</p>`;
        if (s.customer_name) extra += `<p>Клиент: ${s.customer_name}</p>`;
        if (s.counterparty_name) extra += `<p>Контрагент: ${s.counterparty_name}</p>`;
        if (s.debt_amount > 0) extra += `<p style="color: red; font-weight: bold;">Долг: ${s.debt_amount} ₸</p>`;
        handlePrint(`Продажа #${s.id}`, s.items, s.total, extra);
    };

    const handleCheckout = async () => {
        if (cart.length === 0) return;
        
        if (isDriver) {
            for (const it of cart) {
                const available = getStockQty(it.product_id);
                if (it.qty > available) {
                    alert(`Недостаточно товара "${it.product_name}" на складе. Доступно: ${available}, требуется: ${it.qty}.`);
                    return;
                }
            }
        }
        
        const cashAmt = Number(paidCash) || 0;
        const kaspiAmt = Number(paidKaspi) || 0;
        const debtAmt = Math.max(cartTotal - cashAmt - kaspiAmt, 0);

        if (isDriver && debtAmt > 0 && !customerId) {
            alert('Выберите магазин для оформления долга');
            return;
        }

        let payType = 'mixed';
        if (debtAmt <= 0 && kaspiAmt <= 0) payType = 'cash';
        else if (debtAmt <= 0 && cashAmt <= 0) payType = 'kaspi';
        else if (cashAmt <= 0 && kaspiAmt <= 0) payType = 'debt';

        setSaving(true);
        try {
            const saleData: any = {
                customer_id: customerId || null,
                counterparty_id: counterpartyId || null,
                payment_type: payType,
                paid_cash: cashAmt,
                paid_kaspi: kaspiAmt,
                items: cart.map(it => ({
                    product_id: it.product_id,
                    qty: it.qty,
                    price: it.price,
                })),
            };

            const res = await api.post('/sales', saleData);
            try { await api.post(`/sales/${res.data.id}/confirm`); } catch { }

            if (fulfillingShopOrder) {
                // Auto-close the shop order
                await api.post(`/shop-orders/${fulfillingShopOrder}/advance`);
                setFulfillingShopOrder(null);
            }

            updateCart([]);
            setPayModal(false);
            setPaidCash('');
            setPaidKaspi('');
            setCustomerId(0);
            setCounterpartyId(0);
            setTab('history');

            // Refresh stock
            if (isDriver) {
                api.get('/stock/my').then((r) => setStock(r.data));
            } else {
                api.get('/stock').then((r) => setStock(r.data));
            }
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при оформлении продажи');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div>
            <div className="page-header">
                <h2>Продажа</h2>
            </div>

            {/* Tabs */}
            <div className="page-tabs page-tabs-sticky">
                <button className={`page-tab ${tab === 'products' ? 'active' : ''}`} onClick={() => setTab('products')}>
                    <ShoppingBag size={16} /> Товары
                </button>
                <button className={`page-tab ${tab === 'cart' ? 'active' : ''}`} onClick={() => setTab('cart')}>
                    <ShoppingCart size={16} /> Корзина
                    {cart.length > 0 && <span className="tab-badge">{cart.length}</span>}
                </button>
                {isDriver && (
                    <button className={`page-tab ${tab === 'shop_orders' ? 'active' : ''}`} onClick={() => setTab('shop_orders')}>
                        <FileText size={16} /> Заявки
                        {shopOrders.length > 0 && <span className="tab-badge">{shopOrders.length}</span>}
                    </button>
                )}
                <button className={`page-tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
                    <History size={16} /> История
                </button>
            </div>

            {/* TAB: Products */}
            {tab === 'products' && (
                <div>
                    <div style={{ position: 'sticky', top: 115, background: '#f8fafc', paddingBottom: 8, zIndex: 15, margin: '0 -16px', paddingLeft: 16, paddingRight: 16 }}>
                        <div className="search-bar" style={{ marginBottom: 12 }}>
                            <span className="search-icon"><Search size={16} /></span>
                            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск товара..." />
                        </div>

                        <div className="category-tabs" style={{ display: 'flex', overflowX: 'auto', whiteSpace: 'nowrap', paddingBottom: 4, scrollbarWidth: 'none' }}>
                            <button className={`category-tab ${!activeCat ? 'active' : ''}`} onClick={() => setActiveCat(null)} style={{ flexShrink: 0 }}>Все</button>
                            {categories.map((c) => (
                                <button key={c.id} className={`category-tab ${activeCat === c.id ? 'active' : ''}`}
                                    onClick={() => setActiveCat(c.id)} style={{ flexShrink: 0 }}>{c.name}</button>
                            ))}
                        </div>
                    </div>

                    <div className="product-grid" style={{ marginTop: 15 }}>
                        {filtered.map((p) => {
                            const availQty = getStockQty(p.id);
                            const inCartQty = getCartQty(p.id);
                            const remaining = availQty - inCartQty;
                            const outOfStock = remaining <= 0;
                            return (
                                <div key={p.id} className="product-card" onClick={() => {
                                    setQtyModal(p);
                                    setQty(p.unit === 'pcs' ? '1' : '');
                                    setModalPrice(String(p.sale_price));
                                }}
                                    style={outOfStock ? { opacity: 0.5, borderColor: '#dc2626', background: 'rgba(220,38,38,0.04)' } : {}}
                                >
                                    {!isDriver && p.image_url && (
                                        <img
                                            src={p.image_url}
                                            alt={p.name}
                                            style={{
                                                width: '100%', height: 100, objectFit: 'cover',
                                                borderRadius: 8, marginBottom: 8,
                                                border: '1px solid var(--gray-200)'
                                            }}
                                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                        />
                                    )}
                                    <div className="product-name">{p.name}</div>
                                    <div className="product-price">{p.sale_price} ₸</div>
                                    <div className="product-stock" style={outOfStock ? { color: '#dc2626', fontWeight: 600 } : {}}>
                                        {outOfStock ? 'Нет в наличии' : `Ост: ${availQty} ${p.unit === 'kg' ? 'кг' : 'шт'}`}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {filtered.length === 0 && (
                        <div className="empty-state">
                            <div className="empty-icon"><Package size={48} strokeWidth={1} /></div>
                            <div>Нет товаров в наличии</div>
                        </div>
                    )}
                </div>
            )}

            {/* TAB: Cart */}
            {tab === 'cart' && (
                <div>
                    {cart.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><ShoppingCart size={48} strokeWidth={1} /></div>
                            <div>Корзина пуста</div>
                            <button className="btn btn-primary mt-4" onClick={() => setTab('products')}>К товарам</button>
                        </div>
                    ) : (
                        <>
                            {cart.map((it, idx) => (
                                <div key={idx} className="card">
                                    <div className="flex justify-between items-center">
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div className="card-title">{it.product_name}</div>
                                            <div className="card-subtitle" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                                                <input
                                                    type="number"
                                                    className="form-control"
                                                    style={{ width: 60, padding: '2px 6px', height: 26, fontSize: 13 }}
                                                    value={it.qty}
                                                    onChange={e => {
                                                        const q = Number(e.target.value) || 0;
                                                        const newCart = [...cart];
                                                        newCart[idx].qty = q;
                                                        newCart[idx].total = q * newCart[idx].price;
                                                        updateCart(newCart);
                                                    }}
                                                /> {it.unit === 'kg' ? 'кг' : 'шт'} × 
                                                <input 
                                                    type="number" 
                                                    className="form-control" 
                                                    style={{ width: 80, padding: '2px 6px', height: 26, fontSize: 13 }} 
                                                    value={it.price}
                                                    onChange={e => {
                                                        const p = Number(e.target.value) || 0;
                                                        const newCart = [...cart];
                                                        newCart[idx].price = p;
                                                        newCart[idx].total = newCart[idx].qty * p;
                                                        updateCart(newCart);
                                                    }}
                                                /> ₸
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span style={{ fontWeight: 700, fontSize: 15 }}>{it.total.toFixed(0)} ₸</span>
                                            <button className="btn btn-ghost btn-sm" onClick={() => removeFromCart(idx)} style={{ color: 'var(--danger)' }}>
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}

                            <div className="sum-row">
                                <span>Итого:</span>
                                <span>{cartTotal.toFixed(0)} ₸</span>
                            </div>

                            <div className="flex gap-2 mt-4">
                                <button className="btn btn-outline" style={{ flex: 1 }} onClick={printCart}>
                                    <Printer size={16} /> Печать / PDF
                                </button>
                                <button className="btn btn-primary" style={{ flex: 2 }} onClick={() => setPayModal(true)}>
                                    Оплатить — {cartTotal.toFixed(0)} ₸
                                </button>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* TAB: Shop Orders */}
            {tab === 'shop_orders' && isDriver && (
                <div>
                    {shopOrders.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><FileText size={48} strokeWidth={1} /></div>
                            <div>Нет отгруженных заявок</div>
                        </div>
                    ) : (
                        shopOrders.map((o) => (
                            <div key={o.id} className="card">
                                <div className="card-header">
                                    <span className="card-title" style={{ fontSize: 16 }}>{o.shop_name}</span>
                                    <span className="badge badge-confirmed">Готов к отгрузке</span>
                                </div>
                                <div className="card-subtitle">
                                    Заявка #{o.id} • {new Date(o.created_at).toLocaleString('ru')}
                                </div>
                                <div style={{ marginTop: 8 }}>
                                    {o.items.map((it: any) => (
                                        <div key={it.id} className="text-secondary text-xs">
                                            {it.product_name} — {it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-4">
                                    <button className="btn btn-primary btn-sm w-full" onClick={() => handleFulfillShopOrder(o)}>
                                        <ShoppingCart size={14} /> Взять в оплату
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}


            {/* TAB: History */}
            {tab === 'history' && (
                <div>
                    <DateFilter 
                        dateFrom={histDateFrom} 
                        dateTo={histDateTo} 
                        setDateFrom={setHistDateFrom} 
                        setDateTo={setHistDateTo} 
                        onApply={loadHistory} 
                    />

                    {history.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><History size={48} strokeWidth={1} /></div>
                            <div>Нет продаж</div>
                        </div>
                    ) : (
                        history.map((s) => (
                            <div key={s.id} className="card">
                                <div className="card-header">
                                    <span className="card-title">Продажа #{s.id}</span>
                                    <span className={`badge ${s.status === 'confirmed' ? 'badge-confirmed' : 'badge-draft'}`}>
                                        {s.status === 'confirmed' ? 'Оплачено' : s.status}
                                    </span>
                                </div>
                                <div className="card-subtitle">
                                    {s.items.length} поз. • {s.total} ₸ • {s.payment_type}
                                    {s.customer_name && ` • Клиент: ${s.customer_name}`}
                                    {s.counterparty_name && ` • Контрагент: ${s.counterparty_name}`}
                                </div>
                                <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                                    {new Date(s.created_at).toLocaleString('ru')}
                                </div>
                                <div className="flex gap-2 mt-2">
                                    <button className="btn btn-outline btn-sm hover:bg-gray-100" onClick={() => printSale(s)} style={{ flex: 1 }}>
                                        <Printer size={14} /> Печать / PDF
                                    </button>
                                    <button className="btn btn-outline btn-sm" onClick={() => setDetailSale(s)} style={{ flex: 1 }}>
                                        <Eye size={14} /> Подробнее
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}

            {/* Qty + Price Modal */}
            {qtyModal && (() => {
                const stockAvail = getStockQty(qtyModal.id);
                const inCart = getCartQty(qtyModal.id);
                const totalRequested = inCart + (Number(qty) || 0);
                const isOverStock = Number(qty) > 0 && totalRequested > stockAvail;
                return (
                    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setQtyModal(null); setQty(''); setModalPrice(''); } }}>
                        <div className="modal-content">
                            <div className="modal-title">{qtyModal.name}</div>
                            <div className="text-sm text-muted mb-4">
                                Остаток: {stockAvail} {qtyModal.unit === 'kg' ? 'кг' : 'шт'}
                                {inCart > 0 && <span> (в корзине: {inCart})</span>}
                            </div>
                            <div className="form-group">
                                <label>Количество ({qtyModal.unit === 'kg' ? 'кг' : 'шт'})</label>
                                <input className="form-control" type="number" value={qty} onChange={(e) => setQty(e.target.value)}
                                    step={qtyModal.unit === 'kg' ? '0.1' : '1'} min="0" autoFocus
                                    style={isOverStock ? { borderColor: '#dc2626', color: '#dc2626' } : {}} />
                            </div>
                            {isOverStock && (
                                <div style={{ background: 'rgba(220,38,38,0.08)', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 13, color: '#dc2626', fontWeight: 600 }}>
                                    Недостаточно товара! Доступно: {Math.max(stockAvail - inCart, 0)} {qtyModal.unit === 'kg' ? 'кг' : 'шт'}
                                </div>
                            )}
                            <div className="form-group">
                                <label>Цена за единицу</label>
                                <input className="form-control" type="number" value={modalPrice}
                                    onChange={(e) => setModalPrice(e.target.value)} />
                            </div>
                            <div className="text-right font-bold mb-4" style={{ fontSize: 18, color: isOverStock ? '#dc2626' : 'var(--primary)' }}>
                                = {(Number(qty) * Number(modalPrice || qtyModal.sale_price)).toFixed(0)} ₸
                            </div>
                            <div className="flex gap-2">
                                <button className="btn btn-outline flex-1" onClick={() => { setQtyModal(null); setQty(''); setModalPrice(''); }}>Отмена</button>
                                <button className="btn btn-primary flex-1" onClick={addToCart} disabled={isOverStock || !qty || Number(qty) <= 0}>ОК</button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Payment Modal — split cash/kaspi/debt */}
            {payModal && (() => {
                const cashAmt = Number(paidCash) || 0;
                const kaspiAmt = Number(paidKaspi) || 0;
                const debtAmt = Math.max(cartTotal - cashAmt - kaspiAmt, 0);
                return (
                    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setPayModal(false); }}>
                        <div className="modal-content" style={{ maxWidth: 400 }}>
                            <div className="modal-title">Оплата</div>

                            <div style={{ fontSize: 20, fontWeight: 800, textAlign: 'center', margin: '12px 0', color: 'var(--primary)' }}>
                                Итого: {cartTotal.toFixed(0)} ₸
                            </div>

                            <div className="form-group">
                                <label>Наличные (₸)</label>
                                <input className="form-control" type="number" inputMode="decimal"
                                    value={paidCash} onChange={(e) => setPaidCash(e.target.value)}
                                    placeholder="0" min="0" />
                            </div>

                            <div className="form-group">
                                <label>Kaspi (₸)</label>
                                <input className="form-control" type="number" inputMode="decimal"
                                    value={paidKaspi} onChange={(e) => setPaidKaspi(e.target.value)}
                                    placeholder="0" min="0" />
                            </div>

                            {debtAmt > 0 && (
                                <div style={{ background: 'rgba(220,38,38,0.08)', borderRadius: 8, padding: '10px 12px', marginBottom: 12 }}>
                                    <div style={{ fontSize: 14, fontWeight: 700, color: '#dc2626', marginBottom: 8 }}>
                                        В долг: {debtAmt.toFixed(0)} ₸
                                    </div>
                                    {isDriver ? (
                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                            <label>Магазин</label>
                                            <select className="form-control" value={customerId} onChange={(e) => setCustomerId(Number(e.target.value))}>
                                                <option value={0}>Выберите магазин</option>
                                                {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                            </select>
                                        </div>
                                    ) : (
                                        <div className="flex gap-2">
                                            <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                                                <label>Магазин</label>
                                                <select className="form-control" value={customerId} onChange={(e) => { setCustomerId(Number(e.target.value)); setCounterpartyId(0); }}>
                                                    <option value={0}>-</option>
                                                    {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                                </select>
                                            </div>
                                            <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                                                <label>Контрагент</label>
                                                <select className="form-control" value={counterpartyId} onChange={(e) => { setCounterpartyId(Number(e.target.value)); setCustomerId(0); }}>
                                                    <option value={0}>-</option>
                                                    {counterparties.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {isDriver && debtAmt <= 0 && (
                                <div className="form-group">
                                    <label>Магазин</label>
                                    <select className="form-control" value={customerId} onChange={(e) => setCustomerId(Number(e.target.value))}>
                                        <option value={0}>Выберите магазин</option>
                                        {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                    </select>
                                </div>
                            )}

                            {!isDriver && debtAmt <= 0 && (
                                <div className="flex gap-2 mb-3">
                                    <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                                        <label>Магазин</label>
                                        <select className="form-control" value={customerId} onChange={(e) => { setCustomerId(Number(e.target.value)); setCounterpartyId(0); }}>
                                            <option value={0}>-</option>
                                            {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                        </select>
                                    </div>
                                    <div className="form-group flex-1" style={{ marginBottom: 0 }}>
                                        <label>Контрагент</label>
                                        <select className="form-control" value={counterpartyId} onChange={(e) => { setCounterpartyId(Number(e.target.value)); setCustomerId(0); }}>
                                            <option value={0}>-</option>
                                            {counterparties.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                        </select>
                                    </div>
                                </div>
                            )}

                            <div style={{ background: 'var(--gray-50)', borderRadius: 8, padding: '10px 12px', margin: '8px 0' }}>
                                <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                    <span>Наличные:</span><strong>{cashAmt.toFixed(0)} ₸</strong>
                                </div>
                                <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                    <span>Kaspi:</span><strong>{kaspiAmt.toFixed(0)} ₸</strong>
                                </div>
                                <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--gray-200)', paddingTop: 4 }}>
                                    <span>Долг:</span>
                                    <strong style={{ color: debtAmt > 0 ? '#dc2626' : '#16a34a' }}>{debtAmt.toFixed(0)} ₸</strong>
                                </div>
                            </div>

                            <div className="flex gap-2 mt-4">
                                <button className="btn btn-outline flex-1" onClick={() => setPayModal(false)}>Отмена</button>
                                <button className="btn btn-primary flex-1" onClick={handleCheckout} disabled={saving}>
                                    {saving ? 'Оформление...' : 'Подтвердить'}
                                </button>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Sale Detail Modal */}
            {detailSale && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setDetailSale(null); }}>
                    <div className="modal-content" style={{ maxWidth: 450 }}>
                        <div className="modal-title">
                            Продажа #{detailSale.id}
                            <span className={`badge ${detailSale.status === 'confirmed' ? 'badge-confirmed' : 'badge-draft'}`}
                                style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                                {detailSale.status === 'confirmed' ? 'Оплачено' : detailSale.status}
                            </span>
                        </div>
                        <div className="text-sm text-muted" style={{ marginBottom: 8 }}>
                            {detailSale.customer_name ? `Клиент: ${detailSale.customer_name}` : detailSale.counterparty_name ? `Контрагент: ${detailSale.counterparty_name}` : 'Без клиента'} • {new Date(detailSale.created_at).toLocaleString('ru')}
                        </div>
                        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ borderBottom: '2px solid var(--gray-200)' }}>
                                    <th style={{ padding: '6px 4px', textAlign: 'left' }}>Товар</th>
                                    <th style={{ padding: '6px 4px', width: 60, textAlign: 'center' }}>Кол-во</th>
                                    <th style={{ padding: '6px 4px', width: 70, textAlign: 'right' }}>Цена</th>
                                    <th style={{ padding: '6px 4px', width: 80, textAlign: 'right' }}>Сумма</th>
                                </tr>
                            </thead>
                            <tbody>
                                {detailSale.items.map(it => (
                                    <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                                        <td style={{ padding: '6px 4px' }}>{it.product_name || `#${it.product_id}`}</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'center' }}>{it.qty}</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'right' }}>{it.price} ₸</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 600 }}>{it.total} ₸</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div style={{ background: 'var(--gray-50)', borderRadius: 8, padding: '10px 12px', margin: '12px 0' }}>
                            <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <span>Наличные:</span><strong>{detailSale.paid_cash} ₸</strong>
                            </div>
                            <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                <span>Kaspi:</span><strong>{detailSale.paid_kaspi} ₸</strong>
                            </div>
                            <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--gray-200)', paddingTop: 4 }}>
                                <span>Долг:</span>
                                <strong style={{ color: Number(detailSale.debt_amount) > 0 ? '#dc2626' : '#16a34a' }}>
                                    {detailSale.debt_amount} ₸
                                </strong>
                            </div>
                        </div>
                        <div className="sum-row" style={{ marginTop: 8 }}>
                            <span style={{ fontWeight: 700 }}>Итого:</span>
                            <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: 16 }}>{detailSale.total} ₸</span>
                        </div>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setDetailSale(null)}>Закрыть</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

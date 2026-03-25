import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Product, Category, Supplier, Receipt, PurchaseOrder } from '../../types/models';
import { Search, PackagePlus, FileBox, History, XCircle, Package, CheckCircle, Eye } from 'lucide-react';
import DateFilter, { getMonthStart, getToday } from '../../components/DateFilter';

const STORAGE_KEY = 'tovuq_receipt_prep';
const TTL_MS = 10 * 60 * 1000;

function loadPersisted<T>(key: string): T | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const { data, ts } = JSON.parse(raw);
        if (Date.now() - ts > TTL_MS) { localStorage.removeItem(key); return null; }
        return data as T;
    } catch { return null; }
}
function savePersisted<T>(key: string, data: T) {
    localStorage.setItem(key, JSON.stringify({ data, ts: Date.now() }));
}

interface PrepItem {
    product_id: number;
    product_name: string;
    unit: string;
    qty: number;
    price: number;
}

interface OrderItem {
    id: number;
    product_id: number;
    product_name: string;
    qty: number;
    price: number;
}

export default function ReceiptsPage() {
    const [tab, setTab] = useState<'create' | 'fromOrder' | 'history'>('create');
    const [products, setProducts] = useState<Product[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [receipts, setReceipts] = useState<Receipt[]>([]);
    const [histDateFrom, setHistDateFrom] = useState(getMonthStart());
    const [histDateTo, setHistDateTo] = useState(getToday());
    const [orders, setOrders] = useState<PurchaseOrder[]>([]);
    const [activeCat, setActiveCat] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [prepItems, setPrepItems] = useState<PrepItem[]>(() => loadPersisted<PrepItem[]>(STORAGE_KEY) || []);
    const [supplierId, setSupplierId] = useState<number | null>(null);
    const [supplierName, setSupplierName] = useState('');
    const [saving, setSaving] = useState(false);

    // Qty+Price modal for manual receipt
    const [qtyModal, setQtyModal] = useState<Product | null>(null);
    const [qtyValue, setQtyValue] = useState('');
    const [priceValue, setPriceValue] = useState('');

    // Order detail modal
    const [orderModal, setOrderModal] = useState<PurchaseOrder | null>(null);
    const [orderItems, setOrderItems] = useState<OrderItem[]>([]);

    // Payment modal
    const [paymentModal, setPaymentModal] = useState<{
        total: number;
        supplierId: number | null;
        supplierName?: string;
        items: { product_id: number; qty: number; price: number }[];
        fromOrderId?: number;
    } | null>(null);
    const [paidCash, setPaidCash] = useState('');
    const [paidKaspi, setPaidKaspi] = useState('');
    const [paidOffCash, setPaidOffCash] = useState('');

    // Details modal (history)
    const [detailModal, setDetailModal] = useState<Receipt | null>(null);

    useEffect(() => {
        api.get('/products').then((r) => setProducts(r.data));
        api.get('/categories').then((r) => setCategories(r.data));
        api.get('/suppliers').then((r) => setSuppliers(r.data));
    }, []);

    const loadHistory = () => {
        api.get('/receipts', { params: { date_from: histDateFrom, date_to: histDateTo } }).then((r) => setReceipts(r.data));
    };

    useEffect(() => {
        if (tab === 'fromOrder') {
            api.get('/purchase-orders').then((r) =>
                setOrders(r.data.filter((o: PurchaseOrder) => o.status === 'draft'))
            );
        }
        if (tab === 'history') {
            loadHistory();
        }
    }, [tab]);

    // Persist prepItems
    useEffect(() => {
        if (prepItems.length > 0) savePersisted(STORAGE_KEY, prepItems);
        else localStorage.removeItem(STORAGE_KEY);
    }, [prepItems]);

    const filtered = products.filter(p => {
        if (activeCat && p.category_id !== activeCat) return false;
        if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
    });

    const prepTotal = prepItems.reduce((s, i) => s + i.qty * i.price, 0);

    /* ----- Add item to prep list ----- */
    const addToPrepItems = () => {
        if (!qtyModal) return;
        const q = Number(qtyValue);
        const p = Number(priceValue);
        if (!q || q <= 0) return;

        const existing = prepItems.findIndex(i => i.product_id === qtyModal.id);
        if (existing >= 0) {
            const updated = [...prepItems];
            updated[existing].qty += q;
            updated[existing].price = p;
            setPrepItems(updated);
        } else {
            setPrepItems([...prepItems, {
                product_id: qtyModal.id,
                product_name: qtyModal.name,
                unit: qtyModal.unit,
                qty: q,
                price: p,
            }]);
        }
        closeQtyModal();
    };

    const closeQtyModal = () => {
        setQtyModal(null);
        setQtyValue('');
        setPriceValue('');
    };

    /* ----- Manual receipt → payment ----- */
    const handleCreateReceipt = () => {
        if (prepItems.length === 0 || (!supplierId && !supplierName.trim())) {
            alert('Выберите или введите поставщика и добавьте товары');
            return;
        }
        const total = prepItems.reduce((s, i) => s + i.qty * i.price, 0);
        setPaymentModal({
            total,
            supplierId,
            supplierName: supplierName.trim(),
            items: prepItems.map(i => ({ product_id: i.product_id, qty: i.qty, price: i.price })),
        });
        setPaidCash('');
        setPaidKaspi('');
    };

    /* ----- Order modal open ----- */
    const openOrderModal = (o: PurchaseOrder) => {
        setOrderModal(o);
        setOrderItems(o.items.map(it => ({
            id: it.id,
            product_id: it.product_id,
            product_name: it.product_name || '',
            qty: Number(it.qty),
            price: Number(it.price) || 0,
        })));
    };

    /* ----- Accept from order → payment ----- */
    const handleReceiveFromOrder = () => {
        if (!orderModal) return;
        const total = orderItems.reduce((s, i) => s + i.qty * i.price, 0);
        setPaymentModal({
            total,
            supplierId: orderModal.supplier_id,
            items: orderItems.map(i => ({ product_id: i.product_id, qty: i.qty, price: i.price })),
            fromOrderId: orderModal.id,
        });
        setPaidCash('');
        setPaidKaspi('');
        setOrderModal(null);
    };

    /* ----- Submit receipt with payment (single receipt, no cancel hack) ----- */
    const submitReceipt = async () => {
        if (!paymentModal) return;
        setSaving(true);
        try {
            // Create a single receipt (for both manual and from-order)
            const res = await api.post('/receipts', {
                supplier_id: paymentModal.supplierId,
                supplier_name: paymentModal.supplierName || null,
                purchase_order_id: paymentModal.fromOrderId || null,
                items: paymentModal.items.map(i => ({
                    product_id: i.product_id,
                    qty: i.qty,
                    price: i.price,
                })),
            });
            const receiptId = res.data.id;

            // Confirm with payment
            await api.post(`/receipts/${receiptId}/confirm`, {
                paid_cash: Number(paidCash) || 0,
                paid_kaspi: Number(paidKaspi) || 0,
                paid_off_cash: Number(paidOffCash) || 0,
            });

            // If from order — confirm already sets it to RECEIVED, nothing to do here

            setPaymentModal(null);
            setPrepItems([]);
            setSupplierId(null);
            setSupplierName('');
            setPaidCash('');
            setPaidKaspi('');
            setPaidOffCash('');
            setTab('history');
            api.get('/suppliers').then((r) => setSuppliers(r.data));
            api.get('/receipts').then((r) => setReceipts(r.data));
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        } finally {
            setSaving(false);
        }
    };

    const handleCancelReceipt = async (rid: number) => {
        if (!confirm('Отменить приход?')) return;
        try {
            await api.post(`/receipts/${rid}/cancel`);
            api.get('/receipts').then((r) => setReceipts(r.data));
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        }
    };

    const statusLabel = (s: string) => {
        if (s === 'draft') return 'Черновик';
        if (s === 'confirmed') return 'Принят';
        if (s === 'cancelled') return 'Отменён';
        return s;
    };

    const getSupplierDebt = (sid: number | null | undefined): number => {
        if (!sid) return 0;
        const s = suppliers.find(s => s.id === sid);
        return Number(s?.debt) || 0;
    };

    return (
        <div>
            <div className="page-header"><h2>Приход товара</h2></div>

            <div className="page-tabs page-tabs-sticky">
                <button className={`page-tab ${tab === 'create' ? 'active' : ''}`} onClick={() => setTab('create')}>
                    <PackagePlus size={16} /> Приход
                    {prepItems.length > 0 && <span className="tab-badge">{prepItems.length}</span>}
                </button>
                <button className={`page-tab ${tab === 'fromOrder' ? 'active' : ''}`} onClick={() => setTab('fromOrder')}>
                    <FileBox size={16} /> Из заказа
                </button>
                <button className={`page-tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
                    <History size={16} /> История
                </button>
            </div>

            {/* ===== TAB: Manual Create ===== */}
            {tab === 'create' && (
                <div>
                    <div className="form-group">
                        <label>Поставщик</label>
                        <input
                            type="text"
                            list="suppliers-list"
                            className="form-control"
                            placeholder="Выберите или введите поставщика..."
                            value={supplierName}
                            onChange={(e) => {
                                const val = e.target.value;
                                setSupplierName(val);
                                const found = suppliers.find(s => s.name === val);
                                setSupplierId(found ? found.id : null);
                            }}
                        />
                        <datalist id="suppliers-list">
                            {suppliers.map(s => (
                                <option key={s.id} value={s.name} />
                            ))}
                        </datalist>
                    </div>

                    {prepItems.length > 0 && (
                        <div style={{ marginBottom: 20 }}>
                            {prepItems.map((it, idx) => (
                                <div key={idx} className="card">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <span className="font-bold">{it.product_name}</span>
                                            <span className="text-muted text-sm"> — {it.qty} × {it.price} ₸</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span style={{ fontWeight: 700 }}>{(it.qty * it.price).toFixed(0)} ₸</span>
                                            <button className="btn btn-ghost btn-sm"
                                                onClick={() => setPrepItems(prepItems.filter((_, i) => i !== idx))}
                                                style={{ color: 'var(--danger)' }}>
                                                <XCircle size={16} />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            <div className="sum-row">
                                <span>Итого:</span><span>{prepTotal.toFixed(0)} ₸</span>
                            </div>
                            <button className="btn btn-primary btn-block mt-2" onClick={handleCreateReceipt}>
                                Принять
                            </button>
                        </div>
                    )}

                    <div style={{ position: 'sticky', top: 115, background: '#f8fafc', paddingBottom: 8, zIndex: 15, margin: '0 -16px', paddingLeft: 16, paddingRight: 16 }}>
                        <div className="search-bar" style={{ marginBottom: 12 }}>
                            <span className="search-icon"><Search size={16} /></span>
                            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск товара..." />
                        </div>

                        <div className="category-tabs" style={{ display: 'flex', overflowX: 'auto', whiteSpace: 'nowrap', paddingBottom: 4, scrollbarWidth: 'none' }}>
                            <button className={`category-tab ${!activeCat ? 'active' : ''}`} onClick={() => setActiveCat(null)} style={{ flexShrink: 0 }}>Все</button>
                            {categories.map(c => (
                                <button key={c.id} className={`category-tab ${activeCat === c.id ? 'active' : ''}`}
                                    onClick={() => setActiveCat(c.id)} style={{ flexShrink: 0 }}>{c.name}</button>
                            ))}
                        </div>
                    </div>

                    <div className="product-grid">
                        {filtered.map(p => (
                            <div key={p.id} className="product-card" onClick={() => {
                                setQtyModal(p);
                                setQtyValue(p.unit === 'pcs' ? '1' : '');
                                setPriceValue('');
                            }}>
                                <div className="product-name">{p.name}</div>
                                {p.sale_price > 0 && (
                                    <div style={{ fontSize: 11, color: 'var(--gray-400)', marginTop: 2 }}>Прод: {Number(p.sale_price).toLocaleString('ru-RU')} ₸</div>
                                )}
                            </div>
                        ))}
                    </div>

                    {filtered.length === 0 && (
                        <div className="empty-state">
                            <div className="empty-icon"><Package size={48} strokeWidth={1} /></div>
                            <div>Нет товаров</div>
                        </div>
                    )}
                </div>
            )}

            {/* ===== TAB: From Order ===== */}
            {tab === 'fromOrder' && (
                <div>
                    {orders.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><FileBox size={48} strokeWidth={1} /></div>
                            <div>Нет ожидающих заказов</div>
                        </div>
                    ) : orders.map(o => (
                        <div key={o.id} className="card" style={{ cursor: 'pointer' }} onClick={() => openOrderModal(o)}>
                            <div className="card-header">
                                <span className="card-title">Заказ #{o.id}</span>
                                <span className="badge badge-draft">Ожидает</span>
                            </div>
                            <div className="card-subtitle">
                                {o.supplier_name || '-'} • {o.items.length} поз.
                            </div>
                            <div className="text-xs text-muted">{new Date(o.created_at).toLocaleString('ru')}</div>
                        </div>
                    ))}
                </div>
            )}

            {/* ===== TAB: History ===== */}
            {tab === 'history' && (
                <div>
                    <DateFilter 
                        dateFrom={histDateFrom} 
                        dateTo={histDateTo} 
                        setDateFrom={setHistDateFrom} 
                        setDateTo={setHistDateTo} 
                        onApply={loadHistory} 
                    />

                    {receipts.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><History size={48} strokeWidth={1} /></div>
                            <div>Нет записей</div>
                        </div>
                    ) : receipts.map(r => (
                        <div key={r.id} className="card">
                            <div className="card-header">
                                <span className="card-title">Приход #{r.id}</span>
                                <span className={`badge ${r.status === 'confirmed' ? 'badge-confirmed' : r.status === 'cancelled' ? 'badge-cancelled' : 'badge-draft'}`}>
                                    {statusLabel(r.status)}
                                </span>
                            </div>
                            <div className="card-subtitle">
                                {r.supplier_name || '-'} • {r.items.length} поз. • {r.total} ₸
                            </div>
                            <div className="text-xs text-muted">{new Date(r.created_at).toLocaleString('ru')}</div>
                            <div className="flex gap-2 mt-2">
                                <button className="btn btn-outline btn-sm" onClick={() => setDetailModal(r)}>
                                    <Eye size={14} /> Подробнее
                                </button>
                                {r.status === 'draft' && (
                                    <button className="btn btn-ghost btn-sm" onClick={() => handleCancelReceipt(r.id)} style={{ color: 'var(--danger)' }}>
                                        <XCircle size={14} /> Отменить
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ===== Qty + Price Modal ===== */}
            {qtyModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) closeQtyModal(); }}>
                    <div className="modal-content">
                        <div className="modal-title">{qtyModal.name}</div>
                        {qtyModal.sale_price > 0 && (
                            <div style={{ fontSize: 12, color: 'var(--gray-400)', marginBottom: 8 }}>Продажная цена: {Number(qtyModal.sale_price).toLocaleString('ru-RU')} ₸</div>
                        )}
                        <div className="form-group">
                            <label>Количество ({qtyModal.unit === 'kg' ? 'кг' : 'шт'})</label>
                            <input
                                className="form-control"
                                type="number"
                                inputMode="decimal"
                                value={qtyValue}
                                onChange={(e) => setQtyValue(e.target.value)}
                                step={qtyModal.unit === 'kg' ? '0.1' : '1'}
                                min="0"
                                autoFocus
                            />
                        </div>
                        <div className="form-group">
                            <label>Закупочная цена (₸)</label>
                            <input
                                className="form-control"
                                type="number"
                                inputMode="decimal"
                                value={priceValue}
                                onChange={(e) => setPriceValue(e.target.value)}
                                min="0"
                            />
                        </div>
                        {Number(qtyValue) > 0 && Number(priceValue) > 0 && (
                            <div style={{ textAlign: 'right', fontWeight: 700, fontSize: 18, color: 'var(--primary)', marginBottom: 12 }}>
                                = {(Number(qtyValue) * Number(priceValue)).toFixed(0)} ₸
                            </div>
                        )}
                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={closeQtyModal}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={addToPrepItems}
                                disabled={!qtyValue || Number(qtyValue) <= 0}>
                                Добавить
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Order Items Modal (from order) ===== */}
            {orderModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setOrderModal(null); }}>
                    <div className="modal-content" style={{ maxWidth: 500 }}>
                        <div className="modal-title">Заказ #{orderModal.id} — {orderModal.supplier_name}</div>
                        {(() => {
                            const debt = getSupplierDebt(orderModal.supplier_id);
                            return debt > 0 ? (
                                <div style={{ background: 'rgba(220,38,38,0.08)', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 13, color: '#dc2626' }}>
                                    Текущий долг поставщику: <strong>{debt} ₸</strong>
                                </div>
                            ) : null;
                        })()}
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ borderBottom: '2px solid var(--gray-200)' }}>
                                        <th style={{ padding: '6px 4px', textAlign: 'left' }}>Товар</th>
                                        <th style={{ padding: '6px 4px', width: 80 }}>Кол-во</th>
                                        <th style={{ padding: '6px 4px', width: 90 }}>Цена</th>
                                        <th style={{ padding: '6px 4px', width: 80, textAlign: 'right' }}>Сумма</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {orderItems.map((it, idx) => (
                                        <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                                            <td style={{ padding: '6px 4px', fontSize: 12 }}>
                                                {it.product_name}
                                                {(() => { const pr = products.find(p => p.id === it.product_id); return pr && pr.sale_price > 0 ? <div style={{ fontSize: 10, color: 'var(--gray-400)' }}>Прод: {Number(pr.sale_price).toLocaleString('ru-RU')} ₸</div> : null; })()}
                                            </td>
                                            <td style={{ padding: '4px' }}>
                                                <input type="number" className="form-control" value={it.qty}
                                                    onChange={e => {
                                                        const a = [...orderItems];
                                                        a[idx].qty = Number(e.target.value);
                                                        setOrderItems(a);
                                                    }}
                                                    style={{ padding: '4px 6px', fontSize: 13, textAlign: 'center' }} />
                                            </td>
                                            <td style={{ padding: '4px' }}>
                                                <input type="number" className="form-control" value={it.price}
                                                    onChange={e => {
                                                        const a = [...orderItems];
                                                        a[idx].price = Number(e.target.value);
                                                        setOrderItems(a);
                                                    }}
                                                    style={{ padding: '4px 6px', fontSize: 13, textAlign: 'center' }} />
                                            </td>
                                            <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 600 }}>
                                                {(it.qty * it.price).toFixed(0)} ₸
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="sum-row" style={{ marginTop: 12 }}>
                            <span style={{ fontWeight: 700 }}>Итого:</span>
                            <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: 18 }}>
                                {orderItems.reduce((s, i) => s + i.qty * i.price, 0).toFixed(0)} ₸
                            </span>
                        </div>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setOrderModal(null)}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handleReceiveFromOrder}>
                                <CheckCircle size={16} /> Принять
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Payment Modal ===== */}
            {paymentModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setPaymentModal(null); }}>
                    <div className="modal-content" style={{ maxWidth: 380 }}>
                        <div className="modal-title">Оплата поставщику</div>

                        {(() => {
                            const existingDebt = getSupplierDebt(paymentModal.supplierId);
                            return existingDebt > 0 ? (
                                <div style={{ background: 'rgba(220,38,38,0.08)', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: 13, color: '#dc2626' }}>
                                    Текущий долг: <strong>{existingDebt} ₸</strong>
                                </div>
                            ) : null;
                        })()}

                        <div style={{ fontSize: 18, fontWeight: 700, textAlign: 'center', margin: '12px 0', color: 'var(--primary)' }}>
                            Сумма прихода: {paymentModal.total.toFixed(0)} ₸
                        </div>

                        <div className="form-group">
                            <label>Наличные (₸)</label>
                            <input className="form-control" type="number" inputMode="decimal"
                                value={paidCash} onChange={(e) => setPaidCash(e.target.value)} min="0" placeholder="0" />
                        </div>

                        <div className="form-group">
                            <label>Каспи (₸)</label>
                            <input className="form-control" type="number" inputMode="decimal"
                                value={paidKaspi} onChange={(e) => setPaidKaspi(e.target.value)} min="0" placeholder="0" />
                        </div>

                        <div className="form-group">
                            <label>Перевод / Без кассы (₸)</label>
                            <input className="form-control" type="number" inputMode="decimal"
                                value={paidOffCash} onChange={(e) => setPaidOffCash(e.target.value)} min="0" placeholder="0" />
                        </div>

                        {(() => {
                            const existingDebt = Number(getSupplierDebt(paymentModal.supplierId)) || 0;
                            const receiptTotal = Number(paymentModal.total) || 0;
                            const paid = (Number(paidCash) || 0) + (Number(paidKaspi) || 0) + (Number(paidOffCash) || 0);
                            const receiptDebt = receiptTotal - paid;
                            const totalDebtAfter = existingDebt + receiptDebt;
                            return (
                                <div style={{ background: 'var(--gray-50)', borderRadius: 8, padding: '10px 12px', margin: '8px 0' }}>
                                    <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                        <span>Долг по этому приходу:</span>
                                        <strong style={{ color: receiptDebt > 0 ? '#dc2626' : '#16a34a' }}>
                                            {(Number(receiptDebt) || 0).toFixed(0)} ₸
                                        </strong>
                                    </div>
                                    {existingDebt > 0 && (
                                        <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between', paddingTop: 4, borderTop: '1px solid var(--gray-200)' }}>
                                            <span>Общий долг после прихода:</span>
                                            <strong style={{ color: '#dc2626' }}>
                                                {(Number(totalDebtAfter) || 0).toFixed(0)} ₸
                                            </strong>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}

                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setPaymentModal(null)}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={submitReceipt} disabled={saving}>
                                {saving ? 'Сохранение...' : 'Подтвердить'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===== Detail Modal (history) ===== */}
            {detailModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setDetailModal(null); }}>
                    <div className="modal-content" style={{ maxWidth: 450 }}>
                        <div className="modal-title">
                            Приход #{detailModal.id}
                            <span className={`badge ${detailModal.status === 'confirmed' ? 'badge-confirmed' : detailModal.status === 'cancelled' ? 'badge-cancelled' : 'badge-draft'}`}
                                style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                                {statusLabel(detailModal.status)}
                            </span>
                        </div>
                        <div className="text-sm text-muted" style={{ marginBottom: 8 }}>
                            {detailModal.supplier_name || '-'} • {new Date(detailModal.created_at).toLocaleString('ru')}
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
                                {detailModal.items.map(it => (
                                    <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                                        <td style={{ padding: '6px 4px' }}>{it.product_name || `#${it.product_id}`}</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'center' }}>{it.qty}</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'right' }}>{it.price} ₸</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 600 }}>{it.total} ₸</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="sum-row" style={{ marginTop: 8 }}>
                            <span style={{ fontWeight: 700 }}>Итого:</span>
                            <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: 16 }}>{detailModal.total} ₸</span>
                        </div>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setDetailModal(null)}>Закрыть</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

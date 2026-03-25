import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Product, Category, Supplier, PurchaseOrder } from '../../types/models';
import { Search, ClipboardList, Package, History, XCircle, Printer, Eye } from 'lucide-react';
import DateFilter, { getMonthStart, getToday } from '../../components/DateFilter';

const STORAGE_KEY = 'tovuq_po_prep';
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
}

export default function PurchaseOrdersPage() {
    const [tab, setTab] = useState<'create' | 'ready' | 'history'>('create');
    const [products, setProducts] = useState<Product[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [orders, setOrders] = useState<PurchaseOrder[]>([]);
    const [activeCat, setActiveCat] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [prepItems, setPrepItems] = useState<PrepItem[]>(() => loadPersisted<PrepItem[]>(STORAGE_KEY) || []);
    const [supplierId, setSupplierId] = useState(0);
    const [saving, setSaving] = useState(false);
    const [detailModal, setDetailModal] = useState<PurchaseOrder | null>(null);
    const [histDateFrom, setHistDateFrom] = useState(getMonthStart());
    const [histDateTo, setHistDateTo] = useState(getToday());

    // Qty modal (no price)
    const [qtyModal, setQtyModal] = useState<Product | null>(null);
    const [qty, setQty] = useState('');

    useEffect(() => {
        api.get('/products').then((r) => setProducts(r.data));
        api.get('/categories').then((r) => setCategories(r.data));
        api.get('/suppliers').then((r) => setSuppliers(r.data));
    }, []);

    const loadHistory = () => {
        api.get('/purchase-orders', { params: { date_from: histDateFrom, date_to: histDateTo } }).then((r) => setOrders(r.data));
    };

    useEffect(() => {
        if (tab === 'history') {
            loadHistory();
        } else if (tab === 'ready') {
            api.get('/purchase-orders').then((r) => setOrders(r.data));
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

    const addToPrepItems = () => {
        if (!qtyModal || !qty || Number(qty) <= 0) return;
        const existing = prepItems.findIndex(i => i.product_id === qtyModal.id);
        if (existing >= 0) {
            const updated = [...prepItems];
            updated[existing].qty += Number(qty);
            setPrepItems(updated);
        } else {
            setPrepItems([...prepItems, {
                product_id: qtyModal.id,
                product_name: qtyModal.name,
                unit: qtyModal.unit,
                qty: Number(qty),
            }]);
        }
        setQtyModal(null);
        setQty('');
    };

    const removePrepItem = (idx: number) => {
        setPrepItems(prepItems.filter((_, i) => i !== idx));
    };

    const handleCreateOrder = async () => {
        if (prepItems.length === 0 || !supplierId) {
            alert('Выберите поставщика и добавьте товары');
            return;
        }
        setSaving(true);
        try {
            await api.post('/purchase-orders', {
                supplier_id: supplierId,
                items: prepItems.map(i => ({ product_id: i.product_id, qty: i.qty, price: 0 })),
            });
            setPrepItems([]);
            setSupplierId(0);
            setTab('ready');
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        } finally {
            setSaving(false);
        }
    };

    const handleCancel = async (oid: number) => {
        if (!confirm('Отменить заказ?')) return;
        try {
            await api.post(`/purchase-orders/${oid}/cancel`);
            api.get('/purchase-orders').then((r) => setOrders(r.data));
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        }
    };

    const printOrder = (o: PurchaseOrder) => {
        const win = window.open('', '_blank');
        if (!win) return;
        win.document.write(`<html><head><title>Заказ #${o.id}</title>
            <style>body{font-family:Arial,sans-serif;padding:20px;font-size:12px}
            table{width:100%;border-collapse:collapse;margin:12px 0}
            th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
            th{background:#f3f4f6;font-weight:600}
            h2{text-align:center;font-size:16px}</style></head><body>`);
        win.document.write(`<h2>Заказ поставщику #${o.id}</h2>`);
        win.document.write(`<p>Поставщик: ${o.supplier_name || '-'}</p>`);
        win.document.write(`<p>Дата: ${new Date(o.created_at).toLocaleString('ru')}</p>`);
        win.document.write('<table><tr><th>№</th><th>Товар</th><th>Кол-во</th></tr>');
        o.items.forEach((it, i) => {
            win.document.write(`<tr><td>${i + 1}</td><td>${it.product_name}</td><td>${it.qty}</td></tr>`);
        });
        win.document.write('</table></body></html>');
        win.document.close();
        win.print();
    };

    const drafts = orders.filter(o => o.status === 'draft');
    const other = orders.filter(o => o.status !== 'draft');

    return (
        <div>
            <div className="page-header">
                <h2>Заказы поставщикам</h2>
            </div>

            <div className="page-tabs page-tabs-sticky">
                <button className={`page-tab ${tab === 'create' ? 'active' : ''}`} onClick={() => setTab('create')}>
                    <ClipboardList size={16} /> Заказ
                    {prepItems.length > 0 && <span className="tab-badge">{prepItems.length}</span>}
                </button>
                <button className={`page-tab ${tab === 'ready' ? 'active' : ''}`} onClick={() => setTab('ready')}>
                    <Package size={16} /> Готово
                    {drafts.length > 0 && <span className="tab-badge">{drafts.length}</span>}
                </button>
                <button className={`page-tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
                    <History size={16} /> История
                </button>
            </div>

            {/* TAB: Create Order */}
            {tab === 'create' && (
                <div>
                    <div className="form-group">
                        <label>Поставщик</label>
                        <select className="form-control" value={supplierId} onChange={(e) => setSupplierId(Number(e.target.value))}>
                            <option value={0}>Выберите поставщика</option>
                            {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                    </div>

                    {prepItems.length > 0 && (
                        <div style={{ marginBottom: 20 }}>
                            {prepItems.map((it, idx) => (
                                <div key={idx} className="card">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <span className="font-bold">{it.product_name}</span>
                                            <span className="text-muted text-sm"> — {it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}</span>
                                        </div>
                                        <button className="btn btn-ghost btn-sm" onClick={() => removePrepItem(idx)} style={{ color: 'var(--danger)' }}>
                                            <XCircle size={16} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                            <button className="btn btn-primary btn-block mt-2" onClick={handleCreateOrder} disabled={saving}>
                                {saving ? 'Отправка...' : 'Оформить заказ'}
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
                                setQty(p.unit === 'pcs' ? '1' : '');
                            }}>
                                <div className="product-name">{p.name}</div>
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

            {/* TAB: Ready (drafts) */}
            {tab === 'ready' && (
                <div>
                    {drafts.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><Package size={48} strokeWidth={1} /></div>
                            <div>Нет ожидающих заказов</div>
                        </div>
                    ) : drafts.map(o => (
                        <div key={o.id} className="card">
                            <div className="card-header">
                                <span className="card-title">Заказ #{o.id}</span>
                                <span className="badge badge-draft">Черновик</span>
                            </div>
                            <div className="card-subtitle">
                                {o.supplier_name || '-'} • {o.items.length} поз.
                            </div>
                            <div className="text-xs text-muted">{new Date(o.created_at).toLocaleString('ru')}</div>
                            <div style={{ marginTop: 8 }}>
                                {o.items.map(it => (
                                    <div key={it.id} className="text-sm" style={{ padding: '2px 0' }}>
                                        • {it.product_name} — {it.qty}
                                    </div>
                                ))}
                            </div>
                            <div className="flex gap-2 mt-4">
                                <button className="btn btn-outline btn-sm flex-1" onClick={() => printOrder(o)}>
                                    <Printer size={14} /> Печать
                                </button>
                                <button className="btn btn-ghost btn-sm" onClick={() => handleCancel(o.id)} style={{ color: 'var(--danger)' }}>
                                    <XCircle size={14} /> Отменить
                                </button>
                            </div>
                        </div>
                    ))}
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

                    {other.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><History size={48} strokeWidth={1} /></div>
                            <div>Нет записей</div>
                        </div>
                    ) : other.map(o => (
                        <div key={o.id} className="card">
                            <div className="card-header">
                                <span className="card-title">Заказ #{o.id}</span>
                                <span className={`badge ${o.status === 'confirmed' ? 'badge-confirmed' : o.status === 'cancelled' ? 'badge-cancelled' : 'badge-sent'}`}>
                                    {o.status === 'received' ? 'Получен' : o.status === 'cancelled' ? 'Отменён' : o.status}
                                </span>
                            </div>
                            <div className="card-subtitle">
                                {o.supplier_name || '-'} • {o.items.length} поз.
                            </div>
                            <div className="text-xs text-muted">{new Date(o.created_at).toLocaleString('ru')}</div>
                            <div className="flex gap-2 mt-2">
                                <button className="btn btn-outline btn-sm" onClick={() => setDetailModal(o)}>
                                    <Eye size={14} /> Подробнее
                                </button>
                                <button className="btn btn-outline btn-sm" onClick={() => printOrder(o)}>
                                    <Printer size={14} /> Печать
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Qty Modal (no price) */}
            {qtyModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setQtyModal(null); setQty(''); } }}>
                    <div className="modal-content">
                        <div className="modal-title">{qtyModal.name}</div>
                        <div className="form-group">
                            <label>Количество ({qtyModal.unit === 'kg' ? 'кг' : 'шт'})</label>
                            <input className="form-control" type="number" value={qty} onChange={(e) => setQty(e.target.value)}
                                step={qtyModal.unit === 'kg' ? '0.1' : '1'} min="0" autoFocus />
                        </div>
                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={() => { setQtyModal(null); setQty(''); }}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={addToPrepItems}>ОК</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Detail Modal */}
            {detailModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setDetailModal(null); }}>
                    <div className="modal-content" style={{ maxWidth: 450 }}>
                        <div className="modal-title">
                            Заказ #{detailModal.id}
                            <span className={`badge ${detailModal.status === 'draft' ? 'badge-draft' : detailModal.status === 'cancelled' ? 'badge-cancelled' : 'badge-confirmed'}`}
                                style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                                {detailModal.status === 'draft' ? 'Черновик' : detailModal.status === 'cancelled' ? 'Отменён' : detailModal.status === 'received' ? 'Получен' : detailModal.status}
                            </span>
                        </div>
                        <div className="text-sm text-muted" style={{ marginBottom: 8 }}>
                            {detailModal.supplier_name || '-'} • {new Date(detailModal.created_at).toLocaleString('ru')}
                        </div>
                        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ borderBottom: '2px solid var(--gray-200)' }}>
                                    <th style={{ padding: '6px 4px', textAlign: 'left' }}>Товар</th>
                                    <th style={{ padding: '6px 4px', width: 80, textAlign: 'center' }}>Кол-во</th>
                                </tr>
                            </thead>
                            <tbody>
                                {detailModal.items.map(it => (
                                    <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                                        <td style={{ padding: '6px 4px' }}>{it.product_name || `#${it.product_id}`}</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'center' }}>{it.qty}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => printOrder(detailModal)}>
                                <Printer size={14} /> Печать
                            </button>
                            <button className="btn btn-outline flex-1" onClick={() => setDetailModal(null)}>Закрыть</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

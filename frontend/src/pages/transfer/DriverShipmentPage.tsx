import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Product, Category, StockItem } from '../../types/models';
import { Search, Package, Truck, Clock, XCircle, CheckCircle, Plus, History, Eye } from 'lucide-react';
import DateFilter, { getMonthStart, getToday } from '../../components/DateFilter';

interface PrepItem {
    product_id: number;
    product_name: string;
    unit: string;
    qty: number;
}

interface PendingTransfer {
    id: number;
    status: string;
    created_at: string;
    items: { id: number; product_id: number; product_name: string; unit: string; qty: number }[];
}

export default function DriverShipmentPage() {
    const [tab, setTab] = useState<'request' | 'pending' | 'history'>('request');
    const [products, setProducts] = useState<Product[]>([]);
    const [stock, setStock] = useState<StockItem[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [activeCat, setActiveCat] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [prepItems, setPrepItems] = useState<PrepItem[]>([]);
    const [saving, setSaving] = useState(false);

    // Pending/History transfers
    const [transfers, setTransfers] = useState<PendingTransfer[]>([]);
    const [detailTransfer, setDetailTransfer] = useState<PendingTransfer | null>(null);

    // Qty modal
    const [qtyModal, setQtyModal] = useState<Product | null>(null);
    const [qty, setQty] = useState('');
    const [histDateFrom, setHistDateFrom] = useState(getMonthStart());
    const [histDateTo, setHistDateTo] = useState(getToday());

    useEffect(() => {
        api.get('/products').then(r => setProducts(r.data));
        api.get('/categories').then(r => setCategories(r.data));
        api.get('/stock').then(r => setStock(r.data));
    }, []);

    const loadTransfers = () => {
        // Backend /transfers endpoint returns only the driver's transfers if they are a driver
        if (tab === 'history') {
            api.get('/transfers/my', { params: { date_from: histDateFrom, date_to: histDateTo } }).then(r => setTransfers(r.data));
        } else {
            api.get('/transfers/my').then(r => setTransfers(r.data));
        }
    };

    useEffect(() => {
        if (tab === 'pending') {
            api.get('/transfers/my').then(r => setTransfers(r.data));
        } else if (tab === 'history') {
            loadTransfers();
        }
    }, [tab]);

    const getStockQty = (pid: number) => {
        const s = stock.find(i => i.product_id === pid);
        return s ? s.qty : 0;
    };

    const filtered = products.filter(p => {
        if (activeCat && p.category_id !== activeCat) return false;
        if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
        return getStockQty(p.id) > 0;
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

    const handleSubmitRequest = async () => {
        if (prepItems.length === 0) {
            alert('Добавьте товары');
            return;
        }
        setSaving(true);
        try {
            await api.post('/transfers', {
                driver_user_id: 0,  // backend will use current_user.id for drivers
                items: prepItems.map(i => ({ product_id: i.product_id, qty: i.qty })),
            });
            setPrepItems([]);
            alert('Заявка отправлена! Ожидайте подтверждения.');
            setTab('pending');
            loadTransfers();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при отправке заявки');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div>
            <div className="page-header">
                <h2>Отгрузить товар</h2>
            </div>

            <div className="page-tabs" style={{ marginBottom: 12 }}>
                <button className={`page-tab ${tab === 'request' ? 'active' : ''}`}
                    onClick={() => setTab('request')}>
                    <Plus size={14} /> Заявка
                    {prepItems.length > 0 && <span className="tab-badge">{prepItems.length}</span>}
                </button>
                <button className={`page-tab ${tab === 'pending' ? 'active' : ''}`}
                    onClick={() => setTab('pending')}>
                    <Clock size={14} /> Мои заявки
                    {transfers.filter(p => p.status === 'pending').length > 0 &&
                        <span className="tab-badge">{transfers.filter(p => p.status === 'pending').length}</span>}
                </button>
                <button className={`page-tab ${tab === 'history' ? 'active' : ''}`}
                    onClick={() => setTab('history')}>
                    <History size={14} /> История
                </button>
            </div>

            {/* TAB: Create shipment request */}
            {tab === 'request' && (
                <div>
                    {/* Selected items */}
                    {prepItems.length > 0 && (
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--primary)' }}>
                                Выбранные товары ({prepItems.length})
                            </div>
                            {prepItems.map((it, idx) => (
                                <div key={idx} className="card" style={{ marginBottom: 6 }}>
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <span className="font-bold" style={{ fontSize: 13 }}>{it.product_name}</span>
                                            <span className="text-muted text-sm"> — {it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}</span>
                                        </div>
                                        <button className="btn btn-ghost btn-sm" onClick={() => removePrepItem(idx)} style={{ color: 'var(--danger)' }}>
                                            <XCircle size={16} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                            <button className="btn btn-primary btn-block mt-2" onClick={handleSubmitRequest} disabled={saving}>
                                {saving ? 'Отправка...' : `Отправить заявку (${prepItems.length} поз.)`}
                            </button>
                        </div>
                    )}

                    {/* Product search & categories */}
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

                    {/* Product grid */}
                    <div className="product-grid" style={{ marginTop: 25 }}>
                        {filtered.map(p => (
                            <div key={p.id} className="product-card" onClick={() => {
                                setQtyModal(p);
                                setQty(p.unit === 'pcs' ? '1' : '');
                            }}>
                                <div className="product-name">{p.name}</div>
                                <div className="product-stock">Ост: {getStockQty(p.id)} {p.unit === 'kg' ? 'кг' : 'шт'}</div>
                            </div>
                        ))}
                    </div>

                    {filtered.length === 0 && (
                        <div className="empty-state">
                            <div className="empty-icon"><Package size={48} strokeWidth={1} /></div>
                            <div>Нет товаров на складе</div>
                        </div>
                    )}
                </div>
            )}

            {/* TAB: Pending requests */}
            {tab === 'pending' && (
                <div style={{ marginTop: 15 }}>
                    {transfers.filter(t => t.status === 'pending').length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><Clock size={48} strokeWidth={1} /></div>
                            <div>Нет активных заявок</div>
                        </div>
                    ) : transfers.filter(t => t.status === 'pending').map(t => (
                        <div key={t.id} className="card">
                            <div className="card-header">
                                <span className="card-title">Заявка #{t.id}</span>
                                <span className="badge badge-draft">⏳ Ожидание</span>
                            </div>
                            <div className="text-xs text-muted" style={{ marginBottom: 6 }}>{new Date(t.created_at).toLocaleString('ru')}</div>
                            <div style={{ marginTop: 6 }}>
                                {t.items.map(it => {
                                    const pName = it.product_name || products.find(p => p.id === it.product_id)?.name || `Товар #${it.product_id}`;
                                    return (
                                        <div key={it.id} className="text-sm" style={{ padding: '3px 0' }}>
                                            • {pName} — {it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* TAB: History */}
            {tab === 'history' && (
                <div style={{ marginTop: 15 }}>
                    <DateFilter 
                        dateFrom={histDateFrom} 
                        dateTo={histDateTo} 
                        setDateFrom={setHistDateFrom} 
                        setDateTo={setHistDateTo} 
                        onApply={loadTransfers} 
                    />

                    {transfers.filter(t => t.status !== 'pending' && t.status !== 'draft').length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><History size={48} strokeWidth={1} /></div>
                            <div>История пуста</div>
                        </div>
                    ) : transfers.filter(t => t.status !== 'pending' && t.status !== 'draft').map(t => (
                        <div key={t.id} className="card">
                            <div className="card-header">
                                <span className="card-title">Заявка #{t.id}</span>
                                <span className={`badge ${t.status === 'confirmed' ? 'badge-confirmed' : 'badge-cancelled'}`}>
                                    {t.status === 'confirmed' ? '✅ Одобрено' : '❌ Отклонено'}
                                </span>
                            </div>
                            <div className="text-xs text-muted" style={{ marginBottom: 8 }}>{new Date(t.created_at).toLocaleString('ru')}</div>
                            
                            <button className="btn btn-outline btn-sm btn-block" onClick={() => setDetailTransfer(t)}>
                                <Eye size={14} /> Подробнее ({t.items.length} поз.)
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* History Detail Modal */}
            {detailTransfer && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setDetailTransfer(null); }}>
                    <div className="modal-content">
                        <div className="modal-title">
                            Заявка #{detailTransfer.id}
                            <span className={`badge float-right ${detailTransfer.status === 'confirmed' ? 'badge-confirmed' : 'badge-cancelled'}`}>
                                {detailTransfer.status === 'confirmed' ? '✅ Одобрено' : '❌ Отклонено'}
                            </span>
                        </div>
                        <div className="text-sm text-muted mb-4">{new Date(detailTransfer.created_at).toLocaleString('ru')}</div>
                        <table className="table-simple">
                            <thead>
                                <tr>
                                    <th>Товар</th>
                                    <th>Ед.</th>
                                    <th>Кол-во</th>
                                </tr>
                            </thead>
                            <tbody>
                                {detailTransfer.items.map(it => {
                                    const pName = it.product_name || products.find(p => p.id === it.product_id)?.name || `Товар #${it.product_id}`;
                                    return (
                                        <tr key={it.id}>
                                            <td>{pName}</td>
                                            <td>{it.unit === 'kg' ? 'кг' : 'шт'}</td>
                                            <td><strong style={{ fontSize: 14 }}>{it.qty}</strong></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <button className="btn btn-outline btn-block mt-4" onClick={() => setDetailTransfer(null)}>
                            Закрыть
                        </button>
                    </div>
                </div>
            )}

            {/* Qty Modal */}
            {qtyModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setQtyModal(null); setQty(''); } }}>
                    <div className="modal-content">
                        <div className="modal-title">{qtyModal.name}</div>
                        <div className="text-sm text-muted mb-4">
                            На складе: {getStockQty(qtyModal.id)} {qtyModal.unit === 'kg' ? 'кг' : 'шт'}
                        </div>
                        <div className="form-group">
                            <label>Количество ({qtyModal.unit === 'kg' ? 'кг' : 'шт'})</label>
                            <input className="form-control" type="number" value={qty} onChange={(e) => setQty(e.target.value)}
                                step={qtyModal.unit === 'kg' ? '0.1' : '1'} min="0" autoFocus />
                        </div>
                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={() => { setQtyModal(null); setQty(''); }}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={addToPrepItems}>Добавить</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

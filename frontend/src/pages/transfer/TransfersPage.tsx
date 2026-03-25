import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Product, Category, User, Transfer, StockItem } from '../../types/models';
import { Search, Truck, Package, History, CheckCircle, XCircle, Printer, Eye, Bell } from 'lucide-react';
import DateFilter, { getMonthStart, getToday } from '../../components/DateFilter';

interface PrepItem {
    product_id: number;
    product_name: string;
    unit: string;
    qty: number;
}

const STORAGE_KEY = 'tovuq_transfer_prep';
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

export default function TransfersPage() {
    const [tab, setTab] = useState<'create' | 'ready' | 'history' | 'requests'>('create');
    const [products, setProducts] = useState<Product[]>([]);
    const [stock, setStock] = useState<StockItem[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [drivers, setDrivers] = useState<User[]>([]);
    const [transfers, setTransfers] = useState<Transfer[]>([]);
    const [activeCat, setActiveCat] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [prepItems, setPrepItems] = useState<PrepItem[]>(() => loadPersisted<PrepItem[]>(STORAGE_KEY) || []);
    const [driverId, setDriverId] = useState(0);
    const [saving, setSaving] = useState(false);
    const [histDateFrom, setHistDateFrom] = useState(getMonthStart());
    const [histDateTo, setHistDateTo] = useState(getToday());

    // Pending driver requests
    interface PendingReq {
        id: number; driver_name: string; status: string; driver_user_id: number;
        created_by: number; created_at: string; from_warehouse_id: number; to_warehouse_id: number;
        items: { id: number; product_id: number; product_name: string; unit: string; qty: number }[];
    }
    const [pendingRequests, setPendingRequests] = useState<PendingReq[]>([]);
    const [approving, setApproving] = useState<number | null>(null);

    // Qty modal
    const [qtyModal, setQtyModal] = useState<Product | null>(null);
    const [qty, setQty] = useState('');

    useEffect(() => {
        api.get('/products').then((r) => setProducts(r.data));
        api.get('/categories').then((r) => setCategories(r.data));
        api.get('/stock').then((r) => setStock(r.data));
        api.get('/users').then((r) => setDrivers(r.data.filter((u: User) => u.role === 'driver' && u.is_active)));
    }, []);

    const loadHistory = () => {
        api.get('/transfers', { params: { date_from: histDateFrom, date_to: histDateTo } }).then((r) => setTransfers(r.data));
    };

    useEffect(() => {
        if (tab === 'history') {
            loadHistory();
        } else if (tab === 'ready') {
            api.get('/transfers').then((r) => setTransfers(r.data));
        }
        if (tab === 'requests') {
            api.get('/transfers/pending-approval').then(r => setPendingRequests(r.data));
        }
    }, [tab]);

    // Persist prepItems
    useEffect(() => {
        if (prepItems.length > 0) savePersisted(STORAGE_KEY, prepItems);
        else localStorage.removeItem(STORAGE_KEY);
    }, [prepItems]);

    const getStockQty = (pid: number) => {
        const s = stock.find((i) => i.product_id === pid);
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

    const handleConfirmTransfer = async () => {
        if (prepItems.length === 0 || !driverId) {
            alert('Выберите водителя и добавьте товары');
            return;
        }
        setSaving(true);
        try {
            await api.post('/transfers', {
                driver_user_id: driverId,
                items: prepItems.map(i => ({ product_id: i.product_id, qty: i.qty })),
            });
            setPrepItems([]);
            setDriverId(0);
            setTab('ready');
            api.get('/stock').then((r) => setStock(r.data));
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при отгрузке');
        } finally {
            setSaving(false);
        }
    };

    const handleAction = async (tid: number, action: 'confirm' | 'cancel') => {
        try {
            await api.post(`/transfers/${tid}/${action}`);
            api.get('/transfers').then((r) => setTransfers(r.data));
            api.get('/stock').then((r) => setStock(r.data));
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        }
    };

    const handleApprove = async (tid: number) => {
        if (!confirm('Одобрить заявку?')) return;
        setApproving(tid);
        try {
            await api.post(`/transfers/${tid}/approve`);
            setPendingRequests(prev => prev.filter(r => r.id !== tid));
            api.get('/stock').then((r) => setStock(r.data));
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        }
        setApproving(null);
    };

    const handleReject = async (tid: number) => {
        if (!confirm('Отклонить заявку?')) return;
        setApproving(tid);
        try {
            await api.post(`/transfers/${tid}/reject`);
            setPendingRequests(prev => prev.filter(r => r.id !== tid));
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        }
        setApproving(null);
    };

    const printInvoice = (t: Transfer) => {
        const win = window.open('', '_blank');
        if (!win) return;
        win.document.write(`<html><head><title>Накладная #${t.id}</title>
            <style>body{font-family:Arial,sans-serif;padding:20px;font-size:12px}
            table{width:100%;border-collapse:collapse;margin:12px 0}
            th,td{border:1px solid #ccc;padding:6px 8px;text-align:left}
            th{background:#f3f4f6;font-weight:600}
            h2{text-align:center;font-size:16px}</style></head><body>`);
        win.document.write(`<h2>Накладная на отгрузку #${t.id}</h2>`);
        win.document.write(`<p>Водитель: ${t.driver_name || '-'}</p>`);
        win.document.write(`<p>Дата: ${new Date(t.created_at).toLocaleString('ru')}</p>`);
        win.document.write('<table><tr><th>№</th><th>Товар</th><th>Ед.</th><th>Кол-во</th></tr>');
        t.items.forEach((it, i) => {
            win.document.write(`<tr><td>${i + 1}</td><td>${it.product_name}</td><td>${it.unit === 'kg' ? 'кг' : 'шт'}</td><td>${it.qty}</td></tr>`);
        });
        win.document.write('</table>');
        win.document.write('<br/><p>Подпись: _______________</p>');
        win.document.write('</body></html>');
        win.document.close();
        win.print();
    };

    // Detail modal for history
    const [detailTransfer, setDetailTransfer] = useState<Transfer | null>(null);

    const drafts = transfers.filter(t => t.status === 'draft');
    const confirmed = transfers.filter(t => t.status !== 'draft');

    return (
        <div>
            <div className="page-header">
                <h2>Отгрузка</h2>
            </div>

            <div className="page-tabs page-tabs-sticky">
                <button className={`page-tab ${tab === 'create' ? 'active' : ''}`} onClick={() => setTab('create')}>
                    <Truck size={16} /> Отгрузка
                    {prepItems.length > 0 && <span className="tab-badge">{prepItems.length}</span>}
                </button>
                <button className={`page-tab ${tab === 'requests' ? 'active' : ''}`} onClick={() => setTab('requests')}>
                    <Bell size={16} /> Заявки
                    {pendingRequests.length > 0 && <span className="tab-badge" style={{ background: '#dc2626' }}>{pendingRequests.length}</span>}
                </button>
                <button className={`page-tab ${tab === 'ready' ? 'active' : ''}`} onClick={() => setTab('ready')}>
                    <Package size={16} /> Готово
                    {drafts.length > 0 && <span className="tab-badge">{drafts.length}</span>}
                </button>
                <button className={`page-tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
                    <History size={16} /> История
                </button>
            </div>

            {/* TAB: Driver Requests (approval) */}
            {tab === 'requests' && (
                <div>
                    {pendingRequests.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><Bell size={48} strokeWidth={1} /></div>
                            <div>Нет новых заявок от водителей</div>
                        </div>
                    ) : pendingRequests.map(req => (
                        <div key={req.id} className="card" style={{ borderLeft: '3px solid #f59e0b' }}>
                            <div className="card-header">
                                <span className="card-title">Заявка #{req.id}</span>
                                <span className="badge badge-draft" style={{ background: '#FEF3C7', color: '#92400E' }}>⏳ Ожидание</span>
                            </div>
                            <div className="card-subtitle" style={{ marginBottom: 4 }}>
                                <strong>{req.driver_name}</strong> • {new Date(req.created_at).toLocaleString('ru')}
                            </div>
                            <div style={{ marginTop: 6, marginBottom: 8 }}>
                                {req.items.map(it => (
                                    <div key={it.id} className="text-sm" style={{ padding: '2px 0' }}>
                                        • {it.product_name} — {it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}
                                    </div>
                                ))}
                            </div>
                            <div className="flex gap-2">
                                <button className="btn btn-primary btn-sm flex-1" onClick={() => handleApprove(req.id)}
                                    disabled={approving === req.id}>
                                    <CheckCircle size={14} /> {approving === req.id ? '...' : 'Одобрить'}
                                </button>
                                <button className="btn btn-outline btn-sm flex-1" onClick={() => handleReject(req.id)}
                                    disabled={approving === req.id} style={{ color: '#dc2626', borderColor: '#dc2626' }}>
                                    <XCircle size={14} /> Отклонить
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* TAB: Create */}
            {tab === 'create' && (
                <div>
                    <div className="form-group">
                        <label>Водитель</label>
                        <select className="form-control" value={driverId} onChange={(e) => setDriverId(Number(e.target.value))}>
                            <option value={0}>Выберите водителя</option>
                            {drivers.map(d => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                        </select>
                    </div>

                    {/* Selected items */}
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
                            <button className="btn btn-primary btn-block mt-2" onClick={handleConfirmTransfer} disabled={saving}>
                                {saving ? 'Оформление...' : `Подтвердить отгрузку (${prepItems.length} шт)`}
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
                                <div className="product-stock">Ост: {getStockQty(p.id)} {p.unit === 'kg' ? 'кг' : 'шт'}</div>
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

            {/* TAB: Ready (pending drafts) */}
            {tab === 'ready' && (
                <div>
                    {drafts.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><Package size={48} strokeWidth={1} /></div>
                            <div>Нет ожидающих отгрузок</div>
                        </div>
                    ) : drafts.map(t => (
                        <div key={t.id} className="card">
                            <div className="card-header">
                                <span className="card-title">Отгрузка #{t.id}</span>
                                <span className="badge badge-draft">В ожидании</span>
                            </div>
                            <div className="card-subtitle">
                                Водитель: {t.driver_name || '-'} • {t.items.length} поз.
                            </div>
                            <div className="text-xs text-muted">{new Date(t.created_at).toLocaleString('ru')}</div>
                            <div style={{ marginTop: 8 }}>
                                {t.items.map(it => (
                                    <div key={it.id} className="text-sm" style={{ padding: '2px 0' }}>
                                        • {it.product_name} — {it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}
                                    </div>
                                ))}
                            </div>
                            <div className="flex gap-2 mt-4">
                                <button className="btn btn-outline btn-sm flex-1" onClick={() => printInvoice(t)}>
                                    <Printer size={14} /> Печать
                                </button>
                                <button className="btn btn-ghost btn-sm" onClick={() => handleAction(t.id, 'cancel')} style={{ color: 'var(--danger)' }}>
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

                    {confirmed.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><History size={48} strokeWidth={1} /></div>
                            <div>Нет записей</div>
                        </div>
                    ) : confirmed.map(t => (
                        <div key={t.id} className="card">
                            <div className="card-header">
                                <span className="card-title">Отгрузка #{t.id}</span>
                                <span className={`badge ${t.status === 'confirmed' ? 'badge-confirmed' : 'badge-cancelled'}`}>
                                    {t.status === 'confirmed' ? 'Подтверждено' : 'Отменено'}
                                </span>
                            </div>
                            <div className="card-subtitle">
                                Водитель: {t.driver_name || '-'} • {t.items.length} поз.
                            </div>
                            <div className="text-xs text-muted">{new Date(t.created_at).toLocaleString('ru')}</div>
                            <div className="flex gap-2 mt-2">
                                <button className="btn btn-outline btn-sm" onClick={() => setDetailTransfer(t)}>
                                    <Eye size={14} /> Подробнее
                                </button>
                                <button className="btn btn-outline btn-sm" onClick={() => printInvoice(t)}>
                                    <Printer size={14} /> Печать
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Qty Modal */}
            {qtyModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setQtyModal(null); setQty(''); } }}>
                    <div className="modal-content">
                        <div className="modal-title">{qtyModal.name}</div>
                        <div className="text-sm text-muted mb-4">
                            Остаток: {getStockQty(qtyModal.id)} {qtyModal.unit === 'kg' ? 'кг' : 'шт'}
                        </div>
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

            {/* Detail Modal (history) */}
            {detailTransfer && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setDetailTransfer(null); }}>
                    <div className="modal-content" style={{ maxWidth: 450 }}>
                        <div className="modal-title">
                            Отгрузка #{detailTransfer.id}
                            <span className={`badge ${detailTransfer.status === 'confirmed' ? 'badge-confirmed' : detailTransfer.status === 'cancelled' ? 'badge-cancelled' : 'badge-draft'}`}
                                style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                                {detailTransfer.status === 'confirmed' ? 'Подтверждено' : detailTransfer.status === 'cancelled' ? 'Отменено' : 'В ожидании'}
                            </span>
                        </div>
                        <div className="text-sm text-muted" style={{ marginBottom: 8 }}>
                            Водитель: {detailTransfer.driver_name || '-'} • {new Date(detailTransfer.created_at).toLocaleString('ru')}
                        </div>
                        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                            <thead>
                                <tr style={{ borderBottom: '2px solid var(--gray-200)' }}>
                                    <th style={{ padding: '6px 4px', textAlign: 'left' }}>Товар</th>
                                    <th style={{ padding: '6px 4px', width: 60, textAlign: 'center' }}>Ед.</th>
                                    <th style={{ padding: '6px 4px', width: 80, textAlign: 'right' }}>Кол-во</th>
                                </tr>
                            </thead>
                            <tbody>
                                {detailTransfer.items.map(it => {
                                    const pName = it.product_name || products.find(p => p.id === it.product_id)?.name || `Товар #${it.product_id}`;
                                    return (
                                        <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                                            <td style={{ padding: '6px 4px' }}>{pName}</td>
                                            <td style={{ padding: '6px 4px', textAlign: 'center' }}>{it.unit === 'kg' ? 'кг' : 'шт'}</td>
                                            <td style={{ padding: '6px 4px', textAlign: 'right', fontWeight: 600 }}>{it.qty}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <div className="sum-row" style={{ marginTop: 8 }}>
                            <span style={{ fontWeight: 700 }}>Позиций:</span>
                            <span style={{ fontWeight: 700, color: 'var(--primary)', fontSize: 16 }}>{detailTransfer.items.length}</span>
                        </div>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setDetailTransfer(null)}>Закрыть</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

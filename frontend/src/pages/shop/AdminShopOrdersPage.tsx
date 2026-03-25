import { useEffect, useState } from 'react';
import api from '../../api/http';
import { ClipboardList, Eye, X, Printer, CheckCircle, Truck, Package } from 'lucide-react';
import DateFilter, { getMonthStart, getToday } from '../../components/DateFilter';

interface Order {
    id: number; shop_user_id: number; shop_name: string; status: string;
    note: string | null; created_at: string; updated_at: string | null;
    items: { id: number; product_id: number; product_name: string; unit: string; qty: number }[];
}

const statusLabel: Record<string, string> = {
    pending: 'Ожидает', confirmed: 'Подтверждено', shipped: 'Отгружено', closed: 'Закрыто',
};
const statusBadge: Record<string, string> = {
    pending: 'badge-draft', confirmed: 'badge-confirmed', shipped: 'badge-info', closed: 'badge-success',
};
const nextAction: Record<string, { label: string; icon: any }> = {
    pending: { label: 'Подтвердить', icon: CheckCircle },
    confirmed: { label: 'Отгрузить', icon: Truck },
};

export default function AdminShopOrdersPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [detailOrder, setDetailOrder] = useState<Order | null>(null);
    const [filter, setFilter] = useState<string>('all');
    
    const [drivers, setDrivers] = useState<{ id: number; full_name: string }[]>([]);
    const [shippingOrder, setShippingOrder] = useState<Order | null>(null);
    const [selectedDriver, setSelectedDriver] = useState('');
    const [histDateFrom, setHistDateFrom] = useState(getMonthStart());
    const [histDateTo, setHistDateTo] = useState(getToday());

    useEffect(() => { 
        loadOrders(); 
        api.get('/users').then(r => setDrivers(r.data.filter((u: any) => u.role === 'driver')));
    }, []);
    const loadOrders = () => api.get('/shop-orders', { params: { date_from: histDateFrom, date_to: histDateTo } }).then(r => setOrders(r.data));

    const filteredOrders = filter === 'all' ? orders : orders.filter(o => o.status === filter);

    const handleAdvance = async (oid: number, driverId?: number) => {
        try {
            const payload = driverId ? { driver_user_id: driverId } : {};
            await api.post(`/shop-orders/${oid}/advance`, payload);
            loadOrders();
            if (detailOrder?.id === oid) setDetailOrder(null);
            setShippingOrder(null);
            setSelectedDriver('');
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        }
    };

    const handlePrint = (o: Order) => {
        const trs = o.items.map(it => `<tr><td style="padding:6px;border-bottom:1px solid #ddd">${it.product_name}</td><td style="padding:6px;text-align:center;border-bottom:1px solid #ddd">${it.qty} ${it.unit === 'kg' ? 'кг' : 'шт'}</td></tr>`).join('');
        const html = `<!DOCTYPE html><html><head><title>Накладная по заявке #${o.id}</title><style>body{font-family:sans-serif;padding:20px}table{width:100%;border-collapse:collapse;margin-top:20px}th{border-bottom:2px solid #000;padding:6px;text-align:left}.header{text-align:center}@media print{@page{margin:5mm}}</style></head><body><div class="header"><h2>Накладная по заявке #${o.id} — ${o.shop_name}</h2><p>Дата: ${new Date(o.created_at).toLocaleString('ru')}</p><p>Статус: ${statusLabel[o.status]}</p></div><table><thead><tr><th>Товар</th><th style="text-align:center">Кол-во</th></tr></thead><tbody>${trs}</tbody></table><script>window.onload=()=>{setTimeout(()=>{window.print();window.close()},300)}</script></body></html>`;
        const win = window.open('', '_blank');
        if (win) { win.document.write(html); win.document.close(); }
    };

    return (
        <div>
            {/* Filter tabs */}
            <div className="page-tabs" style={{ marginTop: 8 }}>
                {[{ key: 'all', label: 'Все' }, { key: 'pending', label: 'Ожидает' }, { key: 'confirmed', label: 'Подтвержд.' }, { key: 'shipped', label: 'Отгружено' }, { key: 'closed', label: 'Закрыто' }].map(f => (
                    <button key={f.key} className={`page-tab ${filter === f.key ? 'active' : ''}`} onClick={() => setFilter(f.key)}>{f.label}</button>
                ))}
            </div>

            <DateFilter 
                dateFrom={histDateFrom} 
                dateTo={histDateTo} 
                setDateFrom={setHistDateFrom} 
                setDateTo={setHistDateTo} 
                onApply={loadOrders} 
            />

            {filteredOrders.length === 0 ? (
                <div className="empty-state"><div className="empty-icon"><ClipboardList size={48} strokeWidth={1} /></div><div>Нет заявок</div></div>
            ) : filteredOrders.map(o => {
                const action = nextAction[o.status];
                return (
                    <div key={o.id} className="card">
                        <div className="card-header">
                            <span className="card-title">#{o.id} — {o.shop_name}</span>
                            <span className={`badge ${statusBadge[o.status] || 'badge-draft'}`}>{statusLabel[o.status] || o.status}</span>
                        </div>
                        <div className="card-subtitle">{o.items.length} поз. • {new Date(o.created_at).toLocaleString('ru')}</div>
                        <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>
                            {o.items.map(it => it.product_name || `#${it.product_id}`).join(', ')}
                        </div>
                        <div className="flex gap-2 mt-2">
                            <button className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => setDetailOrder(o)}>
                                <Eye size={14} /> Подробнее
                            </button>
                            {action && (
                                <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => {
                                    if (action.label === 'Отгрузить') setShippingOrder(o);
                                    else handleAdvance(o.id);
                                }}>
                                    <action.icon size={14} /> {action.label}
                                </button>
                            )}
                        </div>
                    </div>
                );
            })}

            {/* Detail Modal */}
            {detailOrder && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setDetailOrder(null); }}>
                    <div className="modal-content" style={{ maxWidth: 450 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <div className="modal-title" style={{ marginBottom: 0 }}>
                                Заявка #{detailOrder.id}
                                <span className={`badge ${statusBadge[detailOrder.status] || 'badge-draft'}`} style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                                    {statusLabel[detailOrder.status] || detailOrder.status}
                                </span>
                            </div>
                            <button className="btn btn-ghost btn-sm" onClick={() => setDetailOrder(null)}><X size={18} /></button>
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--gray-600)', marginBottom: 8 }}>Магазин: <strong>{detailOrder.shop_name}</strong></div>
                        <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 12 }}>{new Date(detailOrder.created_at).toLocaleString('ru')}</div>
                        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                            <thead><tr style={{ borderBottom: '2px solid var(--gray-200)' }}>
                                <th style={{ padding: '6px 4px', textAlign: 'left' }}>Товар</th>
                                <th style={{ padding: '6px 4px', width: 80, textAlign: 'center' }}>Кол-во</th>
                            </tr></thead>
                            <tbody>
                                {detailOrder.items.map(it => (
                                    <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                                        <td style={{ padding: '6px 4px', fontWeight: 500 }}>{it.product_name || `#${it.product_id}`}</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'center' }}>{it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setDetailOrder(null)}>Закрыть</button>
                            <button className="btn btn-outline flex-1" onClick={() => handlePrint(detailOrder)}>
                                <Printer size={14} /> Печать
                            </button>
                            {nextAction[detailOrder.status] && (
                                <button className="btn btn-primary flex-1" onClick={() => {
                                    const A = nextAction[detailOrder.status];
                                    if (A.label === 'Отгрузить') setShippingOrder(detailOrder);
                                    else handleAdvance(detailOrder.id);
                                }}>
                                    {(() => { const A = nextAction[detailOrder.status]; return <><A.icon size={14} /> {A.label}</>; })()}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
            {/* Shipping Driver Select Modal */}
            {shippingOrder && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setShippingOrder(null); }}>
                    <div className="modal-content" style={{ maxWidth: 400 }}>
                        <div className="modal-title">Выберите водителя для отгрузки</div>
                        <div className="form-group">
                            <label>Водитель</label>
                            <select className="form-control" value={selectedDriver} onChange={e => setSelectedDriver(e.target.value)}>
                                <option value="">-- Выберите --</option>
                                {drivers.map(d => (
                                    <option key={d.id} value={d.id}>{d.full_name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={() => setShippingOrder(null)}>Отмена</button>
                            <button className="btn btn-primary flex-1" disabled={!selectedDriver} onClick={() => handleAdvance(shippingOrder.id, Number(selectedDriver))}>
                                Отгрузить
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

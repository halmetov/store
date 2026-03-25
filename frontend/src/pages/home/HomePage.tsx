import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import api from '../../api/http';
import type { Transfer } from '../../types/models';
import {
    Package,
    ArrowDownToLine,
    Truck,
    ClipboardList,
    Settings,
    BarChart3,
    ShoppingCart,
    Boxes,
    Store,
    Undo2,
    CreditCard,
    Banknote,
    Wallet,
    CheckCircle,
    ReceiptText,
    Landmark,
    Eye,
    X,
} from 'lucide-react';

export default function HomePage() {
    const { user } = useAuthStore();
    const isDriver = user?.role === 'driver';
    const isAdmin = user?.role === 'admin';
    const isManager = user?.role === 'manager';
    const isAdminOrManager = isAdmin || isManager;
    const isShop = user?.role === 'shop';

    // Driver-specific state
    const [cash, setCash] = useState(0);
    const [kaspi, setKaspi] = useState(0);
    const [own, setOwn] = useState(0);
    const [pendingTransfers, setPendingTransfers] = useState<Transfer[]>([]);
    const [detailTransfer, setDetailTransfer] = useState<Transfer | null>(null);

    // Shop-specific state
    const [shopDebt, setShopDebt] = useState(0);

    useEffect(() => {
        if (!isShop) return;
        api.get('/customers/me').then(r => {
            setShopDebt(r.data.debt || 0);
        }).catch(() => {});
    }, [isShop]);

    useEffect(() => {
        if (!isDriver) return;
        api.get('/sales/driver-cash').then(r => {
            setCash(r.data.cash || 0);
            setKaspi(r.data.kaspi || 0);
            setOwn(r.data.own || 0);
        }).catch(() => { });
        api.get('/transfers/pending').then(r => {
            setPendingTransfers(r.data);
        }).catch(() => { });
    }, [isDriver]);

    const handleAcceptTransfer = async (tid: number) => {
        try {
            await api.post(`/transfers/${tid}/accept`);
            setPendingTransfers(prev => prev.filter(t => t.id !== tid));
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при принятии');
        }
    };

    if (isDriver) {
        return (
            <div>

                {/* Cash / Kaspi / Own balance cards */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 16 }}>
                    <div className="card" style={{ padding: '12px 8px', textAlign: 'center', marginBottom: 0 }}>
                        <Banknote size={20} style={{ color: 'var(--success)', marginBottom: 4, display: 'inline-block' }} />
                        <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Наличные</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-800)' }}>{cash.toFixed(0)} ₸</div>
                    </div>
                    <div className="card" style={{ padding: '12px 8px', textAlign: 'center', marginBottom: 0 }}>
                        <Wallet size={20} style={{ color: '#f59e0b', marginBottom: 4, display: 'inline-block' }} />
                        <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Каспи</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-800)' }}>{kaspi.toFixed(0)} ₸</div>
                    </div>
                    <div className="card" style={{ padding: '12px 8px', textAlign: 'center', marginBottom: 0 }}>
                        <CreditCard size={20} style={{ color: 'var(--primary)', marginBottom: 4, display: 'inline-block' }} />
                        <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Свой</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-800)' }}>{own.toFixed(0)} ₸</div>
                    </div>
                </div>

                {/* Pending transfers to accept */}
                {pendingTransfers.length > 0 && (
                    <div style={{ marginBottom: 20 }}>
                        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: 'var(--gray-700)' }}>
                            Ожидающие отгрузки
                        </div>
                        {pendingTransfers.map(t => (
                            <div key={t.id} className="card" style={{ padding: '12px 16px', marginBottom: 8 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                        <div style={{ fontWeight: 600, fontSize: 14 }}>
                                            <Truck size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                                            Отгрузка #{t.id}
                                        </div>
                                        <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>
                                            {t.items.length} поз. • {new Date(t.created_at).toLocaleString('ru')}
                                        </div>
                                        <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>
                                            {t.items.map(it => it.product_name || `#${it.product_id}`).join(', ')}
                                        </div>
                                    </div>
                                    <div style={{ display: 'flex', gap: 6 }}>
                                        <button className="btn btn-outline btn-sm" onClick={() => setDetailTransfer(t)}>
                                            <Eye size={14} />
                                        </button>
                                        <button className="btn btn-primary btn-sm" onClick={() => handleAcceptTransfer(t.id)}>
                                            <CheckCircle size={14} /> Принять
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <div className="tiles-grid">
                    <Link to="/sales" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(22,163,74,0.08)', color: '#166534' }}><ShoppingCart size={22} /></div>
                        Продажа
                    </Link>
                    <Link to="/driver-shipment" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(234,88,12,0.08)', color: '#ea580c' }}><Truck size={22} /></div>
                        Отгрузить
                    </Link>
                    <Link to="/my-stock" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(30,64,175,0.08)', color: '#1e40af' }}><Package size={22} /></div>
                        Мои товары
                    </Link>
                    <Link to="/returns" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(153,27,27,0.08)', color: '#991b1b' }}><Undo2 size={22} /></div>
                        Возврат
                    </Link>
                    <Link to="/reports" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(107,33,168,0.08)', color: '#6b21a8' }}><BarChart3 size={22} /></div>
                        Отчёты
                    </Link>
                    <Link to="/stock" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(3,105,161,0.08)', color: '#0369a1' }}><Boxes size={22} /></div>
                        Главный склад
                    </Link>
                    <Link to="/customers" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(51,65,85,0.06)', color: '#334155' }}><Store size={22} /></div>
                        Магазины
                    </Link>
                    <Link to="/expenses" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(153,27,27,0.08)', color: '#991b1b' }}><ReceiptText size={22} /></div>
                        Расходы
                    </Link>
                </div>

                {/* Transfer Detail Modal */}
                {detailTransfer && (
                    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setDetailTransfer(null); }}>
                        <div className="modal-content" style={{ maxWidth: 420 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                                <div className="modal-title" style={{ marginBottom: 0 }}>Отгрузка #{detailTransfer.id}</div>
                                <button className="btn btn-ghost btn-sm" onClick={() => setDetailTransfer(null)}>
                                    <X size={18} />
                                </button>
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 12 }}>
                                {new Date(detailTransfer.created_at).toLocaleString('ru')}
                            </div>
                            <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ borderBottom: '2px solid var(--gray-200)' }}>
                                        <th style={{ padding: '6px 4px', textAlign: 'left' }}>Товар</th>
                                        <th style={{ padding: '6px 4px', width: 80, textAlign: 'center' }}>Кол-во</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {detailTransfer.items.map(it => (
                                        <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                                            <td style={{ padding: '6px 4px', fontWeight: 500 }}>{it.product_name || `#${it.product_id}`}</td>
                                            <td style={{ padding: '6px 4px', textAlign: 'center' }}>{it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <div className="flex gap-2 mt-4">
                                <button className="btn btn-outline flex-1" onClick={() => setDetailTransfer(null)}>Закрыть</button>
                                <button className="btn btn-primary flex-1" onClick={() => { handleAcceptTransfer(detailTransfer.id); setDetailTransfer(null); }}>
                                    <CheckCircle size={14} /> Принять
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // Shop profile
    if (isShop) {
        return (
            <div>
                {/* Shop Debt Card */}
                <div style={{ marginBottom: 16 }}>
                    <div className="card" style={{ padding: '16px', display: 'flex', alignItems: 'center', gap: 16 }}>
                        <div style={{ width: 48, height: 48, borderRadius: 12, background: 'rgba(220, 38, 38, 0.1)', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Banknote size={24} />
                        </div>
                        <div>
                            <div style={{ fontSize: 13, color: 'var(--gray-500)' }}>Ваш долг</div>
                            <div style={{ fontSize: 24, fontWeight: 700, color: '#dc2626' }}>{Number(shopDebt).toLocaleString('ru-RU')} ₸</div>
                        </div>
                    </div>
                </div>

                <div className="tiles-grid">
                    <Link to="/shop-order" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(59,130,246,0.08)', color: '#1d4ed8' }}><ClipboardList size={22} /></div>
                        Заявка
                    </Link>
                    <Link to="/reports" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(107,33,168,0.08)', color: '#6b21a8' }}><BarChart3 size={22} /></div>
                        Отчёты
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div>
            <div className="tiles-grid">
                {isAdminOrManager && (
                    <Link to="/pos" className="tile">
                        <div className="tile-icon" style={{ background: '#dcfce7', color: '#166534' }}><ShoppingCart size={22} /></div>
                        Продажа
                    </Link>
                )}
                {isAdminOrManager && (
                    <Link to="/cashbox" className="tile">
                        <div className="tile-icon" style={{ background: '#fef3c7', color: '#92400e' }}><Landmark size={22} /></div>
                        Касса
                    </Link>
                )}
                <Link to="/stock" className="tile">
                    <div className="tile-icon" style={{ background: '#e0f2fe', color: '#0369a1' }}><Package size={22} /></div>
                    Склад
                </Link>
                <Link to="/receipts" className="tile">
                    <div className="tile-icon" style={{ background: '#f1f5f9', color: '#334155' }}><ArrowDownToLine size={22} /></div>
                    Приход
                </Link>
                <Link to="/transfers" className="tile">
                    <div className="tile-icon" style={{ background: '#ffedd5', color: '#ea580c' }}><Truck size={22} /></div>
                    Отгрузка
                </Link>
                <Link to="/purchase-orders" className="tile">
                    <div className="tile-icon" style={{ background: '#f1f5f9', color: '#334155' }}><ClipboardList size={22} /></div>
                    Заказы Поставщику
                </Link>
                <Link to="/system" className="tile">
                    <div className="tile-icon" style={{ background: '#f1f5f9', color: '#334155' }}><Settings size={22} /></div>
                    Система
                </Link>
                {isAdmin && (
                    <Link to="/reports" className="tile">
                        <div className="tile-icon" style={{ background: '#f3e8ff', color: '#6b21a8' }}><BarChart3 size={22} /></div>
                        Отчёты
                    </Link>
                )}
                {isAdminOrManager && (
                    <Link to="/shop-orders" className="tile">
                        <div className="tile-icon" style={{ background: 'rgba(59,130,246,0.08)', color: '#1d4ed8' }}><ClipboardList size={22} /></div>
                        Заявки магазинов
                    </Link>
                )}
            </div>
        </div>
    );
}

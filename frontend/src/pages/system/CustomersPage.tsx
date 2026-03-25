import { useEffect, useState } from 'react';
import api from '../../api/http';
import { useAuthStore } from '../../store/auth.store';
import type { Customer } from '../../types/models';
import { Plus, Pencil, Trash2, Banknote, History } from 'lucide-react';

export default function CustomersPage() {
    const { user } = useAuthStore();
    const isDriver = user?.role === 'driver';
    const [items, setItems] = useState<Customer[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState({ name: '', phone: '', address: '', login: '', password: '' });
    const [activeTab, setActiveTab] = useState<'list' | 'history'>('list');

    // Payment history
    interface PayHistRow { id: number; customer_name: string; amount: number; method: string; comment: string | null; created_at: string | null; }
    const [payHistory, setPayHistory] = useState<PayHistRow[]>([]);

    // Debt payment modal
    const [debtModal, setDebtModal] = useState<Customer | null>(null);
    const [payCash, setPayCash] = useState('');
    const [payKaspi, setPayKaspi] = useState('');
    const [paying, setPaying] = useState(false);

    const load = () => api.get('/customers').then((r) => setItems(r.data));
    const loadHistory = () => api.get('/customers/payment-history').then(r => setPayHistory(r.data));
    useEffect(() => { load(); }, []);

    const resetForm = () => {
        setForm({ name: '', phone: '', address: '', login: '', password: '' });
        setEditingId(null);
        setShowModal(false);
    };

    const handleSave = async () => {
        try {
            if (editingId) {
                await api.put(`/customers/${editingId}`, form);
            } else {
                await api.post('/customers', form);
            }
            resetForm();
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при сохранении');
        }
    };

    const handleEdit = (c: Customer) => {
        setForm({ name: c.name, phone: c.phone || '', address: c.address || '', login: c.login || '', password: '' });
        setEditingId(c.id);
        setShowModal(true);
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Удалить магазин?')) return;
        try {
            await api.delete(`/customers/${id}`);
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при сохранении');
        }
    };

    const handlePayDebt = async () => {
        const c = Number(payCash) || 0;
        const k = Number(payKaspi) || 0;
        const total = c + k;
        if (!debtModal || total <= 0) return;
        if (total > debtModal.debt) return alert('Сумма превышает долг!');

        setPaying(true);
        try {
            await api.post(`/customers/${debtModal.id}/pay-debt`, {
                cash_amount: c,
                kaspi_amount: k,
            });
            setDebtModal(null);
            setPayCash('');
            setPayKaspi('');
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при оплате');
        } finally {
            setPaying(false);
        }
    };

    const fmt = (n: number) => Number(n).toLocaleString('ru-RU');

    return (
        <div>
            <div className="page-header">
                <h2>Магазины</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
                    <Plus size={14} /> Добавить
                </button>
            </div>

            {/* Tabs for drivers */}
            {isDriver && (
                <div className="page-tabs" style={{ marginBottom: 12 }}>
                    <button className={`page-tab ${activeTab === 'list' ? 'active' : ''}`}
                        onClick={() => setActiveTab('list')}>Магазины</button>
                    <button className={`page-tab ${activeTab === 'history' ? 'active' : ''}`}
                        onClick={() => { setActiveTab('history'); loadHistory(); }}>
                        <History size={14} /> История оплат
                    </button>
                </div>
            )}

            {/* Payment History Tab */}
            {isDriver && activeTab === 'history' && (
                <div>
                    {payHistory.length === 0 ? (
                        <div className="empty-state"><div>Нет истории оплат</div></div>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="table-simple" style={{ minWidth: 420 }}>
                                <thead><tr>
                                    <th>Дата</th><th>Магазин</th>
                                    <th style={{ textAlign: 'right' }}>Сумма</th><th>Способ</th>
                                </tr></thead>
                                <tbody>
                                    {payHistory.map(h => (
                                        <tr key={h.id}>
                                            <td style={{ fontSize: 11 }}>{h.created_at ? new Date(h.created_at).toLocaleDateString('ru') : '—'}</td>
                                            <td style={{ fontSize: 12 }}>{h.customer_name}</td>
                                            <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmt(h.amount)} ₸</td>
                                            <td style={{ fontSize: 11 }}>{h.method === 'cash' ? 'Нал' : 'Каспи'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* Customer List (default or only tab for non-drivers) */}
            {(!isDriver || activeTab === 'list') && (<>

            {items.map((c) => (
                <div key={c.id} className="card">
                    <div className="flex justify-between items-center">
                        <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="card-title">{c.name}</div>
                            <div className="card-subtitle">{c.phone} {c.address && `• ${c.address}`}</div>
                            {Number(c.debt) > 0 && (
                                <div style={{ marginTop: 4, fontSize: 13, fontWeight: 700, color: '#dc2626' }}>
                                    Долг: {fmt(c.debt)} ₸
                                </div>
                            )}
                        </div>
                        <div className="flex gap-2" style={{ flexShrink: 0 }}>
                            {Number(c.debt) > 0 && (
                                <button className="btn btn-outline btn-sm" onClick={() => { setDebtModal(c); setPayCash(''); setPayKaspi(''); }}
                                    style={{ color: '#16a34a', borderColor: '#16a34a' }}>
                                    <Banknote size={14} />
                                </button>
                            )}
                            <button className="btn btn-ghost btn-sm" onClick={() => handleEdit(c)}>
                                <Pencil size={14} />
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(c.id)} style={{ color: 'var(--danger)' }}>
                                <Trash2 size={14} />
                            </button>
                        </div>
                    </div>
                </div>
            ))}

            {/* Modal Form */}
            {showModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) resetForm(); }}>
                    <div className="modal-content">
                        <div className="modal-title">
                            {editingId ? 'Редактировать магазин' : 'Новый магазин'}
                        </div>
                        <div className="form-group">
                            <label>Название</label>
                            <input className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
                        </div>
                        <div className="form-group">
                            <label>Телефон</label>
                            <input className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                        </div>
                        <div className="form-group">
                            <label>Адрес</label>
                            <input className="form-control" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                        </div>
                        <hr style={{ margin: '16px 0', border: 'none', borderTop: '1px solid var(--gray-200)' }} />
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-600)', marginBottom: 12 }}>
                            Доступ в систему (необязательно)
                        </div>
                        <div className="form-group">
                            <label>Логин (телефон)</label>
                            <input className="form-control" value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} placeholder="Например: 7701..." />
                        </div>
                        <div className="form-group">
                            <label>Пароль</label>
                            <input className="form-control" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={editingId ? "Новый пароль (оставьте пустым)" : "Пароль для входа"} />
                        </div>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={resetForm}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handleSave}>
                                {editingId ? 'Обновить' : 'Сохранить'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Debt Payment Modal */}
            {debtModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setDebtModal(null); } }}>
                    <div className="modal-content" style={{ maxWidth: 380 }}>
                        <div className="modal-title">Погашение долга</div>
                        <div className="text-sm text-muted" style={{ marginBottom: 8 }}>{debtModal.name}</div>
                        <div style={{ fontSize: 18, fontWeight: 700, textAlign: 'center', margin: '12px 0', color: '#dc2626' }}>
                            Долг: {fmt(debtModal.debt)} ₸
                        </div>
                        <div className="form-group mt-2">
                            <label>Сумма оплаты (Наличные)</label>
                            <input className="form-control" type="number" inputMode="decimal"
                                value={payCash} onChange={(e) => setPayCash(e.target.value)} min="0" placeholder="0" />
                        </div>
                        <div className="form-group mt-2">
                            <label>Сумма оплаты (Каспи)</label>
                            <input className="form-control" type="number" inputMode="decimal"
                                value={payKaspi} onChange={(e) => setPayKaspi(e.target.value)} min="0" placeholder="0" />
                        </div>
                        <div style={{ textAlign: 'center', fontSize: 13, margin: '12px 0' }}>
                            Остаток долга: <strong style={{ color: (debtModal.debt - (Number(payCash || 0) + Number(payKaspi || 0))) > 0 ? '#dc2626' : '#16a34a' }}>
                                {fmt(debtModal.debt - (Number(payCash || 0) + Number(payKaspi || 0)))} ₸
                            </strong>
                        </div>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => { setDebtModal(null); }}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handlePayDebt} disabled={paying}>
                                {paying ? 'Оплата...' : 'Оплатить'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            </>)}
        </div>
    );
}

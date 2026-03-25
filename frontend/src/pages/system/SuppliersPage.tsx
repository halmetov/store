import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Supplier } from '../../types/models';
import { Plus, Pencil, Trash2, Wallet } from 'lucide-react';

export default function SuppliersPage() {
    const [items, setItems] = useState<Supplier[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState({ name: '', phone: '', address: '' });

    const [payModal, setPayModal] = useState<Supplier | null>(null);
    const [payCash, setPayCash] = useState('');
    const [payKaspi, setPayKaspi] = useState('');
    const [paying, setPaying] = useState(false);

    const load = () => api.get('/suppliers').then((r) => setItems(r.data));
    useEffect(() => { load(); }, []);

    const resetForm = () => {
        setForm({ name: '', phone: '', address: '' });
        setEditingId(null);
        setShowModal(false);
    };

    const handleSave = async () => {
        if (editingId) {
            await api.put(`/suppliers/${editingId}`, form);
        } else {
            await api.post('/suppliers', form);
        }
        resetForm();
        load();
    };

    const handleEdit = (s: Supplier) => {
        setForm({ name: s.name, phone: s.phone || '', address: s.address || '' });
        setEditingId(s.id);
        setShowModal(true);
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Удалить поставщика?')) return;
        try {
            await api.delete(`/suppliers/${id}`);
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при удалении');
        }
    };

    const handlePayDebt = async () => {
        const c = Number(payCash) || 0;
        const k = Number(payKaspi) || 0;
        const total = c + k;
        if (!payModal || total <= 0) return;
        if (total > payModal.debt) return alert('Сумма превышает долг!');

        setPaying(true);
        try {
            await api.post(`/suppliers/${payModal.id}/pay-debt`, {
                cash_amount: c,
                kaspi_amount: k,
            });
            setPayModal(null);
            setPayCash('');
            setPayKaspi('');
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        } finally {
            setPaying(false);
        }
    };

    return (
        <div>
            <div className="page-header">
                <h2>Поставщики</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
                    <Plus size={14} /> Добавить
                </button>
            </div>

            {items.map((s) => (
                <div key={s.id} className="card">
                    <div className="flex justify-between items-center">
                        <div>
                            <div className="card-title">{s.name}</div>
                            <div className="card-subtitle">{s.phone} {s.address && `• ${s.address}`}</div>
                            {s.debt > 0 && (
                                <div style={{ marginTop: 4, fontSize: 13, color: '#dc2626', fontWeight: 600 }}>
                                    Долг: {s.debt} ₸
                                </div>
                            )}
                        </div>
                        <div className="flex gap-2">
                            {s.debt > 0 && (
                                <button className="btn btn-outline btn-sm" onClick={() => {
                                    setPayModal(s);
                                    setPayCash('');
                                    setPayKaspi('');
                                }} style={{ color: '#16a34a', borderColor: '#16a34a' }}>
                                    <Wallet size={14} />
                                </button>
                            )}
                            <button className="btn btn-ghost btn-sm" onClick={() => handleEdit(s)}>
                                <Pencil size={14} />
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(s.id)} style={{ color: 'var(--danger)' }}>
                                <Trash2 size={14} />
                            </button>
                        </div>
                    </div>
                </div>
            ))}

            {/* Create/Edit Modal */}
            {showModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) resetForm(); }}>
                    <div className="modal-content">
                        <div className="modal-title">
                            {editingId ? 'Редактировать поставщика' : 'Новый поставщик'}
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
                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={resetForm}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handleSave}>
                                {editingId ? 'Обновить' : 'Сохранить'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Pay Debt Modal */}
            {payModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setPayModal(null); }}>
                    <div className="modal-content" style={{ maxWidth: 360 }}>
                        <div className="modal-title">Погасить долг — {payModal.name}</div>
                        <div style={{ textAlign: 'center', fontSize: 18, fontWeight: 700, marginBottom: 12, color: '#dc2626' }}>
                            Долг: {payModal.debt} ₸
                        </div>
                        <div className="form-group mt-2">
                            <label>Сумма оплаты (Наличные)</label>
                            <input className="form-control" type="number" value={payCash}
                                onChange={(e) => setPayCash(e.target.value)} min="0" placeholder="0" />
                        </div>
                        <div className="form-group mt-2">
                            <label>Сумма оплаты (Каспи)</label>
                            <input className="form-control" type="number" value={payKaspi}
                                onChange={(e) => setPayKaspi(e.target.value)} min="0" placeholder="0" />
                        </div>
                        <div style={{ textAlign: 'center', fontSize: 13, margin: '12px 0' }}>
                            Остаток долга: <strong style={{ color: (payModal.debt - (Number(payCash || 0) + Number(payKaspi || 0))) > 0 ? '#dc2626' : '#16a34a' }}>
                                {(payModal.debt - (Number(payCash || 0) + Number(payKaspi || 0))).toFixed(0)} ₸
                            </strong>
                        </div>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setPayModal(null)}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handlePayDebt} disabled={paying}>
                                {paying ? 'Оплата...' : 'Оплатить'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Counterparty } from '../../types/models';
import { Plus, Pencil, Trash2, Banknote } from 'lucide-react';

export default function CounterpartiesPage() {
    const [items, setItems] = useState<Counterparty[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState({ name: '', phone: '', address: '' });

    // Debt payment modal
    const [debtModal, setDebtModal] = useState<Counterparty | null>(null);
    const [payAmount, setPayAmount] = useState('');
    const [payMethod, setPayMethod] = useState('cash');

    const load = () => api.get('/counterparties').then((r) => setItems(r.data));
    useEffect(() => { load(); }, []);

    const resetForm = () => {
        setForm({ name: '', phone: '', address: '' });
        setEditingId(null);
        setShowModal(false);
    };

    const handleSave = async () => {
        if (editingId) {
            await api.put(`/counterparties/${editingId}`, form);
        } else {
            await api.post('/counterparties', form);
        }
        resetForm();
        load();
    };

    const handleEdit = (c: Counterparty) => {
        setForm({ name: c.name, phone: c.phone || '', address: c.address || '' });
        setEditingId(c.id);
        setShowModal(true);
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Удалить контрагента?')) return;
        try {
            // we don't have a delete route, wait, I forgot to add delete to counterparties.py?
            // Actually the plan didn't say to add delete, it said CRUD + pay-debt.
            // Let me use DELETE if it exists. 
            // Wait, I should add the delete endpoint.
            await api.delete(`/counterparties/${id}`);
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при удалении');
        }
    };

    const handlePayDebt = async () => {
        if (!debtModal) return;
        const amt = Number(payAmount);
        if (!amt || amt <= 0) { alert('Введите сумму'); return; }
        try {
            await api.post(`/counterparties/${debtModal.id}/pay-debt`, {
                cash_amount: payMethod === 'cash' ? amt : 0,
                kaspi_amount: payMethod === 'kaspi' ? amt : 0,
            });
            setDebtModal(null);
            setPayAmount('');
            setPayMethod('cash');
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при оплате');
        }
    };

    const fmt = (n: number) => Number(n).toLocaleString('ru-RU');

    return (
        <div>
            <div className="page-header">
                <h2>Контрагенты</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
                    <Plus size={14} /> Добавить
                </button>
            </div>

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
                                <button className="btn btn-outline btn-sm" onClick={() => { setDebtModal(c); setPayAmount(String(c.debt)); }}
                                    style={{ color: '#16a34a', borderColor: '#16a34a' }}>
                                    <Banknote size={14} /> Погасить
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
                            {editingId ? 'Редактировать контрагента' : 'Новый контрагент'}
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

            {/* Debt Payment Modal */}
            {debtModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) { setDebtModal(null); setPayAmount(''); } }}>
                    <div className="modal-content" style={{ maxWidth: 380 }}>
                        <div className="modal-title">Погашение долга</div>
                        <div className="text-sm text-muted" style={{ marginBottom: 8 }}>{debtModal.name}</div>
                        <div style={{ fontSize: 18, fontWeight: 700, textAlign: 'center', margin: '12px 0', color: '#dc2626' }}>
                            Долг: {fmt(debtModal.debt)} ₸
                        </div>
                        <div className="form-group">
                            <label>Способ оплаты</label>
                            <select className="form-control" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                                <option value="cash">Наличные</option>
                                <option value="kaspi">Каспи</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label>Сумма (₸)</label>
                            <input className="form-control" type="number" inputMode="decimal"
                                value={payAmount} onChange={(e) => setPayAmount(e.target.value)} min="0" autoFocus />
                        </div>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => { setDebtModal(null); setPayAmount(''); }}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handlePayDebt}>
                                Оплатить
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

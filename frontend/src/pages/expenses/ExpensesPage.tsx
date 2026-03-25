import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Expense } from '../../types/models';
import { Plus, History as HistoryIcon, ReceiptText, Coffee, Fuel, CircleHelp, Calendar, Banknote, CreditCard } from 'lucide-react';
import DateFilter, { getMonthStart, getToday } from '../../components/DateFilter';

export default function ExpensesPage() {
    const [tab, setTab] = useState<'add' | 'history'>('add');
    const [items, setItems] = useState<Expense[]>([]);

    // History dates
    const [dateFrom, setDateFrom] = useState(getMonthStart());
    const [dateTo, setDateTo] = useState(getToday());

    // Form
    const [category, setCategory] = useState('Обед'); // 'Обед', 'Бензин', 'Другое'
    const [payMethod, setPayMethod] = useState<'cash' | 'kaspi'>('cash');
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);

    const loadHistory = () => {
        api.get('/expenses', { params: { date_from: dateFrom, date_to: dateTo } }).then((r) => setItems(r.data));
    };

    useEffect(() => {
        if (tab === 'history') loadHistory();
    }, [tab]);

    const handleSubmit = async () => {
        const amt = Number(amount);
        if (!amt || amt <= 0) {
            alert('Введите корректную сумму');
            return;
        }
        setSaving(true);
        try {
            await api.post('/expenses', {
                category,
                amount: amt,
                payment_method: payMethod,
                note: note || undefined,
            });
            setAmount('');
            setNote('');
            setPayMethod('cash');
            setCategory('Обед');
            alert('Расход сохранен');
            setTab('history');
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка сохранения');
        } finally {
            setSaving(false);
        }
    };

    const fmt = (n: number) => Number(n).toLocaleString('ru-RU');

    return (
        <div>
            <div className="page-header">
                <h2>Мои расходы</h2>
            </div>

            <div className="page-tabs">
                <button className={`page-tab ${tab === 'add' ? 'active' : ''}`} onClick={() => setTab('add')}>
                    <Plus size={16} /> Новый расход
                </button>
                <button className={`page-tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
                    <HistoryIcon size={16} /> История
                </button>
            </div>

            {tab === 'add' && (
                <div className="card" style={{ maxWidth: 400, margin: '0 auto' }}>
                    <div className="form-group">
                        <label>Категория</label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 4 }}>
                            <button className={`btn btn-sm ${category === 'Обед' ? 'btn-primary' : 'btn-outline'}`}
                                onClick={() => setCategory('Обед')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 4px', height: 'auto' }}>
                                <Coffee size={24} style={{ marginBottom: 4 }} />
                                <span>Обед</span>
                            </button>
                            <button className={`btn btn-sm ${category === 'Бензин' ? 'btn-primary' : 'btn-outline'}`}
                                onClick={() => setCategory('Бензин')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 4px', height: 'auto' }}>
                                <Fuel size={24} style={{ marginBottom: 4 }} />
                                <span>Бензин</span>
                            </button>
                            <button className={`btn btn-sm ${category === 'Другое' ? 'btn-primary' : 'btn-outline'}`}
                                onClick={() => setCategory('Другое')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 4px', height: 'auto' }}>
                                <CircleHelp size={24} style={{ marginBottom: 4 }} />
                                <span>Другое</span>
                            </button>
                        </div>
                    </div>

                    <div className="form-group mt-4">
                        <label>Способ оплаты</label>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
                            <button className={`btn btn-sm ${payMethod === 'cash' ? 'btn-primary' : 'btn-outline'}`}
                                onClick={() => setPayMethod('cash')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 4px', height: 'auto' }}>
                                <Banknote size={24} style={{ marginBottom: 4 }} />
                                <span>Наличные</span>
                            </button>
                            <button className={`btn btn-sm ${payMethod === 'kaspi' ? 'btn-primary' : 'btn-outline'}`}
                                onClick={() => setPayMethod('kaspi')} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 4px', height: 'auto' }}>
                                <CreditCard size={24} style={{ marginBottom: 4 }} />
                                <span>Каспи</span>
                            </button>
                        </div>
                    </div>

                    <div className="form-group mt-4">
                        <label>Сумма (₸)</label>
                        <input className="form-control" type="number" inputMode="decimal"
                            value={amount} onChange={(e) => setAmount(e.target.value)}
                            placeholder="Например, 1500" min="0" style={{ fontSize: 18, fontWeight: 700 }} />
                    </div>

                    <div className="form-group">
                        <label>Комментарий (необязательно)</label>
                        <input className="form-control" value={note} onChange={(e) => setNote(e.target.value)}
                            placeholder="Опишите расход..." />
                    </div>

                    <button className="btn btn-primary btn-block mt-4" onClick={handleSubmit} disabled={saving || !amount || Number(amount) <= 0}>
                        {saving ? 'Сохранение...' : 'Сохранить расход'}
                    </button>
                </div>
            )}

            {tab === 'history' && (
                <div>
                    <DateFilter 
                        dateFrom={dateFrom} 
                        dateTo={dateTo} 
                        setDateFrom={setDateFrom} 
                        setDateTo={setDateTo} 
                        onApply={loadHistory} 
                    />

                    {items.length === 0 ? (
                        <div className="empty-state">
                            <div className="empty-icon"><ReceiptText size={48} strokeWidth={1} /></div>
                            <div>Нет сохраненных расходов</div>
                        </div>
                    ) : (
                        items.map((it) => (
                            <div key={it.id} className="card">
                                <div className="flex justify-between items-center">
                                    <div style={{ flex: 1 }}>
                                        <div className="flex items-center gap-2">
                                            {it.category === 'Обед' ? <Coffee size={16} color="var(--primary)" /> :
                                                it.category === 'Бензин' ? <Fuel size={16} color="var(--primary)" /> :
                                                    <CircleHelp size={16} color="var(--primary)" />}
                                            <span className="font-bold">{it.category}</span>
                                            <span className="text-xs text-muted" style={{ marginLeft: 6 }}>
                                                {(it as any).payment_method === 'kaspi' ? '💳 Каспи' : '💵 Нал'}
                                            </span>
                                        </div>
                                        {it.note && <div className="text-sm text-muted mt-1">{it.note}</div>}
                                        <div className="text-xs text-muted flex items-center gap-1 mt-1">
                                            <Calendar size={12} /> {new Date(it.created_at).toLocaleString('ru')}
                                        </div>
                                    </div>
                                    <div style={{ fontWeight: 800, fontSize: 16, color: '#dc2626' }}>
                                        - {fmt(it.amount)} ₸
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}

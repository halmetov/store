import { useEffect, useState } from 'react';
import api from '../../api/http';
import { Landmark, ArrowUpRight, ArrowDownRight, Truck, Lock, History, Calendar } from 'lucide-react';

interface Cashbox {
    sales_total: number; sales_cash: number; sales_kaspi: number;
    expenses_total: number; expenses_cash: number; expenses_kaspi: number;
    deposits_total: number; deposits_cash: number; deposits_kaspi: number;
    balance: number; balance_cash: number; balance_kaspi: number;
}

interface Closure {
    id: number;
    closed_by_name: string;
    closed_at: string;
    cash_balance: number;
    kaspi_balance: number;
    total_balance: number;
    note: string | null;
}

function getMonthStart() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

export default function CashboxPage() {
    const today = new Date().toISOString().slice(0, 10);
    const [activeTab, setActiveTab] = useState<'main' | 'closures' | 'submissions' | 'debts'>('main');
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState<Cashbox | null>(null);
    const [closing, setClosing] = useState(false);

    // History tab state
    const [histDateFrom, setHistDateFrom] = useState(getMonthStart());
    const [histDateTo, setHistDateTo] = useState(today);
    const [histData, setHistData] = useState<Cashbox | null>(null);
    const [histLoading, setHistLoading] = useState(false);
    const [closures, setClosures] = useState<Closure[]>([]);
    const [submissions, setSubmissions] = useState<any[]>([]);
    const [debts, setDebts] = useState<any[]>([]);

    // Load today's cashbox (main tab — no filters = today because backend resets after last closure)
    const loadToday = async () => {
        setLoading(true);
        try {
            const r = await api.get('/reports/cashbox');
            setData(r.data);
        } catch (e) { console.error(e); }
        setLoading(false);
    };

    // Load history with date filters
    const loadHistory = async () => {
        setHistLoading(true);
        try {
            const [r, c, subs, dbts] = await Promise.all([
                api.get('/reports/cashbox', { params: { date_from: histDateFrom, date_to: histDateTo } }),
                api.get('/cashbox/closures'),
                api.get('/cashbox/driver-submissions', { params: { date_from: histDateFrom, date_to: histDateTo } }),
                api.get('/cashbox/debt-payments', { params: { date_from: histDateFrom, date_to: histDateTo } }),
            ]);
            setHistData(r.data);
            setClosures(c.data);
            setSubmissions(subs.data);
            setDebts(dbts.data);
        } catch (e) { console.error(e); }
        setHistLoading(false);
    };

    useEffect(() => { loadToday(); }, []);

    const fmt = (n: number) => Number(n || 0).toLocaleString('ru-RU');

    const handleClose = async () => {
        if (!confirm('Закрыть кассу? Текущие балансы будут зафиксированы.')) return;
        setClosing(true);
        try {
            await api.post('/cashbox/close');
            alert('Касса закрыта!');
            loadToday(); // Reload — after closure cashbox resets to 0
        } catch (e: any) {
            alert(e?.response?.data?.detail || 'Ошибка');
        }
        setClosing(false);
    };

    const setQuickRange = (type: 'today' | 'week' | 'month') => {
        setHistDateTo(today);
        if (type === 'today') setHistDateFrom(today);
        else if (type === 'week') {
            const w = new Date(); w.setDate(w.getDate() - 7);
            setHistDateFrom(w.toISOString().slice(0, 10));
        } else {
            setHistDateFrom(getMonthStart());
        }
    };

    // Shared card renderer
    const renderCards = (d: Cashbox) => (
        <div>
            {/* Balance hero */}
            <div className="card" style={{ background: 'linear-gradient(135deg, #059669, #10b981)', color: '#fff', marginBottom: 12 }}>
                <div style={{ fontSize: 13, opacity: 0.8 }}>Итого касса</div>
                <div style={{ fontSize: 28, fontWeight: 800 }}>{fmt(d.balance)} ₸</div>
            </div>

            {/* Sales */}
            <div className="card" style={{ marginBottom: 8 }}>
                <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                    <ArrowUpRight size={18} color="#059669" />
                    <span className="font-bold" style={{ fontSize: 14 }}>Продажи</span>
                    <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 16, color: '#059669' }}>{fmt(d.sales_total)} ₸</span>
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--gray-500)' }}>
                    <span>Нал: {fmt(d.sales_cash)} ₸</span>
                    <span>Каспи: {fmt(d.sales_kaspi)} ₸</span>
                </div>
            </div>

            {/* Driver deposits */}
            <div className="card" style={{ marginBottom: 8 }}>
                <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                    <Truck size={18} color="var(--primary)" />
                    <span className="font-bold" style={{ fontSize: 14 }}>Сдача водителей</span>
                    <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 16, color: 'var(--primary)' }}>{fmt(d.deposits_total)} ₸</span>
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--gray-500)' }}>
                    <span>Нал: {fmt(d.deposits_cash)} ₸</span>
                    <span>Каспи: {fmt(d.deposits_kaspi)} ₸</span>
                </div>
            </div>

            {/* Expenses */}
            <div className="card" style={{ marginBottom: 8 }}>
                <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                    <ArrowDownRight size={18} color="#dc2626" />
                    <span className="font-bold" style={{ fontSize: 14 }}>Расходы</span>
                    <span style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 16, color: '#dc2626' }}>{fmt(d.expenses_total)} ₸</span>
                </div>
                <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--gray-500)' }}>
                    <span>Нал: {fmt(d.expenses_cash)} ₸</span>
                    <span>Каспи: {fmt(d.expenses_kaspi)} ₸</span>
                </div>
            </div>

            {/* Balance breakdown */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
                <div className="card" style={{ padding: '12px', marginBottom: 0 }}>
                    <div className="text-muted" style={{ fontSize: 11 }}>Баланс наличные</div>
                    <div className="font-bold" style={{ fontSize: 16, color: d.balance_cash >= 0 ? '#059669' : '#dc2626' }}>{fmt(d.balance_cash)} ₸</div>
                </div>
                <div className="card" style={{ padding: '12px', marginBottom: 0 }}>
                    <div className="text-muted" style={{ fontSize: 11 }}>Баланс Каспи</div>
                    <div className="font-bold" style={{ fontSize: 16, color: d.balance_kaspi >= 0 ? '#059669' : '#dc2626' }}>{fmt(d.balance_kaspi)} ₸</div>
                </div>
            </div>
        </div>
    );

    return (
        <div>
            <div className="page-header">
                <h2>Касса</h2>
                <button className="btn btn-outline btn-sm" onClick={handleClose} disabled={closing}
                    style={{ color: '#dc2626', borderColor: '#dc2626' }}>
                    <Lock size={14} /> {closing ? 'Закрытие...' : 'Закрыть кассу'}
                </button>
            </div>

            {/* Tabs */}
            <div className="page-tabs" style={{ marginBottom: 12 }}>
                <button className={`page-tab ${activeTab === 'main' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('main'); loadToday(); }}>
                    <Landmark size={14} /> Касса
                </button>
                <button className={`page-tab ${activeTab === 'closures' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('closures'); loadHistory(); }}>
                    <History size={14} /> История Закрытие
                </button>
                <button className={`page-tab ${activeTab === 'submissions' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('submissions'); loadHistory(); }}>
                    <History size={14} /> История Приема
                </button>
                <button className={`page-tab ${activeTab === 'debts' ? 'active' : ''}`}
                    onClick={() => { setActiveTab('debts'); loadHistory(); }}>
                    <History size={14} /> История долгов
                </button>
            </div>

            {/* ═══════ MAIN TAB — today ═══════ */}
            {activeTab === 'main' && (
                <>
                    {loading && <div style={{ textAlign: 'center', padding: 40 }}>Загрузка...</div>}
                    {!loading && data && renderCards(data)}
                </>
            )}

            {/* ═══════ HISTORY TABS ═══════ */}
            {(activeTab === 'closures' || activeTab === 'submissions' || activeTab === 'debts') && (
                <div>
                    {/* Date filters */}
                    <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
                        <button className={`btn btn-outline btn-sm ${histDateFrom === today ? 'btn-primary' : ''}`}
                            onClick={() => { setQuickRange('today'); }} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                            Сегодня
                        </button>
                        <button className={`btn btn-outline btn-sm`}
                            onClick={() => { setQuickRange('week'); }} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                            Неделя
                        </button>
                        <button className={`btn btn-outline btn-sm ${histDateFrom === getMonthStart() && histDateTo === today ? 'btn-primary' : ''}`}
                            onClick={() => { setQuickRange('month'); }} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                            Месяц
                        </button>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '1 1 100px', minWidth: 0 }}>
                            <span style={{ fontSize: 12, color: 'var(--gray-500)', flexShrink: 0 }}>с</span>
                            <input type="date" className="form-control" value={histDateFrom}
                                onChange={(e) => setHistDateFrom(e.target.value)} style={{ fontSize: 12, padding: '4px 6px', minWidth: 0 }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '1 1 100px', minWidth: 0 }}>
                            <span style={{ fontSize: 12, color: 'var(--gray-500)', flexShrink: 0 }}>по</span>
                            <input type="date" className="form-control" value={histDateTo}
                                onChange={(e) => setHistDateTo(e.target.value)} style={{ fontSize: 12, padding: '4px 6px', minWidth: 0 }} />
                        </div>
                        <button className="btn btn-primary btn-sm" onClick={loadHistory} style={{ fontSize: 11, padding: '4px 10px' }}>
                            <Calendar size={12} /> Показать
                        </button>
                    </div>

                    {histLoading && <div style={{ textAlign: 'center', padding: 40 }}>Загрузка...</div>}

                    {/* Closures history */}
                    {activeTab === 'closures' && (
                        <>
                            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, marginTop: 16 }}>Закрытия кассы</h3>
                            {closures.length === 0 && <div className="text-muted text-sm">Нет записей</div>}
                            {closures.map(c => (
                                <div key={c.id} className="card" style={{ padding: '10px 12px' }}>
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div style={{ fontSize: 13, fontWeight: 600 }}>{new Date(c.closed_at).toLocaleString('ru')}</div>
                                            <div className="text-xs text-muted">{c.closed_by_name}</div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <div style={{ fontWeight: 700, fontSize: 15, color: '#059669' }}>{fmt(c.total_balance)} ₸</div>
                                            <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>
                                                Нал: {fmt(c.cash_balance)} • Каспи: {fmt(c.kaspi_balance)}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </>
                    )}
                    
                    {/* Driver Submissions */}
                    {activeTab === 'submissions' && (
                        <>
                            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, marginTop: 24 }}>Прием от водителей</h3>
                            {submissions.length === 0 && <div className="text-muted text-sm">Нет записей</div>}
                            {submissions.map(s => (
                                <div key={s.id} className="card" style={{ padding: '10px 12px' }}>
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div style={{ fontSize: 13, fontWeight: 600 }}>{s.driver_name}</div>
                                            <div className="text-xs text-muted">{new Date(s.created_at).toLocaleString('ru')}</div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <div style={{ fontWeight: 700, fontSize: 15, color: '#059669' }}>{fmt(s.cash_amount + s.kaspi_amount)} ₸</div>
                                            <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>
                                                Нал: {fmt(s.cash_amount)} • Каспи: {fmt(s.kaspi_amount)}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </>
                    )}

                    {/* Debt Payments */}
                    {activeTab === 'debts' && (
                        <>
                            <h3 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, marginTop: 24 }}>История долгов</h3>
                            {debts.length === 0 && <div className="text-muted text-sm">Нет записей</div>}
                            {debts.map(d => (
                                <div key={d.id} className="card" style={{ padding: '10px 12px' }}>
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div style={{ fontSize: 13, fontWeight: 600 }}>{d.entity_name}</div>
                                            <div className="text-xs text-muted">{new Date(d.created_at).toLocaleString('ru')} • Принял: {d.created_by_name}</div>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <div style={{ fontWeight: 700, fontSize: 15, color: '#059669' }}>{fmt(d.amount)} ₸</div>
                                            <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Способ: {d.method === 'cash' ? 'Наличные' : d.method === 'kaspi' ? 'Каспи' : d.method}</div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

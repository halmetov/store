import { Calendar } from 'lucide-react';

interface DateFilterProps {
    dateFrom: string;
    dateTo: string;
    setDateFrom: (v: string) => void;
    setDateTo: (v: string) => void;
    onApply: () => void;
}

export function getMonthStart() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

export function getToday() {
    return new Date().toISOString().slice(0, 10);
}

export default function DateFilter({ dateFrom, dateTo, setDateFrom, setDateTo, onApply }: DateFilterProps) {
    const today = getToday();
    const monthStart = getMonthStart();
    
    const setQuickRange = (type: string) => {
        const t = new Date();
        setDateTo(today);
        if (type === 'today') setDateFrom(today);
        if (type === 'week') {
            const w = new Date(t);
            w.setDate(w.getDate() - 7);
            setDateFrom(w.toISOString().slice(0, 10));
        }
        if (type === 'month') {
            setDateFrom(monthStart);
        }
    };

    return (
        <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <button className={`btn btn-outline btn-sm ${dateFrom === today && dateTo === today ? 'btn-primary' : ''}`}
                onClick={() => setQuickRange('today')} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                Сегодня
            </button>
            <button className={`btn btn-outline btn-sm`}
                onClick={() => setQuickRange('week')} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                Неделя
            </button>
            <button className={`btn btn-outline btn-sm ${dateFrom === monthStart && dateTo === today ? 'btn-primary' : ''}`}
                onClick={() => setQuickRange('month')} style={{ whiteSpace: 'nowrap', fontSize: 11, padding: '4px 8px' }}>
                Месяц
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '1 1 100px', minWidth: 0 }}>
                <span style={{ fontSize: 12, color: 'var(--gray-500)', flexShrink: 0 }}>с</span>
                <input type="date" className="form-control" value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)} style={{ fontSize: 12, padding: '4px 6px', minWidth: 0 }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '1 1 100px', minWidth: 0 }}>
                <span style={{ fontSize: 12, color: 'var(--gray-500)', flexShrink: 0 }}>по</span>
                <input type="date" className="form-control" value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)} style={{ fontSize: 12, padding: '4px 6px', minWidth: 0 }} />
            </div>
            <button className="btn btn-primary btn-sm" onClick={onApply} style={{ fontSize: 11, padding: '4px 10px' }}>
                <Calendar size={12} /> Показать
            </button>
        </div>
    );
}

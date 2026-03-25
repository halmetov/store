import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Sale } from '../../types/models';
import { ChevronDown, ChevronUp } from 'lucide-react';

export default function SalesHistoryPage() {
    const [sales, setSales] = useState<Sale[]>([]);
    const [expanded, setExpanded] = useState<number | null>(null);

    useEffect(() => {
        api.get('/sales').then((r) => setSales(r.data));
    }, []);

    const payLabel = (t: string) =>
        ({ cash: 'Наличные', kaspi: 'Kaspi', debt: 'В долг', mixed: 'Смешанная' }[t] || t);

    const statusLabel = (s: string) =>
        ({ draft: 'Черновик', confirmed: 'Подтверждён', cancelled: 'Отменён' }[s] || s);

    const badgeClass = (s: string) =>
        s === 'confirmed' ? 'badge-confirmed' : s === 'cancelled' ? 'badge-cancelled' : 'badge-draft';

    const fmt = (n: number) => Number(n || 0).toLocaleString('ru-RU');

    return (
        <div>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 12 }}>История продаж</h2>

            {sales.length === 0 && (
                <div className="empty-state">
                    <div className="empty-icon">📋</div>
                    <div>Нет продаж</div>
                </div>
            )}

            {sales.map((s) => (
                <div key={s.id} className="card" style={{ cursor: 'pointer' }}
                    onClick={() => setExpanded(expanded === s.id ? null : s.id)}>
                    <div className="card-header">
                        <span className="card-title">Продажа #{s.id}</span>
                        <span className={`badge ${badgeClass(s.status)}`}>{statusLabel(s.status)}</span>
                    </div>
                    <div className="text-sm text-muted">{payLabel(s.payment_type)} • {s.items.length} поз.</div>
                    <div className="flex justify-between mt-2">
                        <span className="font-bold">{fmt(s.total)} ₸</span>
                        <div className="flex items-center gap-2">
                            {s.debt_amount > 0 && (
                                <span className="text-danger text-sm">Долг: {fmt(s.debt_amount)} ₸</span>
                            )}
                            {expanded === s.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </div>
                    </div>
                    <div className="text-xs text-muted mt-2">
                        {new Date(s.created_at).toLocaleString('ru')}
                        {s.customer_name && ` • ${s.customer_name}`}
                        {s.counterparty_name && ` • ${s.counterparty_name}`}
                    </div>

                    {expanded === s.id && s.items.length > 0 && (
                        <div style={{ marginTop: 12, borderTop: '1px solid var(--gray-100)', paddingTop: 8 }}
                            onClick={(e) => e.stopPropagation()}>
                            <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ borderBottom: '1px solid var(--gray-200)' }}>
                                        <th style={{ padding: '4px', textAlign: 'left' }}>Товар</th>
                                        <th style={{ padding: '4px', width: 55, textAlign: 'center' }}>Кол-во</th>
                                        <th style={{ padding: '4px', width: 65, textAlign: 'right' }}>Цена</th>
                                        <th style={{ padding: '4px', width: 75, textAlign: 'right' }}>Сумма</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {s.items.map((it) => (
                                        <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-50)' }}>
                                            <td style={{ padding: '4px' }}>{it.product_name || `#${it.product_id}`}</td>
                                            <td style={{ padding: '4px', textAlign: 'center' }}>
                                                {it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}
                                            </td>
                                            <td style={{ padding: '4px', textAlign: 'right' }}>{fmt(it.price)}</td>
                                            <td style={{ padding: '4px', textAlign: 'right', fontWeight: 600 }}>{fmt(it.total)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

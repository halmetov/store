import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { StockItem } from '../../types/models';

export default function DriverStockPage() {
    const [items, setItems] = useState<StockItem[]>([]);
    const [search, setSearch] = useState('');

    useEffect(() => {
        api.get('/stock/my', { params: search ? { search } : {} }).then((r) => setItems(r.data));
    }, [search]);

    return (
        <div>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 12 }}>Мои товары</h2>

            <div style={{ position: 'sticky', top: 56, background: '#f8fafc', padding: '8px 0 12px', margin: '0 -16px 12px', paddingLeft: 16, paddingRight: 16, zIndex: 10 }}>
                <div className="search-bar" style={{ marginBottom: 0 }}>
                    <span className="search-icon">🔍</span>
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Поиск..."
                    />
                </div>
            </div>

            <div style={{ marginTop: 25 }}>
                {items.length === 0 && (
                <div className="empty-state">
                    <div className="empty-icon">📦</div>
                    <div>Нет товаров</div>
                </div>
            )}

            {items.map((s) => (
                <div key={s.product_id} className="card">
                    <div className="flex justify-between items-center">
                        <div>
                            <div className="card-title">{s.product_name}</div>
                            <div className="card-subtitle">{s.unit === 'kg' ? 'кг' : 'шт'}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div className="font-bold" style={{ fontSize: 18 }}>{s.qty}</div>
                            <div className="text-xs text-muted">{s.sale_price} ₸</div>
                        </div>
                    </div>
                </div>
            ))}
            </div>
        </div>
    );
}

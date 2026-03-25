import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { StockItem } from '../../types/models';

export default function MainStockPage() {
    const [items, setItems] = useState<StockItem[]>([]);
    const [search, setSearch] = useState('');

    useEffect(() => {
        api.get('/stock/main', { params: search ? { search } : {} }).then((r) => setItems(r.data));
    }, [search]);

    return (
        <div>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 12 }}>Главный склад</h2>

            <div style={{ position: 'sticky', top: 56, background: '#f8fafc', padding: '8px 0 12px', margin: '0 -16px 16px', paddingLeft: 16, paddingRight: 16, zIndex: 10 }}>
                <div className="search-bar" style={{ marginBottom: 0 }}>
                    <span className="search-icon">🔍</span>
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Поиск товара..."
                    />
                </div>
            </div>

            {items.length === 0 && (
                <div className="empty-state">
                    <div className="empty-icon">📦</div>
                    <div>Нет товаров на складе</div>
                </div>
            )}

            <table className="table-simple">
                <thead>
                    <tr>
                        <th>Товар</th>
                        <th className="text-right">Ост.</th>
                        <th className="text-right">Цена</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((s) => (
                        <tr key={`${s.warehouse_id}-${s.product_id}`}>
                            <td>
                                <div className="list-item-title">{s.product_name}</div>
                                <div className="list-item-subtitle">{s.category_name}</div>
                            </td>
                            <td className="text-right font-bold">
                                {s.qty} {s.unit === 'kg' ? 'кг' : 'шт'}
                            </td>
                            <td className="text-right">{s.sale_price} ₸</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

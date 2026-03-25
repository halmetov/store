import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/http';
import { useCartStore } from '../../store/cart.store';
import type { Product, Category, StockItem } from '../../types/models';
import { Search, ShoppingCart, Package } from 'lucide-react';

export default function SalesStartPage() {
    const [products, setProducts] = useState<Product[]>([]);
    const [stock, setStock] = useState<StockItem[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [activeCat, setActiveCat] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [qtyModal, setQtyModal] = useState<Product | null>(null);
    const [qty, setQty] = useState('');
    const cart = useCartStore();
    const navigate = useNavigate();

    useEffect(() => {
        api.get('/products').then((r) => setProducts(r.data));
        api.get('/categories').then((r) => setCategories(r.data));
        api.get('/stock/my').then((r) => setStock(r.data));
    }, []);

    const getStockQty = (pid: number) => {
        const s = stock.find((i) => i.product_id === pid);
        return s ? s.qty : 0;
    };

    const filtered = products.filter((p) => {
        if (activeCat && p.category_id !== activeCat) return false;
        if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
        return getStockQty(p.id) > 0;
    });

    const handleAdd = () => {
        if (!qtyModal || !qty || Number(qty) <= 0) return;
        const stockQty = getStockQty(qtyModal.id);
        if (Number(qty) > stockQty) {
            alert(`Недостаточно товара. Доступно: ${stockQty}`);
            return;
        }
        cart.addItem({
            product_id: qtyModal.id,
            product_name: qtyModal.name,
            unit: qtyModal.unit,
            qty: Number(qty),
            price: qtyModal.sale_price,
            total: Number(qty) * qtyModal.sale_price,
        });
        setQtyModal(null);
        setQty('');
    };

    return (
        <div>
            <div className="page-header">
                <h2>Продажа</h2>
            </div>

            <div className="search-bar">
                <span className="search-icon"><Search size={16} /></span>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск товара..." />
            </div>

            <div className="category-tabs">
                <button className={`category-tab ${!activeCat ? 'active' : ''}`} onClick={() => setActiveCat(null)} style={{ flexShrink: 0 }}>Все</button>
                {categories.map((c) => (
                    <button key={c.id} className={`category-tab ${activeCat === c.id ? 'active' : ''}`}
                        onClick={() => setActiveCat(c.id)} style={{ flexShrink: 0 }}>{c.name}</button>
                ))}
            </div>

            <div className="product-grid">
                {filtered.map((p) => (
                    <div key={p.id} className="product-card" onClick={() => { setQtyModal(p); setQty(p.unit === 'pcs' ? '1' : ''); }}>
                        <div className="product-name">{p.name}</div>
                        <div className="product-price">{p.sale_price} ₸</div>
                        <div className="product-stock">Ост: {getStockQty(p.id)} {p.unit === 'kg' ? 'кг' : 'шт'}</div>
                    </div>
                ))}
            </div>

            {filtered.length === 0 && (
                <div className="empty-state">
                    <div className="empty-icon"><Package size={48} strokeWidth={1} /></div>
                    <div>Нет товаров в наличии</div>
                </div>
            )}

            {cart.items.length > 0 && (
                <div className="cart-badge" onClick={() => navigate('/cart')}>
                    <ShoppingCart size={22} /><span className="count">{cart.items.length}</span>
                </div>
            )}

            {qtyModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setQtyModal(null); }}>
                    <div className="modal-content">
                        <div className="modal-title">{qtyModal.name}</div>
                        <div className="text-sm text-muted mb-4">
                            Цена: {qtyModal.sale_price} ₸ • Остаток: {getStockQty(qtyModal.id)} {qtyModal.unit === 'kg' ? 'кг' : 'шт'}
                        </div>
                        <div className="form-group">
                            <label>Количество ({qtyModal.unit === 'kg' ? 'кг' : 'шт'})</label>
                            <input className="form-control" type="number" value={qty} onChange={(e) => setQty(e.target.value)}
                                step={qtyModal.unit === 'kg' ? '0.1' : '1'} min="0" autoFocus />
                        </div>
                        <div className="text-right font-bold mb-4" style={{ fontSize: 18 }}>
                            = {(Number(qty) * qtyModal.sale_price).toFixed(0)} ₸
                        </div>
                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={() => setQtyModal(null)}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handleAdd}>Добавить</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Product, Category } from '../../types/models';
import { ShoppingCart, Search, Package, Send, History, ClipboardList, Eye, X, Printer } from 'lucide-react';

interface OrderItem { product_id: number; product_name: string; unit: string; qty: number; }
interface Order { id: number; shop_user_id: number; shop_name: string; status: string; note: string | null; created_at: string; items: { id: number; product_id: number; product_name: string; unit: string; qty: number }[]; }

const statusLabel: Record<string, string> = {
    pending: 'Ожидает', confirmed: 'Подтверждено', shipped: 'Отгружено', closed: 'Закрыто',
};
const statusBadge: Record<string, string> = {
    pending: 'badge-draft', confirmed: 'badge-confirmed', shipped: 'badge-info', closed: 'badge-success',
};

export default function ShopOrderPage() {
    const [tab, setTab] = useState<'create' | 'orders'>('create');
    const [products, setProducts] = useState<Product[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [activeCat, setActiveCat] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [cart, setCart] = useState<OrderItem[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [detailOrder, setDetailOrder] = useState<Order | null>(null);
    const [saving, setSaving] = useState(false);
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
    const [inputQty, setInputQty] = useState('');

    useEffect(() => {
        api.get('/products').then(r => setProducts(r.data));
        api.get('/categories').then(r => setCategories(r.data));
    }, []);

    useEffect(() => {
        if (tab === 'orders') loadOrders();
    }, [tab]);

    const loadOrders = () => api.get('/shop-orders/my').then(r => setOrders(r.data));

    const filtered = products.filter(p => {
        if (activeCat && p.category_id !== activeCat) return false;
        if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
    });

    const handleProductClick = (p: Product) => {
        const existing = cart.find(c => c.product_id === p.id);
        setSelectedProduct(p);
        setInputQty(existing ? String(existing.qty) : '');
    };

    const handleAddToCartFromModal = () => {
        if (!selectedProduct) return;
        const q = parseFloat(inputQty);
        
        if (isNaN(q) || q <= 0) {
            // Remove from cart if qty is 0 or invalid and they clicked Add/Save
            setCart(cart.filter(c => c.product_id !== selectedProduct.id));
            setSelectedProduct(null);
            return;
        }

        const existing = cart.find(c => c.product_id === selectedProduct.id);
        if (existing) {
            setCart(cart.map(c => c.product_id === selectedProduct.id ? { ...c, qty: q } : c));
        } else {
            setCart([...cart, { product_id: selectedProduct.id, product_name: selectedProduct.name, unit: selectedProduct.unit, qty: q }]);
        }
        setSelectedProduct(null);
    };

    const updateQty = (pid: number, qty: number) => {
        if (qty <= 0) { setCart(cart.filter(c => c.product_id !== pid)); return; }
        setCart(cart.map(c => c.product_id === pid ? { ...c, qty } : c));
    };

    const handleSubmit = async () => {
        if (cart.length === 0) return;
        setSaving(true);
        try {
            await api.post('/shop-orders', { items: cart.map(c => ({ product_id: c.product_id, qty: c.qty })) });
            setCart([]);
            setTab('orders');
            alert('Заявка отправлена!');
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        } finally { setSaving(false); }
    };

    const handlePrint = (o: Order) => {
        const trs = o.items.map(it => `<tr><td style="padding:6px;border-bottom:1px solid #ddd">${it.product_name}</td><td style="padding:6px;text-align:center;border-bottom:1px solid #ddd">${it.qty} ${it.unit === 'kg' ? 'кг' : 'шт'}</td></tr>`).join('');
        const html = `<!DOCTYPE html><html><head><title>Заявка #${o.id}</title><style>body{font-family:sans-serif;padding:20px}table{width:100%;border-collapse:collapse;margin-top:20px}th{border-bottom:2px solid #000;padding:6px;text-align:left}.header{text-align:center}@media print{@page{margin:5mm}}</style></head><body><div class="header"><h2>Заявка #${o.id}</h2><p>Дата: ${new Date(o.created_at).toLocaleString('ru')}</p><p>Статус: ${statusLabel[o.status]}</p></div><table><thead><tr><th>Товар</th><th style="text-align:center">Кол-во</th></tr></thead><tbody>${trs}</tbody></table><script>window.onload=()=>{setTimeout(()=>{window.print();window.close()},300)}</script></body></html>`;
        const win = window.open('', '_blank');
        if (win) { win.document.write(html); win.document.close(); }
    };

    return (
        <div>
            <div className="page-tabs" style={{ marginTop: 8 }}>
                <button className={`page-tab ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>
                    <History size={16} /> Мои заявки
                </button>
                <button className={`page-tab ${tab === 'create' ? 'active' : ''}`} onClick={() => setTab('create')}>
                    <Send size={16} /> Подать заявку
                    {cart.length > 0 && <span className="tab-badge">{cart.length}</span>}
                </button>
            </div>

            {tab === 'create' && (
                <div>
                    <div style={{ paddingBottom: 8, margin: '0 -16px', paddingLeft: 16, paddingRight: 16 }}>
                        <div className="search-bar" style={{ marginBottom: 12 }}>
                            <span className="search-icon"><Search size={16} /></span>
                            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Поиск товара..." />
                        </div>
                        <div className="category-tabs" style={{ display: 'flex', overflowX: 'auto', whiteSpace: 'nowrap', paddingBottom: 4, scrollbarWidth: 'none' }}>
                            <button className={`category-tab ${!activeCat ? 'active' : ''}`} onClick={() => setActiveCat(null)} style={{ flexShrink: 0 }}>Все</button>
                            {categories.map(c => (
                                <button key={c.id} className={`category-tab ${activeCat === c.id ? 'active' : ''}`}
                                    onClick={() => setActiveCat(c.id)} style={{ flexShrink: 0 }}>{c.name}</button>
                            ))}
                        </div>
                    </div>

                    <div className="product-grid" style={{ marginTop: 15 }}>
                        {filtered.map(p => {
                            const inCart = cart.find(c => c.product_id === p.id);
                            return (
                                <div key={p.id} className="product-card" onClick={() => handleProductClick(p)}
                                    style={inCart ? { borderColor: 'var(--primary)', background: 'rgba(59,130,246,0.04)' } : {}}>
                                    <div className="product-name">{p.name}</div>
                                    <div className="product-stock" style={{ color: 'var(--gray-500)' }}>
                                        {p.unit === 'kg' ? 'кг' : 'шт'}
                                    </div>
                                    {inCart && <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)', marginTop: 4 }}>В корзине: {inCart.qty}</div>}
                                </div>
                            );
                        })}
                    </div>

                    {cart.length > 0 && (
                        <div style={{ position: 'sticky', bottom: 0, background: '#fff', padding: '12px 0', borderTop: '1px solid var(--gray-200)', marginTop: 16 }}>
                            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Корзина ({cart.length} поз.)</div>
                            {cart.map(c => (
                                <div key={c.product_id} className="card" style={{ marginBottom: 6, padding: '8px 12px' }}>
                                    <div className="flex justify-between items-center">
                                        <span style={{ fontSize: 13, fontWeight: 500 }}>{c.product_name}</span>
                                        <div className="flex items-center gap-2">
                                            <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); updateQty(c.product_id, c.qty - 1); }}>−</button>
                                            <span style={{ fontWeight: 700, minWidth: 20, textAlign: 'center' }}>{c.qty}</span>
                                            <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); updateQty(c.product_id, c.qty + 1); }}>+</button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            <button className="btn btn-primary" style={{ width: '100%', marginTop: 8 }} onClick={handleSubmit} disabled={saving}>
                                {saving ? 'Отправка...' : 'Отправить заявку'}
                            </button>
                        </div>
                    )}

                    {filtered.length === 0 && (
                        <div className="empty-state"><div className="empty-icon"><Package size={48} strokeWidth={1} /></div><div>Нет товаров</div></div>
                    )}
                </div>
            )}

            {tab === 'orders' && (
                <div>
                    {orders.length === 0 ? (
                        <div className="empty-state"><div className="empty-icon"><ClipboardList size={48} strokeWidth={1} /></div><div>Нет заявок</div></div>
                    ) : orders.map(o => (
                        <div key={o.id} className="card">
                            <div className="card-header">
                                <span className="card-title">Заявка #{o.id}</span>
                                <span className={`badge ${statusBadge[o.status] || 'badge-draft'}`}>{statusLabel[o.status] || o.status}</span>
                            </div>
                            <div className="card-subtitle">{o.items.length} поз. • {new Date(o.created_at).toLocaleString('ru')}</div>
                            <div className="flex gap-2 mt-2">
                                <button className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => setDetailOrder(o)}>
                                    <Eye size={14} /> Подробнее
                                </button>
                                <button className="btn btn-outline btn-sm" style={{ flex: 1 }} onClick={() => handlePrint(o)}>
                                    <Printer size={14} /> Печать
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Detail Modal */}
            {detailOrder && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setDetailOrder(null); }}>
                    <div className="modal-content" style={{ maxWidth: 450 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <div className="modal-title" style={{ marginBottom: 0 }}>
                                Заявка #{detailOrder.id}
                                <span className={`badge ${statusBadge[detailOrder.status] || 'badge-draft'}`} style={{ marginLeft: 8, verticalAlign: 'middle' }}>
                                    {statusLabel[detailOrder.status] || detailOrder.status}
                                </span>
                            </div>
                            <button className="btn btn-ghost btn-sm" onClick={() => setDetailOrder(null)}><X size={18} /></button>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 12 }}>{new Date(detailOrder.created_at).toLocaleString('ru')}</div>
                        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                            <thead><tr style={{ borderBottom: '2px solid var(--gray-200)' }}>
                                <th style={{ padding: '6px 4px', textAlign: 'left' }}>Товар</th>
                                <th style={{ padding: '6px 4px', width: 80, textAlign: 'center' }}>Кол-во</th>
                            </tr></thead>
                            <tbody>
                                {detailOrder.items.map(it => (
                                    <tr key={it.id} style={{ borderBottom: '1px solid var(--gray-100)' }}>
                                        <td style={{ padding: '6px 4px', fontWeight: 500 }}>{it.product_name || `#${it.product_id}`}</td>
                                        <td style={{ padding: '6px 4px', textAlign: 'center' }}>{it.qty} {it.unit === 'kg' ? 'кг' : 'шт'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setDetailOrder(null)}>Закрыть</button>
                            <button className="btn btn-outline flex-1" onClick={() => handlePrint(detailOrder)}>
                                <Printer size={14} /> Печать
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Product Quantity Modal */}
            {selectedProduct && (
                <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setSelectedProduct(null); }}>
                    <div className="modal-content" style={{ maxWidth: 350 }}>
                        <div className="modal-title">{selectedProduct.name}</div>
                        <div className="form-group" style={{ marginBottom: 16 }}>
                            <label>Количество ({selectedProduct.unit === 'kg' ? 'кг' : 'шт'})</label>
                            <input
                                type="number"
                                step={selectedProduct.unit === 'kg' ? '0.1' : '1'}
                                className="form-control"
                                value={inputQty}
                                onChange={e => setInputQty(e.target.value)}
                                min="0"
                                autoFocus
                                onKeyDown={e => { if (e.key === 'Enter') handleAddToCartFromModal(); }}
                            />
                        </div>
                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={() => setSelectedProduct(null)}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handleAddToCartFromModal}>Сохранить</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/http';
import { useCartStore } from '../../store/cart.store';
import type { Customer } from '../../types/models';

export default function CartPage() {
    const cart = useCartStore();
    const navigate = useNavigate();
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [paymentType, setPaymentType] = useState('cash');
    const [customerId, setCustomerId] = useState(0);
    const [paidCash, setPaidCash] = useState('');
    const [paidKaspi, setPaidKaspi] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        api.get('/customers').then((r) => setCustomers(r.data));
    }, []);

    const total = cart.total();

    const handleSubmit = async () => {
        setLoading(true);
        try {
            const saleData = {
                customer_id: customerId || null,
                payment_type: paymentType,
                paid_cash: Number(paidCash) || 0,
                paid_kaspi: Number(paidKaspi) || 0,
                items: cart.items.map((i) => ({
                    product_id: i.product_id,
                    qty: i.qty,
                    price: i.price,
                })),
            };
            const res = await api.post('/sales', saleData);
            // Auto-confirm
            await api.post(`/sales/${res.data.id}/confirm`);
            cart.clear();
            alert('Продажа оформлена!');
            navigate('/sales');
        } catch (e: any) {
            alert(e.response?.data?.detail || 'Ошибка при оформлении');
        } finally {
            setLoading(false);
        }
    };

    if (cart.items.length === 0) {
        return (
            <div>
                <div className="empty-state">
                    <div className="empty-icon">🛒</div>
                    <div>Корзина пуста</div>
                    <button className="btn btn-primary mt-4" onClick={() => navigate('/sales')}>К товарам</button>
                </div>
            </div>
        );
    }

    return (
        <div>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>Корзина</h2>

            {cart.items.map((item) => (
                <div key={item.product_id} className="card">
                    <div className="flex justify-between items-center">
                        <div>
                            <div className="card-title">{item.product_name}</div>
                            <div className="card-subtitle">
                                {item.qty} {item.unit === 'kg' ? 'кг' : 'шт'} × {item.price} ₸
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="font-bold">{item.total.toFixed(0)} ₸</span>
                            <button className="btn btn-danger btn-sm" onClick={() => cart.removeItem(item.product_id)}>✕</button>
                        </div>
                    </div>
                </div>
            ))}

            <div className="sum-row">
                <span>Итого:</span>
                <span>{total.toFixed(0)} ₸</span>
            </div>

            <div className="mt-4">
                <label className="text-sm font-bold">Способ оплаты</label>
                <div className="payment-options mt-2">
                    {['cash', 'kaspi', 'debt', 'mixed'].map((t) => (
                        <div key={t} className={`payment-option ${paymentType === t ? 'selected' : ''}`}
                            onClick={() => setPaymentType(t)}>
                            <div className="pay-icon">
                                {t === 'cash' ? '💵' : t === 'kaspi' ? '📱' : t === 'debt' ? '📋' : '🔀'}
                            </div>
                            {t === 'cash' ? 'Наличные' : t === 'kaspi' ? 'Kaspi' : t === 'debt' ? 'В долг' : 'Смешанная'}
                        </div>
                    ))}
                </div>
            </div>

            {paymentType === 'mixed' && (
                <div className="flex gap-2 mb-4">
                    <div className="form-group flex-1">
                        <label>Наличные</label>
                        <input className="form-control" type="number" value={paidCash}
                            onChange={(e) => setPaidCash(e.target.value)} placeholder="0" />
                    </div>
                    <div className="form-group flex-1">
                        <label>Kaspi</label>
                        <input className="form-control" type="number" value={paidKaspi}
                            onChange={(e) => setPaidKaspi(e.target.value)} placeholder="0" />
                    </div>
                </div>
            )}

            {(paymentType === 'debt' || paymentType === 'mixed') && (
                <div className="form-group">
                    <label>Магазин (для долга)</label>
                    <select className="form-control" value={customerId}
                        onChange={(e) => setCustomerId(Number(e.target.value))}>
                        <option value={0}>Выберите магазин</option>
                        {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                </div>
            )}

            {paymentType === 'mixed' && (
                <div className="text-sm mb-4">
                    <span className="text-muted">В долг: </span>
                    <span className="font-bold text-danger">
                        {Math.max(total - (Number(paidCash) || 0) - (Number(paidKaspi) || 0), 0).toFixed(0)} ₸
                    </span>
                </div>
            )}

            <button className="btn btn-success btn-block" onClick={handleSubmit} disabled={loading}>
                {loading ? 'Оформление...' : `Оформить продажу — ${total.toFixed(0)} ₸`}
            </button>
        </div>
    );
}

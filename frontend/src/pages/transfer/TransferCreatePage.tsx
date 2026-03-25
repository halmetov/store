import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/http';
import type { Product, User } from '../../types/models';

interface Item { product_id: number; qty: string; }

export default function TransferCreatePage() {
    const [drivers, setDrivers] = useState<User[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [driverId, setDriverId] = useState(0);
    const [items, setItems] = useState<Item[]>([]);
    const navigate = useNavigate();

    useEffect(() => {
        api.get('/users').then((r) => setDrivers(r.data.filter((u: User) => u.role === 'driver')));
        api.get('/products').then((r) => setProducts(r.data));
    }, []);

    const addItem = () => setItems([...items, { product_id: 0, qty: '' }]);
    const removeItem = (idx: number) => setItems(items.filter((_, i) => i !== idx));
    const updateItem = (idx: number, f: string, v: string | number) =>
        setItems(items.map((it, i) => i === idx ? { ...it, [f]: v } : it));

    const handleSave = async () => {
        try {
            await api.post('/transfers', {
                driver_user_id: driverId,
                items: items.map((it) => ({
                    product_id: Number(it.product_id),
                    qty: Number(it.qty),
                })),
            });
            navigate('/transfers');
        } catch (e: any) {
            alert(e.response?.data?.detail || 'Ошибка');
        }
    };

    return (
        <div>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>Новая отгрузка</h2>

            <div className="form-group">
                <label>Водитель</label>
                <select className="form-control" value={driverId} onChange={(e) => setDriverId(Number(e.target.value))}>
                    <option value={0}>Выберите</option>
                    {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}
                </select>
            </div>

            <div className="flex justify-between items-center mb-2">
                <b className="text-sm">Товары</b>
                <button className="btn btn-outline btn-sm" onClick={addItem}>+ Товар</button>
            </div>

            {items.map((it, idx) => (
                <div key={idx} className="card">
                    <div className="flex gap-2">
                        <select className="form-control flex-1" value={it.product_id}
                            onChange={(e) => updateItem(idx, 'product_id', Number(e.target.value))}>
                            <option value={0}>Товар</option>
                            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <input className="form-control" style={{ width: 80 }} type="number" placeholder="Кол-во"
                            value={it.qty} onChange={(e) => updateItem(idx, 'qty', e.target.value)} />
                        <button className="btn btn-danger btn-sm" onClick={() => removeItem(idx)}>✕</button>
                    </div>
                </div>
            ))}

            <button className="btn btn-primary btn-block mt-4" onClick={handleSave} disabled={!driverId || items.length === 0}>
                Создать отгрузку
            </button>
        </div>
    );
}

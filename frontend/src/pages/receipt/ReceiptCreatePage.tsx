import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/http';
import type { Product, Supplier } from '../../types/models';

interface Item { product_id: number; qty: string; price: string; }

export default function ReceiptCreatePage() {
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [supplierId, setSupplierId] = useState(0);
    const [items, setItems] = useState<Item[]>([]);
    const navigate = useNavigate();

    useEffect(() => {
        api.get('/suppliers').then((r) => setSuppliers(r.data));
        api.get('/products').then((r) => setProducts(r.data));
    }, []);

    const addItem = () => setItems([...items, { product_id: 0, qty: '', price: '' }]);
    const removeItem = (idx: number) => setItems(items.filter((_, i) => i !== idx));
    const updateItem = (idx: number, f: string, v: string | number) =>
        setItems(items.map((it, i) => i === idx ? { ...it, [f]: v } : it));

    const total = items.reduce((s, it) => s + Number(it.qty) * Number(it.price), 0);

    const handleSave = async () => {
        // Get main warehouse
        const whRes = await api.get('/warehouses');
        const main = whRes.data.find((w: any) => w.type === 'main');
        if (!main) { alert('Главный склад не найден'); return; }

        await api.post('/receipts', {
            supplier_id: supplierId || null,
            warehouse_id: main.id,
            items: items.map((it) => ({
                product_id: Number(it.product_id),
                qty: Number(it.qty),
                price: Number(it.price),
            })),
        });
        navigate('/receipts');
    };

    return (
        <div>
            <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>Новый приход</h2>

            <div className="form-group">
                <label>Поставщик (необязательно)</label>
                <select className="form-control" value={supplierId} onChange={(e) => setSupplierId(Number(e.target.value))}>
                    <option value={0}>Без поставщика</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
            </div>

            <div className="flex justify-between items-center mb-2">
                <b className="text-sm">Товары</b>
                <button className="btn btn-outline btn-sm" onClick={addItem}>+ Товар</button>
            </div>

            {items.map((it, idx) => (
                <div key={idx} className="card">
                    <div className="form-group">
                        <select className="form-control" value={it.product_id}
                            onChange={(e) => updateItem(idx, 'product_id', Number(e.target.value))}>
                            <option value={0}>Товар</option>
                            {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.unit === 'kg' ? 'кг' : 'шт'})</option>)}
                        </select>
                    </div>
                    <div className="flex gap-2">
                        <input className="form-control flex-1" type="number" placeholder="Кол-во"
                            value={it.qty} onChange={(e) => updateItem(idx, 'qty', e.target.value)} />
                        <input className="form-control flex-1" type="number" placeholder="Цена"
                            value={it.price} onChange={(e) => updateItem(idx, 'price', e.target.value)} />
                        <button className="btn btn-danger btn-sm" onClick={() => removeItem(idx)}>✕</button>
                    </div>
                </div>
            ))}

            <div className="sum-row">
                <span>Итого:</span>
                <span>{total.toFixed(0)} ₸</span>
            </div>

            <button className="btn btn-primary btn-block mt-4" onClick={handleSave} disabled={items.length === 0}>
                Создать приход
            </button>
        </div>
    );
}

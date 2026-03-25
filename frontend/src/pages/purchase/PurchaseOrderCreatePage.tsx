import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/http';
import type { Product, Supplier } from '../../types/models';
import { Plus, Trash2 } from 'lucide-react';

interface Item { product_id: number; product_name: string; qty: string; }

export default function PurchaseOrderCreatePage() {
    const [suppliers, setSuppliers] = useState<Supplier[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [supplierId, setSupplierId] = useState(0);
    const [items, setItems] = useState<Item[]>([]);
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);
    const [printData, setPrintData] = useState<any>(null);
    const navigate = useNavigate();

    useEffect(() => {
        api.get('/suppliers').then((r) => setSuppliers(r.data));
        api.get('/products').then((r) => setProducts(r.data));
    }, []);

    const addItem = () => setItems([...items, { product_id: 0, product_name: '', qty: '' }]);

    const updateItem = (idx: number, field: string, value: string | number) => {
        setItems(items.map((it, i) => i === idx ? { ...it, [field]: value } : it));
    };

    const removeItem = (idx: number) => setItems(items.filter((_, i) => i !== idx));

    const handleSave = async () => {
        if (!supplierId || items.length === 0) return;
        setSaving(true);
        try {
            const res = await api.post('/purchase-orders', {
                supplier_id: supplierId,
                note,
                items: items.map((it) => ({
                    product_id: Number(it.product_id),
                    qty: Number(it.qty),
                    price: 0,
                })),
            });
            // Prepare print data
            const supplier = suppliers.find(s => s.id === supplierId);
            setPrintData({
                id: res.data.id,
                supplier_name: supplier?.name || '',
                note,
                items: items.map(it => {
                    const p = products.find(pr => pr.id === Number(it.product_id));
                    return {
                        product_name: p?.name || it.product_name,
                        unit: p?.unit === 'kg' ? 'кг' : 'шт',
                        qty: Number(it.qty),
                    };
                }),
                created_at: new Date().toLocaleDateString('ru-RU'),
            });
        } catch (err) {
            alert('Ошибка при создании заказа');
        } finally {
            setSaving(false);
        }
    };

    const handlePrint = () => {
        window.print();
    };

    const handleClose = () => {
        navigate('/purchase-orders');
    };

    if (printData) {
        return (
            <div>
                <div className="invoice-print" id="invoice">
                    <h2>Накладная на заказ #{printData.id}</h2>
                    <p><strong>Дата:</strong> {printData.created_at}</p>
                    <p><strong>Поставщик:</strong> {printData.supplier_name}</p>
                    {printData.note && <p><strong>Заметка:</strong> {printData.note}</p>}
                    <table>
                        <thead>
                            <tr>
                                <th>№</th>
                                <th>Товар</th>
                                <th>Ед.</th>
                                <th>Кол-во</th>
                            </tr>
                        </thead>
                        <tbody>
                            {printData.items.map((it: any, idx: number) => (
                                <tr key={idx}>
                                    <td>{idx + 1}</td>
                                    <td>{it.product_name}</td>
                                    <td>{it.unit}</td>
                                    <td>{it.qty}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <div style={{ marginTop: 24, display: 'flex', justifyContent: 'space-between' }}>
                        <div>Подпись _______________</div>
                        <div>Дата _______________</div>
                    </div>
                </div>
                <div className="flex gap-2 mt-4 no-print" style={{ padding: '0 20px' }}>
                    <button className="btn btn-primary flex-1" onClick={handlePrint}>Печать</button>
                    <button className="btn btn-outline flex-1" onClick={handleClose}>Закрыть</button>
                </div>
            </div>
        );
    }

    return (
        <div>
            <div className="page-header">
                <h2>Новый заказ</h2>
            </div>

            <div className="form-group">
                <label>Поставщик</label>
                <select className="form-control" value={supplierId} onChange={(e) => setSupplierId(Number(e.target.value))}>
                    <option value={0}>Выберите</option>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
            </div>

            <div className="flex justify-between items-center mb-2">
                <b className="text-sm">Товары</b>
                <button className="btn btn-outline btn-sm" onClick={addItem}>
                    <Plus size={14} /> Товар
                </button>
            </div>

            {items.map((it, idx) => (
                <div key={idx} className="card">
                    <div className="form-group">
                        <select className="form-control" value={it.product_id}
                            onChange={(e) => {
                                const p = products.find((p) => p.id === Number(e.target.value));
                                updateItem(idx, 'product_id', Number(e.target.value));
                                if (p) updateItem(idx, 'product_name', p.name);
                            }}>
                            <option value={0}>Товар</option>
                            {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.unit === 'kg' ? 'кг' : 'шт'})</option>)}
                        </select>
                    </div>
                    <div className="flex gap-2 items-center">
                        <input className="form-control flex-1" type="number" placeholder="Кол-во"
                            value={it.qty} onChange={(e) => updateItem(idx, 'qty', e.target.value)} />
                        <button className="btn btn-ghost" onClick={() => removeItem(idx)}>
                            <Trash2 size={16} />
                        </button>
                    </div>
                </div>
            ))}

            <div className="form-group mt-4">
                <label>Заметка</label>
                <input className="form-control" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>

            <button className="btn btn-primary btn-block mt-4" onClick={handleSave}
                disabled={!supplierId || items.length === 0 || saving}>
                {saving ? 'Создание...' : 'Создать заказ'}
            </button>
        </div>
    );
}

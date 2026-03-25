import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { StockItem } from '../../types/models';

interface ReturnItem { product_id: number; product_name: string; qty: string; unit: string; }

export default function ReturnToMainPage() {
    const [stock, setStock] = useState<StockItem[]>([]);
    const [items, setItems] = useState<ReturnItem[]>([]);
    const [loading, setLoading] = useState(false);

    const [cashDep, setCashDep] = useState('');
    const [kaspiDep, setKaspiDep] = useState('');
    const [depModal, setDepModal] = useState(false);
    const [depositing, setDepositing] = useState(false);

    useEffect(() => {
        api.get('/stock/my').then((r) => setStock(r.data));
    }, []);

    const addProduct = (s: StockItem) => {
        if (items.find((i) => i.product_id === s.product_id)) return;
        setItems([...items, { product_id: s.product_id, product_name: s.product_name, qty: '', unit: s.unit }]);
    };

    const updateQty = (pid: number, qty: string) => {
        setItems(items.map((i) => i.product_id === pid ? { ...i, qty } : i));
    };

    const removeItem = (pid: number) => {
        setItems(items.filter((i) => i.product_id !== pid));
    };

    const handleSubmit = async () => {
        setLoading(true);
        try {
            const res = await api.post('/returns', {
                items: items.map((i) => ({ product_id: i.product_id, qty: Number(i.qty) })),
            });
            await api.post(`/returns/${res.data.id}/confirm`);
            alert('Возврат оформлен!');
            setItems([]);
            api.get('/stock/my').then((r) => setStock(r.data));
        } catch (e: any) {
            alert(e.response?.data?.detail || 'Ошибка');
        } finally {
            setLoading(false);
        }
    };

    const handleDeposit = async () => {
        const c = Number(cashDep) || 0;
        const k = Number(kaspiDep) || 0;
        if (c < 0 || k < 0) return alert('Сумма не может быть отрицательной');
        setDepositing(true);
        try {
            await api.post('/sales/driver-cash/deposit', { cash: c, kaspi: k });
            alert('Сдано успешно');
            setDepModal(false);
            setCashDep('');
            setKaspiDep('');
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка');
        } finally {
            setDepositing(false);
        }
    };

    const selectAll = () => {
        const remaining = stock.filter((s) => s.qty > 0 && !items.find((i) => i.product_id === s.product_id));
        if (remaining.length === 0) return;
        setItems([
            ...items,
            ...remaining.map((s) => ({
                product_id: s.product_id,
                product_name: s.product_name,
                qty: String(s.qty),
                unit: s.unit,
            })),
        ]);
    };

    const availableStock = stock.filter((s) => s.qty > 0 && !items.find((i) => i.product_id === s.product_id));

    return (
        <div>
            <div className="flex justify-between items-center mb-4">
                <h2 style={{ fontSize: 18, fontWeight: 600 }}>Возврат и Отчёт</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setDepModal(true)}>
                    Отчитаться
                </button>
            </div>

            <div className="text-sm text-muted mb-4">Выберите товары для возврата на главный склад</div>

            {availableStock.length > 0 && (
                <button className="btn btn-outline btn-block mb-4" onClick={selectAll} style={{ fontWeight: 600 }}>
                    Выбрать все ({availableStock.length})
                </button>
            )}

            {availableStock.map((s) => (
                <div key={s.product_id} className="list-item" onClick={() => addProduct(s)} style={{ cursor: 'pointer' }}>
                    <div>
                        <div className="list-item-title">{s.product_name}</div>
                        <div className="list-item-subtitle">Ост: {s.qty} {s.unit === 'kg' ? 'кг' : 'шт'}</div>
                    </div>
                    <button className="btn btn-outline btn-sm">+</button>
                </div>
            ))}

            {items.length > 0 && (
                <div className="mt-4">
                    <h3 className="text-sm font-bold mb-2">К возврату:</h3>
                    {items.map((it) => (
                        <div key={it.product_id} className="card">
                            <div className="flex gap-2 items-center">
                                <div className="flex-1">
                                    <div className="card-title">{it.product_name}</div>
                                </div>
                                <input className="form-control" style={{ width: 80 }} type="number"
                                    value={it.qty} onChange={(e) => updateQty(it.product_id, e.target.value)}
                                    placeholder="Кол-во" step={it.unit === 'kg' ? '0.1' : '1'} />
                                <button className="btn btn-danger btn-sm" onClick={() => removeItem(it.product_id)}>✕</button>
                            </div>
                        </div>
                    ))}

                    <button className="btn btn-primary btn-block mt-4" onClick={handleSubmit} disabled={loading || items.some((i) => !i.qty)}>
                        {loading ? 'Оформление...' : 'Оформить возврат'}
                    </button>
                </div>
            )}

            {stock.length === 0 && (
                <div className="empty-state">
                    <div className="empty-icon">📦</div>
                    <div>Нет товаров для возврата</div>
                </div>
            )}

            {depModal && (
                <div className="modal-overlay" onClick={() => setDepModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <h3 className="mb-4 text-lg font-bold">Отчёт: Оставить деньги</h3>

                        <button className="btn btn-outline btn-block mb-4" style={{ fontWeight: 600 }}
                            onClick={async () => {
                                try {
                                    const r = await api.get('/sales/driver-cash');
                                    setCashDep(String(Math.max(0, Math.floor(r.data.cash))));
                                    setKaspiDep(String(Math.max(0, Math.floor(r.data.kaspi))));
                                } catch { alert('Ошибка загрузки баланса'); }
                            }}>
                            Всё
                        </button>

                        <div className="form-group">
                            <label>Сданная сумма (Наличные)</label>
                            <input className="form-control" type="number" inputMode="numeric" value={cashDep} onChange={e => setCashDep(e.target.value)} />
                        </div>

                        <div className="form-group mt-3">
                            <label>Сданная сумма (Каспи)</label>
                            <input className="form-control" type="number" inputMode="numeric" value={kaspiDep} onChange={e => setKaspiDep(e.target.value)} />
                        </div>

                        <div className="flex gap-2 mt-4">
                            <button className="btn btn-outline flex-1" onClick={() => setDepModal(false)}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handleDeposit} disabled={depositing || (!cashDep && !kaspiDep)}>
                                {depositing ? 'Загрузка...' : 'Выдать'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

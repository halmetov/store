import { useEffect, useState, useRef } from 'react';
import api from '../../api/http';
import type { Product, Category, StockItem } from '../../types/models';
import { Plus, Pencil, Trash2, Search, AlertTriangle, Package, Upload, X } from 'lucide-react';

export default function ProductsPage() {
    const [products, setProducts] = useState<Product[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [stock, setStock] = useState<StockItem[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState({ name: '', category_id: 0, unit: 'kg', sale_price: '', barcode: '', min_stock: '' });
    const [search, setSearch] = useState('');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const load = () => {
        api.get('/products').then((r) => setProducts(r.data));
        api.get('/categories').then((r) => setCategories(r.data));
        api.get('/stock').then((r) => setStock(r.data));
    };
    useEffect(() => { load(); }, []);

    const getStockQty = (pid: number) => {
        const s = stock.find((i) => i.product_id === pid);
        return s ? s.qty : 0;
    };

    const isLowStock = (p: Product) => {
        if (!p.min_stock || p.min_stock <= 0) return false;
        return getStockQty(p.id) < p.min_stock;
    };

    const resetForm = () => {
        setForm({ name: '', category_id: 0, unit: 'kg', sale_price: '', barcode: '', min_stock: '' });
        setEditingId(null);
        setShowModal(false);
        setImageFile(null);
        setImagePreview(null);
    };

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
    };

    const uploadImage = async (productId: number) => {
        if (!imageFile) return;
        const formData = new FormData();
        formData.append('file', imageFile);
        await api.post(`/products/${productId}/upload-image`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
        });
    };

    const handleSave = async () => {
        const data: any = {
            ...form,
            category_id: Number(form.category_id),
            sale_price: Number(form.sale_price),
            min_stock: form.min_stock ? Number(form.min_stock) : null,
        };
        let productId = editingId;
        if (editingId) {
            await api.put(`/products/${editingId}`, data);
        } else {
            const res = await api.post('/products', data);
            productId = res.data.id;
        }
        if (imageFile && productId) {
            await uploadImage(productId);
        }
        resetForm();
        load();
    };

    const handleEdit = (p: Product) => {
        setForm({
            name: p.name,
            category_id: p.category_id,
            unit: p.unit,
            sale_price: String(p.sale_price),
            barcode: p.barcode || '',
            min_stock: p.min_stock ? String(p.min_stock) : '',
        });
        setEditingId(p.id);
        setImageFile(null);
        setImagePreview(p.image_url || null);
        setShowModal(true);
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Удалить товар?')) return;
        try {
            await api.delete(`/products/${id}`);
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при удалении');
        }
    };

    const filtered = products.filter(p =>
        !search || p.name.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div>
            <div className="page-header">
                <h2>Товары</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
                    <Plus size={14} /> Добавить
                </button>
            </div>

            <div className="search-bar">
                <span className="search-icon"><Search size={16} /></span>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Поиск товара..." />
            </div>

            {filtered.length === 0 && (
                <div className="empty-state">
                    <div className="empty-icon"><Package size={48} strokeWidth={1} /></div>
                    <div>Нет товаров</div>
                </div>
            )}

            {filtered.map((p) => (
                <div key={p.id} className={`card ${isLowStock(p) ? 'low-stock' : ''}`}>
                    <div className="flex justify-between items-center">
                        <div style={{ flex: 1 }}>
                            <div className="card-title">{p.name}</div>
                            <div className="card-subtitle">
                                {p.category_name} • {p.unit === 'kg' ? 'кг' : 'шт'}
                                {' '} • Остаток: {getStockQty(p.id)}
                            </div>
                            {isLowStock(p) && (
                                <div className="low-stock-badge" style={{ marginTop: 4 }}>
                                    <AlertTriangle size={12} /> Ниже минимума ({p.min_stock})
                                </div>
                            )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontWeight: 700, fontSize: 15, color: 'var(--primary)' }}>{p.sale_price} ₸</span>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleEdit(p)}>
                                <Pencil size={14} />
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(p.id)} style={{ color: 'var(--danger)' }}>
                                <Trash2 size={14} />
                            </button>
                        </div>
                    </div>
                </div>
            ))}

            {/* Modal Form */}
            {showModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) resetForm(); }}>
                    <div className="modal-content">
                        <div className="modal-title">
                            {editingId ? 'Редактировать товар' : 'Новый товар'}
                        </div>
                        <div className="form-group">
                            <label>Название</label>
                            <input className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
                        </div>
                        <div className="form-group">
                            <label>Категория</label>
                            <select className="form-control" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: Number(e.target.value) })}>
                                <option value={0}>Выберите</option>
                                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                        </div>
                        <div className="flex gap-2">
                            <div className="form-group flex-1">
                                <label>Ед. изм.</label>
                                <select className="form-control" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
                                    <option value="kg">кг</option>
                                    <option value="pcs">шт</option>
                                </select>
                            </div>
                            <div className="form-group flex-1">
                                <label>Цена продажи</label>
                                <input className="form-control" type="number" value={form.sale_price} onChange={(e) => setForm({ ...form, sale_price: e.target.value })} />
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <div className="form-group flex-1">
                                <label>Штрихкод</label>
                                <input className="form-control" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
                            </div>
                            <div className="form-group flex-1">
                                <label>Минимум на складе</label>
                                <input className="form-control" type="number" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} placeholder="0" />
                            </div>
                        </div>

                        {/* Photo upload */}
                        <div className="form-group">
                            <label>Фото товара</label>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handleImageChange}
                                style={{ display: 'none' }}
                            />
                            {imagePreview ? (
                                <div style={{ position: 'relative', display: 'inline-block' }}>
                                    <img
                                        src={imagePreview}
                                        alt="Preview"
                                        style={{
                                            width: 120, height: 120, objectFit: 'cover',
                                            borderRadius: 'var(--radius)', border: '1px solid var(--gray-200)'
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => { setImageFile(null); setImagePreview(null); }}
                                        style={{
                                            position: 'absolute', top: -6, right: -6,
                                            background: 'var(--danger)', color: '#fff',
                                            border: 'none', borderRadius: '50%', width: 22, height: 22,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            cursor: 'pointer', padding: 0
                                        }}
                                    >
                                        <X size={12} />
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    className="btn btn-outline"
                                    onClick={() => fileInputRef.current?.click()}
                                    style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                                >
                                    <Upload size={14} /> Загрузить фото
                                </button>
                            )}
                        </div>

                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={resetForm}>Отмена</button>
                            <button className="btn btn-primary flex-1" onClick={handleSave}>
                                {editingId ? 'Обновить' : 'Сохранить'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { Category } from '../../types/models';
import { Plus, Pencil, Trash2, FolderOpen } from 'lucide-react';

export default function CategoriesPage() {
    const [items, setItems] = useState<Category[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [name, setName] = useState('');

    const load = () => api.get('/categories').then((r) => setItems(r.data));
    useEffect(() => { load(); }, []);

    const resetForm = () => {
        setName('');
        setEditingId(null);
        setShowModal(false);
    };

    const handleSave = async () => {
        if (!name.trim()) return;
        if (editingId) {
            await api.put(`/categories/${editingId}`, { name });
        } else {
            await api.post('/categories', { name });
        }
        resetForm();
        load();
    };

    const handleEdit = (c: Category) => {
        setName(c.name);
        setEditingId(c.id);
        setShowModal(true);
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Удалить категорию?')) return;
        try {
            await api.delete(`/categories/${id}`);
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при удалении');
        }
    };

    return (
        <div>
            <div className="page-header">
                <h2>Категории</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
                    <Plus size={14} /> Добавить
                </button>
            </div>

            {items.length === 0 && (
                <div className="empty-state">
                    <div className="empty-icon"><FolderOpen size={48} strokeWidth={1} /></div>
                    <div>Нет категорий</div>
                </div>
            )}

            {items.map((c) => (
                <div key={c.id} className="card">
                    <div className="flex justify-between items-center">
                        <div className="card-title">{c.name}</div>
                        <div className="flex gap-2">
                            <button className="btn btn-ghost btn-sm" onClick={() => handleEdit(c)}>
                                <Pencil size={14} />
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(c.id)} style={{ color: 'var(--danger)' }}>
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
                            {editingId ? 'Редактировать категорию' : 'Новая категория'}
                        </div>
                        <div className="form-group">
                            <label>Название</label>
                            <input className="form-control" value={name} onChange={(e) => setName(e.target.value)} placeholder="Введите название" autoFocus />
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

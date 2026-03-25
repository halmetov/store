import { useEffect, useState } from 'react';
import api from '../../api/http';
import type { User } from '../../types/models';
import { Plus, Pencil, Trash2 } from 'lucide-react';

export default function UsersPage() {
    const [items, setItems] = useState<User[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState({ full_name: '', phone: '', role: 'driver', password: '' });

    const load = () => api.get('/users').then((r) => setItems(r.data));
    useEffect(() => { load(); }, []);

    const resetForm = () => {
        setForm({ full_name: '', phone: '', role: 'driver', password: '' });
        setEditingId(null);
        setShowModal(false);
    };

    const handleSave = async () => {
        if (editingId) {
            const data: any = { full_name: form.full_name, phone: form.phone, role: form.role };
            if (form.password) data.password = form.password;
            await api.put(`/users/${editingId}`, data);
        } else {
            await api.post('/users', form);
        }
        resetForm();
        load();
    };

    const handleEdit = (u: User) => {
        setForm({ full_name: u.full_name, phone: u.phone, role: u.role, password: '' });
        setEditingId(u.id);
        setShowModal(true);
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Удалить сотрудника?')) return;
        try {
            await api.delete(`/users/${id}`);
            load();
        } catch (err: any) {
            alert(err?.response?.data?.detail || 'Ошибка при удалении');
        }
    };

    const roleLabel = (r: string) => {
        if (r === 'admin') return 'Админ';
        if (r === 'manager') return 'Менеджер';
        return 'Водитель';
    };

    return (
        <div>
            <div className="page-header">
                <h2>Сотрудники</h2>
                <button className="btn btn-primary btn-sm" onClick={() => setShowModal(true)}>
                    <Plus size={14} /> Добавить
                </button>
            </div>

            {items.map((u) => (
                <div key={u.id} className="card">
                    <div className="flex justify-between items-center">
                        <div>
                            <div className="card-title">{u.full_name}</div>
                            <div className="card-subtitle">{u.phone} • {roleLabel(u.role)}</div>
                        </div>
                        <div className="flex gap-2 items-center">
                            <span className={`badge ${u.is_active ? 'badge-confirmed' : 'badge-cancelled'}`}>
                                {u.is_active ? 'Активен' : 'Неактивен'}
                            </span>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleEdit(u)}>
                                <Pencil size={14} />
                            </button>
                            <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(u.id)} style={{ color: 'var(--danger)' }}>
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
                            {editingId ? 'Редактировать сотрудника' : 'Новый сотрудник'}
                        </div>
                        <div className="form-group">
                            <label>ФИО</label>
                            <input className="form-control" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} autoFocus />
                        </div>
                        <div className="form-group">
                            <label>Телефон / Логин</label>
                            <input className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                        </div>
                        <div className="form-group">
                            <label>Роль</label>
                            <select className="form-control" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                                <option value="admin">Админ</option>
                                <option value="manager">Менеджер</option>
                                <option value="driver">Водитель</option>
                            </select>
                        </div>
                        <div className="form-group">
                            <label>Пароль {editingId && '(оставьте пустым для сохранения текущего)'}</label>
                            <input className="form-control" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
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

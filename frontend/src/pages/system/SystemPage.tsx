import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import { FolderOpen, ShoppingBag, Building2, Store, Users } from 'lucide-react';

export default function SystemPage() {
    const isAdmin = useAuthStore((s) => s.user?.role === 'admin');

    return (
        <div>
            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 20, color: 'var(--gray-800)' }}>Система</h2>
            <div className="tiles-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
                <Link to="/categories" className="tile">
                    <div className="tile-icon"><FolderOpen size={22} /></div>
                    Категории
                </Link>
                <Link to="/products" className="tile">
                    <div className="tile-icon"><ShoppingBag size={22} /></div>
                    Товары
                </Link>
                <Link to="/suppliers" className="tile">
                    <div className="tile-icon"><Building2 size={22} /></div>
                    Поставщики
                </Link>
                <Link to="/customers" className="tile">
                    <div className="tile-icon"><Store size={22} /></div>
                    Магазины
                </Link>
                <Link to="/counterparties" className="tile">
                    <div className="tile-icon"><Users size={22} /></div>
                    Контрагенты
                </Link>
                {isAdmin && (
                    <Link to="/users" className="tile">
                        <div className="tile-icon"><Users size={22} /></div>
                        Сотрудники
                    </Link>
                )}
            </div>
        </div>
    );
}

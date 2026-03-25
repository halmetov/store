import { useState, useEffect, useCallback } from 'react';
import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import {
    LayoutDashboard,
    Package,
    ArrowDownToLine,
    Truck,
    ClipboardList,
    Settings,
    BarChart3,
    ShoppingCart,
    Store,
    LogOut,
    Menu,
    X,
    ChevronLeft,
    Users,
    ShoppingBag,
    Boxes,
    History,
    Undo2,
    CreditCard,
    Landmark,
    RefreshCcw,
} from 'lucide-react';

export default function AppShell() {
    const { user, logout } = useAuthStore();
    const navigate = useNavigate();
    const location = useLocation();
    const isHome = location.pathname === '/';
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [showLogoutModal, setShowLogoutModal] = useState(false);

    const isDriver = user?.role === 'driver';
    const isAdmin = user?.role === 'admin';
    const isManager = user?.role === 'manager';
    const isAdminOrManager = isAdmin || isManager;

    // Item 1: Prevent browser back button from exiting app on home page
    useEffect(() => {
        if (!isHome) return;
        // Push a duplicate entry so back stays on home
        window.history.pushState(null, '', '/');
        const onPopState = () => {
            window.history.pushState(null, '', '/');
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, [isHome]);

    // Item 5: Page title mapping
    const getPageTitle = useCallback(() => {
        const p = location.pathname;
        if (p === '/') return isDriver ? `Привет, ${user?.full_name}!` : 'Панель управления';
        const map: Record<string, string> = {
            '/stock': 'Склад', '/receipts': 'Приход', '/transfers': 'Отгрузка',
            '/purchase-orders': 'Заказы', '/pos': 'Продажа', '/sales': 'Продажа',
            '/system': 'Система', '/reports': 'Отчёты', '/cashbox': 'Касса',
            '/my-stock': 'Мои товары', '/driver-shipment': 'Отгрузить',
            '/returns': 'Возврат', '/customers': 'Магазины', '/expenses': 'Расходы',
            '/categories': 'Категории', '/products': 'Товары', '/suppliers': 'Поставщики',
            '/counterparties': 'Контрагенты', '/users': 'Пользователи',
            '/shop-orders': 'Заявки магазинов', '/shop-order': 'Заявка',
        };
        return map[p] || '';
    }, [location.pathname, isDriver, user]);

    const closeSidebar = () => setSidebarOpen(false);

    const isActive = (path: string) => {
        if (path === '/') return location.pathname === '/';
        return location.pathname.startsWith(path);
    };

    const roleLabel = (role: string) => {
        const map: Record<string, string> = {
            admin: 'Администратор',
            manager: 'Менеджер',
            driver: 'Водитель',
            shop: 'Магазин',
        };
        return map[role] || role;
    };

    const initials = user?.full_name
        ? user.full_name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
        : '?';

    const isShop = user?.role === 'shop';

    const driverLinks = [
        { to: '/', label: 'Главная', icon: LayoutDashboard },
        { to: '/sales', label: 'Продажа', icon: ShoppingCart },
        { to: '/driver-shipment', label: 'Отгрузить', icon: Truck },
        { to: '/my-stock', label: 'Мои товары', icon: Package },
        { to: '/stock', label: 'Главный склад', icon: Boxes },
        { to: '/returns', label: 'Возврат на склад', icon: Undo2 },
        { to: '/customers', label: 'Магазины', icon: Store },
        { to: '/reports', label: 'Отчёты', icon: BarChart3 },
    ];

    const shopLinks = [
        { to: '/', label: 'Главная', icon: LayoutDashboard },
        { to: '/shop-order', label: 'Заявка', icon: ClipboardList },
        { to: '/reports', label: 'Отчёты', icon: BarChart3 },
    ];

    const adminLinks = [
        {
            section: 'Основное', items: [
                { to: '/', label: 'Панель', icon: LayoutDashboard },
                { to: '/stock', label: 'Склад', icon: Package },
                { to: '/receipts', label: 'Приход', icon: ArrowDownToLine },
                { to: '/transfers', label: 'Отгрузка', icon: Truck },
                { to: '/purchase-orders', label: 'Заказы', icon: ClipboardList },
            ]
        },
        ...(isAdminOrManager ? [{
            section: 'Продажи', items: [
                { to: '/pos', label: 'Продажа', icon: ShoppingCart },
                { to: '/sales-history', label: 'История продаж', icon: History },
            ]
        }] : []),
        {
            section: 'Управление', items: [
                ...(isAdmin ? [{ to: '/reports', label: 'Отчёты', icon: BarChart3 }] : []),
                ...(isAdmin ? [{ to: '/cashbox', label: 'Касса', icon: Landmark }] : []),
                ...(isAdminOrManager ? [{ to: '/shop-orders', label: 'Заявки магазинов', icon: ClipboardList }] : []),
                { to: '/system', label: 'Система', icon: Settings },
            ]
        },
    ];

    const handleLogoutClick = () => {
        setShowLogoutModal(true);
    };

    const confirmLogout = () => {
        setShowLogoutModal(false);
        logout();
    };

    const handleClearCache = () => {
        if (confirm('Сбросить данные и очистить кэш? Это может решить проблемы с отображением.')) {
            localStorage.clear();
            sessionStorage.clear();
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.getRegistrations().then(registrations => {
                    for(let r of registrations) r.unregister();
                });
            }
            window.location.reload();
        }
    };

    return (
        <div className="app-shell">
            {/* Sidebar — hidden on mobile via CSS */}
            <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
                <div className="sidebar-brand">
                    <div className="sidebar-brand-icon">
                        <Boxes size={20} />
                    </div>
                    <div>
                        <div className="sidebar-brand-text">Управление</div>
                        <div className="sidebar-brand-sub">Склад и продажи</div>
                    </div>
                </div>

                <nav className="sidebar-nav">
                    {(isDriver || isShop) ? (
                        <div className="sidebar-section">
                            {(isDriver ? driverLinks : shopLinks).map(link => (
                                <Link
                                    key={link.to}
                                    to={link.to}
                                    className={`sidebar-link ${isActive(link.to) ? 'active' : ''}`}
                                    onClick={closeSidebar}
                                >
                                    <link.icon className="sidebar-icon" size={18} />
                                    {link.label}
                                </Link>
                            ))}
                        </div>
                    ) : (
                        adminLinks.map(section => (
                            <div className="sidebar-section" key={section.section}>
                                <div className="sidebar-section-title">{section.section}</div>
                                {section.items.map(link => (
                                    <Link
                                        key={link.to}
                                        to={link.to}
                                        className={`sidebar-link ${isActive(link.to) ? 'active' : ''}`}
                                        onClick={closeSidebar}
                                    >
                                        <link.icon className="sidebar-icon" size={18} />
                                        {link.label}
                                    </Link>
                                ))}
                            </div>
                        ))
                    )}
                </nav>

                <div className="sidebar-user">
                    <div className="sidebar-user-avatar">{initials}</div>
                    <div className="sidebar-user-info">
                        <div className="sidebar-user-name">{user?.full_name}</div>
                        <div className="sidebar-user-role">{roleLabel(user?.role || '')}</div>
                    </div>
                    <button className="sidebar-logout" onClick={handleClearCache} title="Очистить кэш" style={{ marginRight: 4 }}>
                        <RefreshCcw size={16} />
                    </button>
                    <button className="sidebar-logout" onClick={handleLogoutClick} title="Выйти">
                        <LogOut size={16} />
                    </button>
                </div>
            </aside>

            {/* Mobile Overlay */}
            {sidebarOpen && (
                <div className="mobile-overlay visible" onClick={closeSidebar} />
            )}

            {/* Main Content */}
            <div className="main-area">
                <div className="top-bar">
                    <div className="top-bar-left">
                        {/* Hamburger only on desktop, hidden on mobile */}
                        <button className="hamburger-btn desktop-only" onClick={() => setSidebarOpen(!sidebarOpen)}>
                            {sidebarOpen ? <X size={22} /> : <Menu size={22} />}
                        </button>
                        {!isHome && (
                            <button className="back-btn" onClick={() => navigate('/')}>
                                <ChevronLeft size={16} />
                                Назад
                            </button>
                        )}
                        <span className="top-bar-title" style={{ fontSize: 15, fontWeight: 700, color: 'var(--gray-800)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {getPageTitle()}
                        </span>
                    </div>
                    <div className="top-bar-right">
                        <span className="desktop-only" style={{ fontSize: 13, color: 'var(--gray-500)' }}>{user?.full_name}</span>
                        {/* Clear Cache button on mobile via top bar */}
                        <button className="mobile-logout-btn mobile-only" onClick={handleClearCache} title="Очистить кэш">
                            <RefreshCcw size={20} />
                        </button>
                        {/* Logout button on mobile */}
                        <button className="mobile-logout-btn mobile-only" onClick={handleLogoutClick} title="Выйти">
                            <LogOut size={20} />
                        </button>
                    </div>
                </div>

                <div className="page-content">
                    <Outlet />
                </div>
            </div>




            {/* Logout Confirmation Modal */}
            {showLogoutModal && (
                <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowLogoutModal(false); }}>
                    <div className="modal-content" style={{ maxWidth: 340, textAlign: 'center' }}>
                        <div style={{ fontSize: 48, marginBottom: 12 }}>
                            <LogOut size={48} strokeWidth={1} style={{ color: 'var(--danger)' }} />
                        </div>
                        <div className="modal-title" style={{ marginBottom: 8 }}>Выход из аккаунта</div>
                        <div className="text-sm text-muted" style={{ marginBottom: 24 }}>
                            Вы действительно хотите выйти из аккаунта?
                        </div>
                        <div className="flex gap-2">
                            <button className="btn btn-outline flex-1" onClick={() => setShowLogoutModal(false)}>Отмена</button>
                            <button className="btn btn-danger flex-1" onClick={confirmLogout}>Выйти</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/auth.store';
import LoginPage from './pages/auth/LoginPage';
import HomePage from './pages/home/HomePage';
import AppShell from './components/layout/AppShell';
import CategoriesPage from './pages/system/CategoriesPage';
import ProductsPage from './pages/system/ProductsPage';
import SuppliersPage from './pages/system/SuppliersPage';
import CustomersPage from './pages/system/CustomersPage';
import CounterpartiesPage from './pages/system/CounterpartiesPage';
import UsersPage from './pages/system/UsersPage';
import MainStockPage from './pages/warehouse/MainStockPage';
import DriverStockPage from './pages/warehouse/DriverStockPage';
import PurchaseOrdersPage from './pages/purchase/PurchaseOrdersPage';
import ReceiptsPage from './pages/receipt/ReceiptsPage';
import TransfersPage from './pages/transfer/TransfersPage';
import ReturnToMainPage from './pages/returns/ReturnToMainPage';
import ReportsPage from './pages/reports/ReportsPage';
import SystemPage from './pages/system/SystemPage';
import POSPage from './pages/pos/POSPage';
import ExpensesPage from './pages/expenses/ExpensesPage';
import CashboxPage from './pages/cashbox/CashboxPage';
import DriverShipmentPage from './pages/transfer/DriverShipmentPage';
import ShopOrderPage from './pages/shop/ShopOrderPage';
import AdminShopOrdersPage from './pages/shop/AdminShopOrdersPage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
    const { user, loading } = useAuthStore();
    if (loading) return <div className="text-center mt-4">Загрузка...</div>;
    if (!user) return <Navigate to="/login" />;
    return <>{children}</>;
}

function RoleRoute({ children, roles }: { children: React.ReactNode; roles: string[] }) {
    const { user } = useAuthStore();
    if (!user || !roles.includes(user.role)) return <Navigate to="/" />;
    return <>{children}</>;
}

export default function App() {
    const { loadUser, loading } = useAuthStore();

    useEffect(() => {
        loadUser();
    }, []);

    if (loading) {
        return <div className="login-page"><div style={{ color: '#fff', fontSize: 18 }}>Загрузка...</div></div>;
    }

    return (
        <BrowserRouter>
            <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/" element={<PrivateRoute><AppShell /></PrivateRoute>}>
                    <Route index element={<HomePage />} />
                    <Route path="system" element={<RoleRoute roles={['admin', 'manager']}><SystemPage /></RoleRoute>} />
                    <Route path="categories" element={<RoleRoute roles={['admin', 'manager']}><CategoriesPage /></RoleRoute>} />
                    <Route path="products" element={<RoleRoute roles={['admin', 'manager']}><ProductsPage /></RoleRoute>} />
                    <Route path="suppliers" element={<RoleRoute roles={['admin', 'manager']}><SuppliersPage /></RoleRoute>} />
                    <Route path="customers" element={<RoleRoute roles={['admin', 'manager', 'driver']}><CustomersPage /></RoleRoute>} />
                    <Route path="counterparties" element={<RoleRoute roles={['admin', 'manager']}><CounterpartiesPage /></RoleRoute>} />
                    <Route path="users" element={<RoleRoute roles={['admin']}><UsersPage /></RoleRoute>} />
                    <Route path="stock" element={<MainStockPage />} />
                    <Route path="my-stock" element={<DriverStockPage />} />
                    <Route path="purchase-orders" element={<RoleRoute roles={['admin', 'manager']}><PurchaseOrdersPage /></RoleRoute>} />
                    <Route path="receipts" element={<RoleRoute roles={['admin', 'manager']}><ReceiptsPage /></RoleRoute>} />
                    <Route path="transfers" element={<RoleRoute roles={['admin', 'manager']}><TransfersPage /></RoleRoute>} />
                    <Route path="sales" element={<POSPage />} />
                    <Route path="returns" element={<ReturnToMainPage />} />
                    <Route path="pos" element={<RoleRoute roles={['admin', 'manager']}><POSPage /></RoleRoute>} />
                    <Route path="reports" element={<RoleRoute roles={['admin', 'driver', 'shop']}><ReportsPage /></RoleRoute>} />
                    <Route path="expenses" element={<RoleRoute roles={['driver']}><ExpensesPage /></RoleRoute>} />
                    <Route path="cashbox" element={<RoleRoute roles={['admin']}><CashboxPage /></RoleRoute>} />
                    <Route path="driver-shipment" element={<RoleRoute roles={['driver']}><DriverShipmentPage /></RoleRoute>} />
                    <Route path="shop-order" element={<RoleRoute roles={['shop']}><ShopOrderPage /></RoleRoute>} />
                    <Route path="shop-orders" element={<RoleRoute roles={['admin', 'manager']}><AdminShopOrdersPage /></RoleRoute>} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
}

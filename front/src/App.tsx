import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { OrderManagement } from './pages/OrderManagement';
import { OrderStateTracker } from './pages/OrderStateTracker';
import { Products } from './pages/Products';
import { Categories } from './pages/Categories';
import { Brands } from './pages/Brands';
import { Promotions } from './pages/Promotions';
import { Vendors } from './pages/Vendors';
import { PurchaseOrders } from './pages/PurchaseOrders';
import { StockAdjustments } from './pages/StockAdjustments';
import { Locations } from './pages/Locations';
import { Customers } from './pages/Customers';
import { CustomerDetail } from './pages/CustomerDetail';
import { Payments } from './pages/Payments';
import { Settlements } from './pages/Settlements';
import { Refunds } from './pages/Refunds';

import { LocationsWiseReport } from './pages/reports/LocationsWiseReport';
import { StockReport } from './pages/reports/StockReport';
import { CollectionsByPaymode } from './pages/reports/CollectionsByPaymode';
import { SalesByProduct } from './pages/reports/SalesByProduct';
import { DisputePaymentReport } from './pages/reports/DisputePaymentReport';
import { GeneralSettings } from './pages/GeneralSettings';
import { CompanySettings } from './pages/CompanySettings';
import { DeliveryCharges } from './pages/DeliveryCharges';
import { UserManagement } from './pages/UserManagement';
import { Permissions } from './pages/Permissions';
import { AuditLogs } from './pages/AuditLogs';
import { PickupSlots } from './pages/PickupSlots';
import { MyProfile } from './pages/MyProfile';
import { AccountSettings } from './pages/AccountSettings';
import { ChangePassword } from './pages/ChangePassword';
import { ToastProvider } from './context/ToastContext';
import { Toaster } from './components/Toaster';

function ProtectedRoute({ children, permission }: { children: React.ReactNode; permission?: string }) {
  const { isAuthenticated, hasPermission, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#1A2035]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#4F6AF0]"></div>
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (permission && !hasPermission(permission)) return <Navigate to="/" replace />;

  return <>{children}</>;
}

function AppRoutes() {
  const { isAuthenticated } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/" element={<ProtectedRoute permission="dashboard_view"><Dashboard /></ProtectedRoute>} />
      <Route path="/orders" element={<ProtectedRoute permission="orders_view"><OrderManagement /></ProtectedRoute>} />
      <Route path="/orders/tracker" element={<ProtectedRoute permission="orders_view"><OrderStateTracker /></ProtectedRoute>} />
      <Route path="/inventory/products" element={<ProtectedRoute permission="products_view"><Products /></ProtectedRoute>} />
      <Route path="/inventory/categories" element={<ProtectedRoute permission="categories_view"><Categories /></ProtectedRoute>} />
      <Route path="/inventory/brands" element={<ProtectedRoute permission="brands_view"><Brands /></ProtectedRoute>} />
      <Route path="/inventory/promotions" element={<ProtectedRoute permission="promotions_view"><Promotions /></ProtectedRoute>} />
      <Route path="/inventory/vendors" element={<ProtectedRoute permission="vendors_view"><Vendors /></ProtectedRoute>} />
      <Route path="/inventory/purchase-orders" element={<ProtectedRoute permission="purchase_orders_view"><PurchaseOrders /></ProtectedRoute>} />
      <Route path="/inventory/stock-adjustment" element={<ProtectedRoute permission="products_view"><StockAdjustments /></ProtectedRoute>} />
      <Route path="/locations" element={<ProtectedRoute permission="locations_view"><Locations /></ProtectedRoute>} />
      <Route path="/customers" element={<ProtectedRoute permission="customers_view"><Customers /></ProtectedRoute>} />
      <Route path="/customers/:id" element={<ProtectedRoute permission="customers_view"><CustomerDetail /></ProtectedRoute>} />
      <Route path="/payments" element={<ProtectedRoute permission="payments_view"><Payments /></ProtectedRoute>} />
      <Route path="/payments/settlement" element={<ProtectedRoute permission="settlements_view"><Settlements /></ProtectedRoute>} />
      <Route path="/refunds" element={<ProtectedRoute permission="refunds_view"><Refunds /></ProtectedRoute>} />
      <Route path="/reports/locations" element={<ProtectedRoute permission="dashboard_view"><LocationsWiseReport /></ProtectedRoute>} />
      <Route path="/reports/stock" element={<ProtectedRoute permission="products_view"><StockReport /></ProtectedRoute>} />
      <Route path="/reports/collections" element={<ProtectedRoute permission="payments_view"><CollectionsByPaymode /></ProtectedRoute>} />
      <Route path="/reports/sales" element={<ProtectedRoute permission="orders_view"><SalesByProduct /></ProtectedRoute>} />
      <Route path="/reports/disputes" element={<ProtectedRoute permission="payments_view"><DisputePaymentReport /></ProtectedRoute>} />
      <Route path="/settings/general" element={<ProtectedRoute permission="settings_view"><GeneralSettings /></ProtectedRoute>} />
      <Route path="/settings/company" element={<ProtectedRoute permission="settings_view"><CompanySettings /></ProtectedRoute>} />
      <Route path="/settings/delivery-charges" element={<ProtectedRoute permission="settings_view"><DeliveryCharges /></ProtectedRoute>} />
      <Route path="/settings/pickup-slots" element={<ProtectedRoute permission="settings_view"><PickupSlots /></ProtectedRoute>} />
      <Route path="/settings/users" element={<ProtectedRoute permission="users_view"><UserManagement /></ProtectedRoute>} />
      <Route path="/settings/permissions" element={<ProtectedRoute permission="permissions_view"><Permissions /></ProtectedRoute>} />
      <Route path="/settings/audit" element={<ProtectedRoute permission="audit_logs_view"><AuditLogs /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><MyProfile /></ProtectedRoute>} />
      <Route path="/account-settings" element={<ProtectedRoute><AccountSettings /></ProtectedRoute>} />
      <Route path="/change-password" element={<ProtectedRoute><ChangePassword /></ProtectedRoute>} />
    </Routes>
  );
}

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <SettingsProvider>
          <Router>
            <AppRoutes />
          </Router>
        </SettingsProvider>
      </AuthProvider>
      <Toaster />
    </ToastProvider>
  );
}

export default App;

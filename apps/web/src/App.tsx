import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/auth-context';
import { ProtectedRoute } from './components/protected-route';
import { Layout } from './components/layout';
import { EvOwnerLayout } from './components/ev-owner-layout';
import { LoginPage } from './pages/login';
import { StationListPage } from './pages/stations/station-list';
import { StationCreatePage } from './pages/stations/station-create';
import { StationDetailPage } from './pages/stations/station-detail';
import { ZoneManagePage } from './pages/zones/zone-manage';
import { MapViewPage } from './pages/discovery/map-view';
import { MyBookingsPage } from './pages/bookings/my-bookings';
import { ActiveSessionsPage } from './pages/sessions/active-sessions';
import { PaymentHistoryPage } from './pages/payments/payment-history';
import { InvoiceDetailPage } from './pages/payments/invoice-detail';

function getUserRoles(): string[] {
  const token = localStorage.getItem('access_token');
  if (!token) return [];
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    return payload.roles || [];
  } catch {
    return [];
  }
}

function RoleBasedRedirect() {
  const roles = getUserRoles();

  if (roles.includes('STATION_OPERATOR')) {
    return <Navigate to="/stations" replace />;
  }
  if (roles.includes('EV_OWNER')) {
    return <Navigate to="/map" replace />;
  }
  // Default fallback for authenticated users with no recognized role
  return <Navigate to="/map" replace />;
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* Operator routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/stations" element={<StationListPage />} />
              <Route path="/stations/new" element={<StationCreatePage />} />
              <Route path="/stations/:id" element={<StationDetailPage />} />
              <Route path="/zones" element={<ZoneManagePage />} />
            </Route>
          </Route>

          {/* EV Owner routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<EvOwnerLayout />}>
              <Route path="/map" element={<MapViewPage />} />
              <Route path="/bookings" element={<MyBookingsPage />} />
              <Route path="/sessions" element={<ActiveSessionsPage />} />
              <Route path="/payments" element={<PaymentHistoryPage />} />
              <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
            </Route>
          </Route>

          {/* Role-based catch-all redirect */}
          <Route path="*" element={<RoleBasedRedirect />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import AuditLogs from './pages/AuditLogs';
import Bookings from './pages/Bookings';
import Complaints from './pages/Complaints';
import Customers from './pages/Customers';
import Dashboard from './pages/Dashboard';
import Drivers from './pages/Drivers';
import Finance from './pages/Finance';
import LiveMap from './pages/LiveMap';
import Login from './pages/Login';
import Settings from './pages/Settings';
import Trips from './pages/Trips';
import Vehicles from './pages/Vehicles';
import { getAdminToken } from './services/srrApi';

function Protected({ children }: { children: JSX.Element }) {
  return getAdminToken() ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="customers" element={<Customers />} />
          <Route path="drivers" element={<Drivers />} />
          <Route path="vehicles" element={<Vehicles />} />
          <Route path="trips" element={<Trips />} />
          <Route path="bookings" element={<Bookings />} />
          <Route path="live-map" element={<LiveMap />} />
          <Route path="finance" element={<Finance />} />
          <Route path="complaints" element={<Complaints />} />
          <Route path="settings" element={<Settings />} />
          <Route path="audit-logs" element={<AuditLogs />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

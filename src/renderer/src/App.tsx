import { Navigate, Route, Routes } from 'react-router-dom'
import { ToastContainer } from 'react-toastify'

import { AuthProvider, useAuth } from './context/auth-context'
import { hasPermission, type Permission } from './lib/rbac'
import AppLayout from './layouts/app-layout'
import Dashboard from './pages/dashboard'
import WarehousePage from './pages/warehouses'
import AgentList from './pages/agents/agents'
import VIPClients from './pages/clients/vip'
import RegularClients from './pages/clients/regular'
import Inventory from './pages/inventory/Inventory'
import Remittance from './pages/remittance'
import Accounting from './pages/accounting'
import { SettingsPage } from './pages/settings'
import { OrdersList } from './pages/orders'
import VendorSummary from './pages/clients/vendorSummary'
import Login from './pages/login'
import UsersPage from './pages/users'
import ActivityLogsPage from './pages/activity'
import {
  WebInquiriesPage,
  WebShipmentsPage,
  WebSubscribersPage
} from './pages/web-portal'

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth()

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#032C4C] text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-accent" />
          <p className="text-sm text-white/75">Loading MLD Logistics…</p>
        </div>
      </div>
    )
  }

  if (!session.authenticated) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

function RequirePermission({
  permission,
  children
}: {
  permission: Permission
  children: React.ReactNode
}) {
  const { role } = useAuth()
  if (!hasPermission(role, permission)) {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}

const App = () => {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route path="" element={<Dashboard />} />
          <Route path="shipments" element={<WebShipmentsPage />} />
          <Route path="inquiries" element={<WebInquiriesPage />} />
          <Route
            path="subscribers"
            element={
              <RequirePermission permission="subscribers:view">
                <WebSubscribersPage />
              </RequirePermission>
            }
          />
          <Route path="warehouses" element={<WarehousePage />} />
          <Route path="vendor/:id" element={<VendorSummary />} />
          <Route path="agents" element={<AgentList />} />
          <Route path="vip-clients" element={<VIPClients />} />
          <Route path="regular-clients" element={<RegularClients />} />
          <Route path="inventory" element={<Inventory />} />
          <Route
            path="remittance"
            element={
              <RequirePermission permission="finance:view">
                <Remittance />
              </RequirePermission>
            }
          />
          <Route
            path="accounting"
            element={
              <RequirePermission permission="finance:view">
                <Accounting />
              </RequirePermission>
            }
          />
          <Route
            path="users"
            element={
              <RequirePermission permission="users:view">
                <UsersPage />
              </RequirePermission>
            }
          />
          <Route
            path="activity"
            element={
              <RequirePermission permission="activity:view">
                <ActivityLogsPage />
              </RequirePermission>
            }
          />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="orders" element={<OrdersList />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <ToastContainer position="bottom-right" />
    </AuthProvider>
  )
}

export default App

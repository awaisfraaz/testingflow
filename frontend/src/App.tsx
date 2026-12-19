import { BrowserRouter, Routes, Route, Navigate, Outlet, Link } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import { Card, CardContent } from '@/components/ui/card'
import { Toaster } from '@/components/ui/toaster'

/* Layout */
import Shell from '@/layout/Shell'

/* Pages */
import LoginPage from '@/pages/login'
import DashboardPage from '@/pages/dashboard'
import ConversationsPage from '@/pages/conversations'
import ESslipsPage from '@/pages/e-slips'
import OrdersPage from '@/pages/orders'
import ProductsPage from '@/pages/products'
import EmployeesPage from '@/pages/employees'
import TrackPage from '@/pages/track'
import SlipPublicPage from '@/pages/slip-public'
import CheckoutPage from '@/pages/checkout'
import ChatPage from '@/pages/chat'

function StaffRoute() {
  const { user } = useAuth()
  return user ? <Outlet /> : <Navigate to="/login" replace />
}

function AdminRoute() {
  const { user } = useAuth()
  return user?.role === 'Admin' ? <Outlet /> : (
    <Card className="mx-auto mt-8 max-w-md">
      <CardContent className="space-y-3 p-6">
        <h1 className="text-lg font-semibold">Admin access required</h1>
        <p className="text-sm text-muted">This section is available to Admin accounts.</p>
        <Link className="text-sm font-medium text-primary underline" to="/dashboard">Back to dashboard</Link>
      </CardContent>
    </Card>
  )
}

function NotFoundPage() {
  const { user } = useAuth()
  return (
    <main className="min-h-screen bg-bg p-4 sm:p-6">
      <Card className="mx-auto mt-8 max-w-md">
        <CardContent className="space-y-3 p-6">
          <h1 className="text-lg font-semibold">Page not found</h1>
          <p className="text-sm text-muted">Check the link or choose where to go next.</p>
          <div className="flex flex-wrap gap-4 text-sm">
            {user
              ? <Link className="font-medium text-primary underline" to="/dashboard">Staff dashboard</Link>
              : <Link className="font-medium text-primary underline" to="/login">Staff sign-in</Link>}
            <Link className="font-medium text-primary underline" to="/chat">Customer chat</Link>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/s/:token?" element={<SlipPublicPage />} />
      <Route path="/checkout/:token?" element={<CheckoutPage />} />
      <Route path="/track/:token?" element={<TrackPage />} />
      <Route path="/chat" element={<ChatPage />} />
      <Route element={<StaffRoute />}>
        <Route element={<Shell />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="conversations" element={<ConversationsPage />} />
          <Route path="e-slips" element={<ESslipsPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route element={<AdminRoute />}>
            <Route path="products" element={<ProductsPage />} />
            <Route path="employees" element={<EmployeesPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <Toaster />
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

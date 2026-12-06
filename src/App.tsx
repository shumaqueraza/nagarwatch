import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { AdminLayout, CitizenLayout, PublicLayout } from './components/Layout'
import { EmptyState, Loading } from './components/EmptyState'
import { useScrollTopOnNavigate } from './hooks/useLoadState'
import { SignUpPage } from './pages/auth/SignUpPage'
import { SignInPage } from './pages/auth/SignInPage'
import { LandingPage } from './pages/LandingPage'
import { HomePage } from './pages/citizen/HomePage'
import { NewReportPage } from './pages/citizen/NewReportPage'
import { MyReportsPage } from './pages/citizen/MyReportsPage'
import { ReportDetailPage } from './pages/citizen/ReportDetailPage'
import { ProfilePage } from './pages/citizen/ProfilePage'
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage'
import { AdminReportsPage } from './pages/admin/AdminReportsPage'
import { AdminReportDetailPage } from './pages/admin/AdminReportDetailPage'
import { AdminMapPage } from './pages/admin/AdminMapPage'
import { AdminAccountPage } from './pages/admin/AdminAccountPage'
import type { ReactNode } from 'react'

/**
 * Role-aware route protection. UI guards decide where a user lands; the
 * database RPCs and RLS are the actual security boundary for every action.
 */
function RequireAuth({ children }: { children: ReactNode }) {
  const { initializing, isSignedIn, isAdmin } = useAuth()
  const location = useLocation()

  if (initializing) return <Loading label="Loading your session…" />
  if (!isSignedIn) return <Navigate to="/signin" replace state={{ from: location.pathname }} />
  if (isAdmin && !location.pathname.startsWith('/admin')) {
    return <Navigate to="/admin" replace />
  }
  return <>{children}</>
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { initializing, isSignedIn, isAdmin } = useAuth()

  if (initializing) return <Loading label="Loading your session…" />
  if (!isSignedIn) return <Navigate to="/signin" replace />
  if (!isAdmin) return <Navigate to="/" replace />
  return <>{children}</>
}

/** Decides where an already-authenticated user should be rooted. */
function SessionLanding() {
  const { initializing, isSignedIn, isAdmin } = useAuth()
  if (initializing) return <Loading label="Loading…" />
  if (!isSignedIn) return <SignInPage />
  return <Navigate to={isAdmin ? '/admin' : '/home'} replace />
}

function AuthRoutes() {
  useScrollTopOnNavigate()
  return (
    <Routes>
      <Route path="/signin" element={<SessionLanding />} />
      <Route path="/signup" element={<SignUpPage />} />

      <Route
        path="/"
        element={
          <PublicLayout>
            <LandingPage />
          </PublicLayout>
        }
      />
      <Route
        path="/home"
        element={
          <RequireAuth>
            <CitizenLayout>
              <HomePage />
            </CitizenLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/report/new"
        element={
          <RequireAuth>
            <CitizenLayout>
              <NewReportPage />
            </CitizenLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/reports"
        element={
          <RequireAuth>
            <CitizenLayout>
              <MyReportsPage />
            </CitizenLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/reports/:id"
        element={
          <RequireAuth>
            <CitizenLayout>
              <ReportDetailPage />
            </CitizenLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <CitizenLayout>
              <ProfilePage />
            </CitizenLayout>
          </RequireAuth>
        }
      />

      <Route
        path="/admin"
        element={
          <RequireAdmin>
            <AdminLayout>
              <AdminOverviewPage />
            </AdminLayout>
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/reports"
        element={
          <RequireAdmin>
            <AdminLayout>
              <AdminReportsPage />
            </AdminLayout>
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/reports/:id"
        element={
          <RequireAdmin>
            <AdminLayout>
              <AdminReportDetailPage />
            </AdminLayout>
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/map"
        element={
          <RequireAdmin>
            <AdminLayout>
              <AdminMapPage />
            </AdminLayout>
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/account"
        element={
          <RequireAdmin>
            <AdminLayout>
              <AdminAccountPage />
            </AdminLayout>
          </RequireAdmin>
        }
      />

      <Route
        path="*"
        element={
          <CitizenLayout>
            <EmptyState
              title="Page not found"
              body="The page you were looking for does not exist. Use the navigation below to continue."
            />
          </CitizenLayout>
        }
      />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

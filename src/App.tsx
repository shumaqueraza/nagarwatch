import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { AdminLayout, CitizenLayout, PublicLayout } from './components/Layout'
import { EmptyState, Loading } from './components/EmptyState'
import { useScrollTopOnNavigate } from './hooks/useLoadState'
import { SignInPage } from './pages/auth/SignInPage'
import { SignUpPage } from './pages/auth/SignUpPage'
import { LandingPage } from './pages/LandingPage'
import type { ReactNode } from 'react'

// Route-level code splitting. The public path (landing + auth) stays eager
// for the fastest first paint; everything behind authentication loads on
// demand, so a visitor never downloads admin or report-form code.
const HomePage = lazy(() => import('./pages/citizen/HomePage').then((m) => ({ default: m.HomePage })))
const NewReportPage = lazy(() => import('./pages/citizen/NewReportPage').then((m) => ({ default: m.NewReportPage })))
const MyReportsPage = lazy(() => import('./pages/citizen/MyReportsPage').then((m) => ({ default: m.MyReportsPage })))
const ReportDetailPage = lazy(() => import('./pages/citizen/ReportDetailPage').then((m) => ({ default: m.ReportDetailPage })))
const ProfilePage = lazy(() => import('./pages/citizen/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const AdminOverviewPage = lazy(() => import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage })))
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })))
const AdminReportDetailPage = lazy(() => import('./pages/admin/AdminReportDetailPage').then((m) => ({ default: m.AdminReportDetailPage })))
const AdminMapPage = lazy(() => import('./pages/admin/AdminMapPage').then((m) => ({ default: m.AdminMapPage })))
const AdminAccountPage = lazy(() => import('./pages/admin/AdminAccountPage').then((m) => ({ default: m.AdminAccountPage })))

function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Loading label="Loading…" />}>{children}</Suspense>
}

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
  if (!isAdmin) return <Navigate to="/home" replace />
  return <>{children}</>
}

/** Decides where an already-authenticated user should be rooted. */
function SessionLanding() {
  const { initializing, isSignedIn, isAdmin } = useAuth()
  if (initializing) return <Loading label="Loading…" />
  if (!isSignedIn) return <SignInPage />
  return <Navigate to={isAdmin ? '/admin' : '/home'} replace />
}

function SignedOutOnly({ children }: { children: ReactNode }) {
  const { initializing, isSignedIn } = useAuth()
  if (initializing) return <Loading label="Loading…" />
  if (isSignedIn) return <Navigate to="/home" replace />
  return <Page>{children}</Page>
}

function AuthRoutes() {
  useScrollTopOnNavigate()
  return (
    <Routes>
      <Route path="/signin" element={<SessionLanding />} />
      <Route
        path="/signup"
        element={
          <SignedOutOnly>
            <SignUpPage />
          </SignedOutOnly>
        }
      />

      <Route
        path="/"
        element={
          <PublicLayout>
            <Page>
              <LandingPage />
            </Page>
          </PublicLayout>
        }
      />
      <Route
        path="/home"
        element={
          <RequireAuth>
            <CitizenLayout>
              <Page>
                <HomePage />
              </Page>
            </CitizenLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/report/new"
        element={
          <RequireAuth>
            <CitizenLayout>
              <Page>
                <NewReportPage />
              </Page>
            </CitizenLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/reports"
        element={
          <RequireAuth>
            <CitizenLayout>
              <Page>
                <MyReportsPage />
              </Page>
            </CitizenLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/reports/:id"
        element={
          <RequireAuth>
            <CitizenLayout>
              <Page>
                <ReportDetailPage />
              </Page>
            </CitizenLayout>
          </RequireAuth>
        }
      />
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <CitizenLayout>
              <Page>
                <ProfilePage />
              </Page>
            </CitizenLayout>
          </RequireAuth>
        }
      />

      <Route
        path="/admin"
        element={
          <RequireAdmin>
            <AdminLayout>
              <Page>
                <AdminOverviewPage />
              </Page>
            </AdminLayout>
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/reports"
        element={
          <RequireAdmin>
            <AdminLayout>
              <Page>
                <AdminReportsPage />
              </Page>
            </AdminLayout>
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/reports/:id"
        element={
          <RequireAdmin>
            <AdminLayout>
              <Page>
                <AdminReportDetailPage />
              </Page>
            </AdminLayout>
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/map"
        element={
          <RequireAdmin>
            <AdminLayout>
              <Page>
                <AdminMapPage />
              </Page>
            </AdminLayout>
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/account"
        element={
          <RequireAdmin>
            <AdminLayout>
              <Page>
                <AdminAccountPage />
              </Page>
            </AdminLayout>
          </RequireAdmin>
        }
      />

      <Route
        path="*"
        element={
          <CitizenLayout>
            <Page>
              <EmptyState
                title="Page not found"
                body="The page you were looking for does not exist. Use the navigation below to continue."
              />
            </Page>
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

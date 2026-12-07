import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { DataProvider } from './lib/data';
import { isConfigured } from './lib/env';
import { ROLE_HOME } from './lib/status';
import type { Role } from './lib/types';
import { MapsProvider } from './maps/GoogleMap';
import { Layout } from './components/Layout';
import { Loading, ToastProvider } from './components/ui';
import { SetupScreen } from './pages/Setup';
import { Home } from './pages/Home';
import { Login } from './pages/Login';
import { ProfilePage } from './pages/Profile';
import { Citizen } from './pages/Citizen';
import { CenterPage } from './pages/Center';
import { CrewPage } from './pages/Crew';
const AdminPage = lazy(() => import('./pages/Admin').then((m) => ({ default: m.AdminPage })));

function Guard({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { session, profile, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading />;
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname + loc.search }} replace />;
  if (!profile) return <Loading text="جارٍ تحميل الحساب…" />;
  if (!profile.full_name) return <ProfilePage first />;
  if (roles && profile.role !== 'admin' && !roles.includes(profile.role)) return <Navigate to={ROLE_HOME[profile.role]} replace />;
  return <>{children}</>;
}

export default function App() {
  if (!isConfigured) return <SetupScreen />;
  return (
    <AuthProvider>
      <ToastProvider>
        <MapsProvider>
          <DataProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<Home />} />
                  <Route path="login" element={<Login />} />
                  <Route path="profile" element={<Guard><ProfilePage /></Guard>} />
                  <Route path="citizen" element={<Guard roles={['citizen']}><Citizen /></Guard>} />
                  <Route path="center" element={<Guard roles={['center_staff']}><CenterPage /></Guard>} />
                  <Route path="crew" element={<Guard roles={['crew']}><CrewPage /></Guard>} />
                  <Route path="admin" element={<Guard roles={['admin']}><Suspense fallback={<Loading />}><AdminPage /></Suspense></Guard>} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </DataProvider>
        </MapsProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

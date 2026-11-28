import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { MainLayout } from './layouts/MainLayout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { BrandsPage } from './pages/BrandsPage';
import { ProcessesPage } from './pages/ProcessesPage';
import { PodsPage } from './pages/PodsPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { ROLES } from './utils/constants';

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<MainLayout />}>
                <Route path="/" element={<DashboardPage />} />

                <Route
                  element={
                    <ProtectedRoute allowedRoles={[ROLES.ADMIN, ROLES.POD_LEAD]} />
                  }
                >
                  <Route path="/employees" element={<EmployeesPage />} />
                  <Route path="/brands" element={<BrandsPage />} />
                  <Route path="/pods" element={<PodsPage />} />
                  <Route
                    path="/assignments"
                    element={
                      <ModulePlaceholderPage title="Assignments" phase="Phase 6" />
                    }
                  />
                  <Route
                    path="/conflicts"
                    element={
                      <ModulePlaceholderPage
                        title="Conflicts & Alerts"
                        phase="Phase 9"
                      />
                    }
                  />
                  <Route
                    path="/reports"
                    element={
                      <ModulePlaceholderPage title="Reports" phase="Phase 12" />
                    }
                  />
                </Route>

                <Route
                  element={<ProtectedRoute allowedRoles={[ROLES.ADMIN]} />}
                >
                  <Route path="/processes" element={<ProcessesPage />} />
                  <Route
                    path="/working-rules"
                    element={
                      <ModulePlaceholderPage title="Working Rules" phase="Phase 7" />
                    }
                  />
                  <Route
                    path="/generate-roster"
                    element={
                      <ModulePlaceholderPage
                        title="Generate Roster"
                        phase="Phase 8"
                      />
                    }
                  />
                </Route>

                <Route
                  path="/leaves-holidays"
                  element={
                    <ModulePlaceholderPage
                      title="Leaves & Holidays"
                      phase="Phase 7"
                    />
                  }
                />
                <Route
                  path="/roster-calendar"
                  element={
                    <ModulePlaceholderPage
                      title="Roster Calendar"
                      phase="Phase 10"
                    />
                  }
                />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;

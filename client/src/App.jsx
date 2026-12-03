import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider } from './context/AuthContext';
import { ConnectionProvider } from './context/ConnectionContext';
import { ContactsPage } from './pages/ContactsPage';
import { DashboardPage } from './pages/DashboardPage';
import { KhataPage } from './pages/KhataPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PendingActionsPage } from './pages/PendingActionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { VoiceLogsPage } from './pages/VoiceLogsPage';

export const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <ConnectionProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="contacts" element={<ContactsPage />} />
              <Route path="contacts/:id" element={<KhataPage />} />
              <Route path="voice-logs" element={<VoiceLogsPage />} />
              <Route path="pending-actions" element={<PendingActionsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </ConnectionProvider>
    </AuthProvider>
  </BrowserRouter>
);

export default App;

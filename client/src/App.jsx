import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppShell } from './components/layout/AppShell';
<<<<<<< HEAD
import { RequireAuth } from './components/layout/RequireAuth';
import { ToastProvider } from './components/ui/ToastProvider';
=======
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
import { AuthProvider } from './context/AuthContext';
import { ConnectionProvider } from './context/ConnectionContext';
import { ContactLedgerPage } from './pages/ContactLedgerPage';
import { ContactsPage } from './pages/ContactsPage';
import { DashboardPage } from './pages/DashboardPage';
<<<<<<< HEAD
import { LedgerPage } from './pages/LedgerPage';
=======
import { KhataPage } from './pages/KhataPage';
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PendingActionsPage } from './pages/PendingActionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignupPage } from './pages/SignupPage';
import { VoiceLogsPage } from './pages/VoiceLogsPage';
import { WhatsAppPage } from './pages/WhatsAppPage';

export const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <ConnectionProvider>
<<<<<<< HEAD
        <ToastProvider>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />

            {/* Everything below needs a confirmed session. */}
            <Route element={<RequireAuth />}>
              <Route element={<AppShell />}>
                <Route index element={<DashboardPage />} />
                <Route path="contacts" element={<ContactsPage />} />
                <Route path="contacts/:id" element={<ContactLedgerPage />} />
                <Route path="ledger" element={<LedgerPage />} />
                <Route path="voice-logs" element={<VoiceLogsPage />} />
                <Route path="pending-actions" element={<PendingActionsPage />} />
                <Route path="whatsapp" element={<WhatsAppPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>
          </Routes>
        </ToastProvider>
=======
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
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
      </ConnectionProvider>
    </AuthProvider>
  </BrowserRouter>
);

export default App;

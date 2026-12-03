import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { RequireAuth } from './components/layout/RequireAuth';
import { ToastProvider } from './components/ui/ToastProvider';
import { AuthProvider } from './context/AuthContext';
import { ConnectionProvider } from './context/ConnectionContext';
import { ContactLedgerPage } from './pages/ContactLedgerPage';
import { ContactsPage } from './pages/ContactsPage';
import { DashboardPage } from './pages/DashboardPage';
import { LedgerPage } from './pages/LedgerPage';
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
      </ConnectionProvider>
    </AuthProvider>
  </BrowserRouter>
);

export default App;

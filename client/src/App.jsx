import { Agentation } from 'agentation';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { RequireAuth, SessionSplash } from './components/layout/RequireAuth';
import { ToastProvider } from './components/ui/ToastProvider';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConnectionProvider } from './context/ConnectionContext';
import { ThemeProvider } from './context/ThemeProvider';
import { ContactLedgerPage } from './pages/ContactLedgerPage';
import { ContactsPage } from './pages/ContactsPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { LedgerPage } from './pages/LedgerPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PendingActionsPage } from './pages/PendingActionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignupPage } from './pages/SignupPage';
import { VoiceLogsPage } from './pages/VoiceLogsPage';
import { WhatsAppPage } from './pages/WhatsAppPage';

const HomeRoute = () => {
  const { status } = useAuth();
  if (status === 'loading') return <SessionSplash />;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <LandingPage />;
};

export const App = () => (
  <BrowserRouter>
    <ThemeProvider>
      <AuthProvider>
        <ConnectionProvider>
          <ToastProvider>
            <Routes>
              <Route path="/" element={<HomeRoute />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route element={<RequireAuth />}>
                <Route element={<AppShell />}>
                  <Route path="dashboard" element={<DashboardPage />} />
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
            {import.meta.env.DEV ? <Agentation appName="Munim AI" /> : null}
          </ToastProvider>
        </ConnectionProvider>
      </AuthProvider>
    </ThemeProvider>
  </BrowserRouter>
);

export default App;

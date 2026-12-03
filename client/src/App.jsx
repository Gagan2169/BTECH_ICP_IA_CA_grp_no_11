import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ConnectionProvider } from './context/ConnectionContext';
import { ContactsPage } from './pages/ContactsPage';
import { DashboardPage } from './pages/DashboardPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PendingActionsPage } from './pages/PendingActionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { VoiceLogsPage } from './pages/VoiceLogsPage';

export const App = () => (
  <BrowserRouter>
    <ConnectionProvider>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="contacts" element={<ContactsPage />} />
          <Route path="voice-logs" element={<VoiceLogsPage />} />
          <Route path="pending-actions" element={<PendingActionsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </ConnectionProvider>
  </BrowserRouter>
);

export default App;

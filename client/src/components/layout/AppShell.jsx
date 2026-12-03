import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';

export const AppShell = () => (
  <div className="min-h-screen bg-paper text-ink">
    <a
      href="#main"
      className="sr-only-focusable fixed left-4 top-4 z-50 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-paper"
    >
      Skip to content
    </a>

    <Navbar />
    <main id="main" className="mx-auto w-full max-w-[1400px] px-4 pb-10 pt-5 sm:px-6 lg:px-8 lg:pt-8">
      <Outlet />
    </main>
  </div>
);

export default AppShell;

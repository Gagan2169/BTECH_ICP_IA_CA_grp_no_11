import { Outlet } from 'react-router-dom';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

export const AppShell = () => (
  <div className="min-h-screen bg-paper text-ink">
    <a
      href="#main"
      className="sr-only-focusable fixed left-4 top-4 z-50 rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-paper"
    >
      Skip to content
    </a>

    <Sidebar />

    <div className="lg:pl-[224px]">
      <main
        id="main"
        className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12 lg:pt-7"
      >
        <Outlet />
      </main>
    </div>

    <MobileNav />
  </div>
);

export default AppShell;

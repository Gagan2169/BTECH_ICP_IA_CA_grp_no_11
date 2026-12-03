import { Link, NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { NAV_ITEMS } from '../../constants/navigation';
import { useAuth } from '../../context/AuthContext';
import { useConnection } from '../../context/ConnectionContext';
import { CONNECTION_LABELS, connectionDotColor } from '../../lib/connection';
import { ThemeToggle } from '../ui/ThemeToggle';
import { BrandMark } from '../brand/BrandMark';

export const Navbar = () => {
  const { owner, signOut } = useAuth();
  const { status } = useConnection();

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur-md">
      <div className="mx-auto max-w-[1480px] px-4 sm:px-6 lg:px-8">
        <div className="flex h-[68px] items-center gap-5">
          <Link to="/dashboard" className="flex shrink-0 items-center gap-2.5" aria-label="Munim AI ledger">
            <BrandMark className="size-10 rounded-[12px]" />
            <span className="leading-tight">
              <span className="block font-display text-[15px] tracking-[-0.01em] text-ink">Munim AI</span>
              <span className="hidden text-[10.5px] text-ink/45 sm:block">Customer ledger</span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 xl:flex">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] transition-colors ${
                    isActive
                      ? 'bg-brand font-semibold text-white'
                      : 'font-medium text-ink/60 hover:bg-ink/[0.06] hover:text-ink'
                  }`
                }
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <span
              className="hidden items-center gap-1.5 text-[11px] text-ink/50 2xl:inline-flex"
              title={CONNECTION_LABELS[status]}
            >
              <span className={`size-1.5 rounded-full ${connectionDotColor(status)}`} aria-hidden="true" />
              {CONNECTION_LABELS[status]}
            </span>
            <ThemeToggle />
            <span className="hidden max-w-[124px] truncate text-[12px] font-medium text-ink/65 sm:block">
              {owner?.name ?? 'Signed in'}
            </span>
            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              title="Sign out"
              className="grid size-9 place-items-center rounded-full border border-rule text-ink/60 transition-colors hover:bg-paper-soft hover:text-ink"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <nav aria-label="Primary" className="flex gap-1 overflow-x-auto pb-2 xl:hidden">
          {NAV_ITEMS.map(({ to, label, shortLabel, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11.5px] transition-colors ${
                  isActive
                    ? 'bg-brand font-semibold text-white'
                    : 'font-medium text-ink/60 hover:bg-ink/[0.06] hover:text-ink'
                }`
              }
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
};

export default Navbar;

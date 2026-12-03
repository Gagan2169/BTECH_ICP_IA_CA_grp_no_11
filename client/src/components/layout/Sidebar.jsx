<<<<<<< HEAD
import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { API_BASE_URL } from '../../lib/api';
import { CONNECTION_LABELS, connectionDotColor } from '../../lib/connection';
import { useConnection } from '../../context/ConnectionContext';
import { useAuth } from '../../context/AuthContext';
import { NAV_ITEMS } from '../../constants/navigation';

const initialsFor = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'M';

export const Sidebar = () => {
  const { status } = useConnection();
  const { owner, signOut } = useAuth();
=======
import { LogOut } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from '../../constants/navigation';
import { useAuth } from '../../context/AuthContext';
import { useConnection } from '../../context/ConnectionContext';
import { API_BASE_URL } from '../../lib/api';
import {
  CONNECTION_LABELS,
  connectionDotColor,
} from '../../lib/connection';

export const Sidebar = () => {
  const { status } = useConnection();
  const { owner, logout } = useAuth();
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[224px] flex-col bg-paper-soft px-4 py-5 lg:flex">
      <div className="flex items-center gap-2.5 px-2 pb-7">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-ink font-display text-[15px] text-paper">
          M
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block font-display text-[15px] tracking-[-0.01em] text-ink">Munim AI</span>
          <span className="block truncate text-[11.5px] text-ink/50">WhatsApp voice khata</span>
        </span>
      </div>

      <nav aria-label="Primary">
        <ul className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex h-11 items-center gap-3 rounded-full px-4 text-[13.5px] transition-colors duration-150 ${
                    isActive
                      ? 'bg-scarlet font-semibold text-white'
                      : 'font-medium text-ink/65 hover:bg-ink/[0.06] hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className="size-[18px] shrink-0"
                      strokeWidth={isActive ? 2.2 : 1.7}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

<<<<<<< HEAD
      <div className="mt-auto flex flex-col gap-2">
        <div className="rounded-container border border-rule bg-paper px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-[10.5px] font-semibold text-paper"
              aria-hidden="true"
            >
              {initialsFor(owner?.name)}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[12px] font-semibold text-ink">
                {owner?.name ?? 'Signed in'}
              </span>
              <span className="block truncate text-[10.5px] text-ink/45">{owner?.email ?? ''}</span>
            </span>
            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              title="Sign out"
              className="grid size-7 shrink-0 place-items-center rounded-full text-ink/45 transition-colors hover:bg-paper-soft hover:text-ink"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="rounded-container border border-rule bg-paper px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span
              className={`size-2 shrink-0 rounded-full ${connectionDotColor(status)}`}
              aria-hidden="true"
            />
=======
      <div className="mt-auto space-y-2.5">
        {owner ? (
          <div className="flex items-center justify-between gap-2 rounded-container border border-rule bg-paper px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold text-ink">{owner.name}</p>
              <p className="truncate text-[10.5px] text-ink/45">{owner.email}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign out"
              aria-label="Sign out"
              className="grid size-7 shrink-0 place-items-center rounded-full text-ink/50 hover:bg-ink/[0.06] hover:text-ink"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div className="rounded-container border border-rule bg-paper px-3 py-2.5">
          <div className="flex items-center gap-2">
            <span className={`size-2 shrink-0 rounded-full ${connectionDotColor(status)}`} aria-hidden="true" />
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
            <span className="text-[12px] font-semibold text-ink">{CONNECTION_LABELS[status]}</span>
          </div>
          <p className="mt-1 truncate font-mono text-[10.5px] text-ink/40">{API_BASE_URL}</p>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;

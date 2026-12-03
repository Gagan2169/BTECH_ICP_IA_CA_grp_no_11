import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from '../../constants/navigation';

export const MobileNav = () => (
  <nav
    aria-label="Primary"
    className="fixed bottom-3 left-3 right-3 z-40 rounded-full border border-rule bg-paper/95 p-1.5 shadow-sheet backdrop-blur-md lg:hidden"
    style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
  >
    <ul className="flex items-stretch">
      {NAV_ITEMS.map(({ to, shortLabel, icon: Icon, end }) => (
        <li key={to} className="flex-1">
          <NavLink
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 rounded-full py-1.5 text-[10px] transition-colors duration-150 ${
                isActive ? 'bg-scarlet font-semibold text-white' : 'font-medium text-ink/50'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="size-[18px]" strokeWidth={isActive ? 2.2 : 1.7} aria-hidden="true" />
                <span>{shortLabel}</span>
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  </nav>
);

export default MobileNav;

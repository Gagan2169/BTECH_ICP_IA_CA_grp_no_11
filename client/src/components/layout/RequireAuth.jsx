import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const SessionSplash = () => (
  <div className="grid min-h-screen place-items-center bg-paper px-6">
    <div className="flex items-center gap-3">
      <span className="grid size-9 place-items-center rounded-[10px] bg-ink font-display text-[15px] text-paper">
        M
      </span>
      <span className="text-[13px] text-ink/45">Checking your session…</span>
    </div>
  </div>
);

/**
 * Blocks the app until the stored token is confirmed by GET /auth/me.
 * The route the owner asked for is remembered so sign-in can return there.
 */
export const RequireAuth = () => {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <SessionSplash />;

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
};

export default RequireAuth;

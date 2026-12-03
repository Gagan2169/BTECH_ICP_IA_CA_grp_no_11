import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const ProtectedRoute = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-paper px-4 text-ink">
        <div className="text-center">
          <div className="mx-auto grid size-10 place-items-center rounded-[10px] bg-ink font-display text-[16px] text-paper">
            M
          </div>
          <p className="mt-3 text-[13px] text-ink/55">Checking session…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
};

export default ProtectedRoute;

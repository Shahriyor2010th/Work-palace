import { useEffect, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { currentAccount, dashboardOf, type Account } from '../data/account';

/**
 * Shows a dashboard only to a logged-in account of the right kind. Everyone
 * else goes to the login page, or to their own dashboard.
 */
export default function RequireLogin({ role, children }: { role: Account['role']; children: ReactNode }) {
  const [, recheck] = useState(0);

  // Logging out in one tab also closes the dashboard in the others.
  useEffect(() => {
    const refresh = () => recheck((count) => count + 1);
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  const account = currentAccount();
  if (!account) return <Navigate to="/login" replace />;
  if (account.role !== role) return <Navigate to={dashboardOf(account.role)} replace />;
  return children;
}

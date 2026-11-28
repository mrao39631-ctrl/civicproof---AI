import { Navigate } from "react-router-dom";

import { useAdminAuth } from "../hooks/AdminAuthContext";

/** Every admin route except /login needs a session for the allowlisted email. */
export function RequireAdmin({ children }) {
  const { session, status, authorised } = useAdminAuth();

  if (status === "loading" || (session && authorised === null)) {
    return (
      <div className="admin-boot" aria-busy="true" aria-label="Checking your session">
        <div className="skeleton skeleton--block" />
        <div className="skeleton skeleton--line" />
      </div>
    );
  }

  if (!session || authorised !== true) return <Navigate to="/login" replace />;
  return children;
}

import { Navigate } from "react-router-dom";

import { useAuth } from "../hooks/AuthContext";

/** Nothing in the app is reachable before login (PRD §6.1, §10.2). */
export function RequireAuth({ children }) {
  const { session, status } = useAuth();

  if (status === "loading") {
    return (
      <div className="shell shell--centre">
        <div className="skeleton skeleton--block" />
        <div className="skeleton skeleton--line" />
      </div>
    );
  }

  if (!session) return <Navigate to="/login" replace />;
  return children;
}

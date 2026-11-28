import { Bell, Droplets, LayoutDashboard, LogOut, Route, Trash2, Zap } from "lucide-react";
import { NavLink } from "react-router-dom";

import { useAdminAuth } from "../hooks/AdminAuthContext";
import { Brand } from "./Brand";

const iconProps = { size: 18, "aria-hidden": true };

const NAV = [
  { to: "/", label: "Overview", icon: <LayoutDashboard {...iconProps} />, end: true },
  { to: "/department/sanitation", label: "Sanitation", icon: <Trash2 {...iconProps} /> },
  { to: "/department/electrical", label: "Electrical", icon: <Zap {...iconProps} /> },
  { to: "/department/roads", label: "Roads", icon: <Route {...iconProps} /> },
  { to: "/department/water", label: "Water", icon: <Droplets {...iconProps} /> },
  { to: "/alerts", label: "Alerts", icon: <Bell {...iconProps} /> },
];

export function Shell({ children }) {
  const { adminEmail, signOut } = useAdminAuth();

  return (
    <div className="admin-shell">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <Brand tone="dark" />
          <span className="sidebar__caption">Municipal dashboard</span>
        </div>

        <nav className="sidebar__nav" aria-label="Sections">
          {NAV.map(({ to, label, icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-item${isActive ? " nav-item--active" : ""}`}
            >
              {icon}
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__footer">
          <span className="sidebar__email" title={adminEmail || ""}>
            {adminEmail || "—"}
          </span>
          <button type="button" className="sidebar__signout" onClick={signOut}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-content">{children}</div>
      </main>
    </div>
  );
}

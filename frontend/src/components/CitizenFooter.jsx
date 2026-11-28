import { ClipboardList, Gift, Home, ShieldCheck } from "lucide-react";
import { NavLink } from "react-router-dom";

const ITEMS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/history", label: "Track", icon: ClipboardList },
  { to: "/verify", label: "Verify", icon: ShieldCheck },
  { to: "/rewards", label: "Rewards", icon: Gift },
];

export function CitizenFooter() {
  return (
    <footer className="citizen-footer" aria-label="Primary navigation">
      <nav className="citizen-footer__nav">
        {ITEMS.map(({ to, label, icon, end }) => {
          const Icon = icon;
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `citizen-footer__item${isActive ? " citizen-footer__item--active" : ""}`
              }
            >
              <Icon size={20} strokeWidth={2} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          );
        })}
      </nav>
    </footer>
  );
}

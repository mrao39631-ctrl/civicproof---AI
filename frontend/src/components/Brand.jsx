import { Landmark } from "lucide-react";

export function Brand({ name = "Civic Complaints" }) {
  return (
    <span className="brand">
      <span className="brand__mark" aria-hidden="true">
        <Landmark size={20} strokeWidth={2} />
      </span>
      <span className="brand__name">{name}</span>
    </span>
  );
}

import { Hash } from "lucide-react";

const STATUS_CLASS = {
  analysing: "chip--analysing",
  pending: "chip--pending",
  overdue: "chip--overdue",
  completed: "chip--completed",
};

const STATUS_TEXT = {
  analysing: "Analysing",
  pending: "Pending",
  overdue: "Overdue",
  completed: "Completed",
};

export function StatusChip({ status }) {
  const key = STATUS_CLASS[status] ? status : "pending";
  return <span className={`chip ${STATUS_CLASS[key]}`}>{STATUS_TEXT[key]}</span>;
}

export function PriorityChip({ priority }) {
  if (!priority) return null;
  const high = priority === "high";
  return <span className={`chip ${high ? "chip--high" : "chip--medium"}`}>{high ? "HIGH" : "MEDIUM"}</span>;
}

export function TokenChip({ token }) {
  return (
    <span className="token-chip" title="Your complaint token">
      <Hash size={14} aria-hidden="true" />
      {token || "—"}
    </span>
  );
}

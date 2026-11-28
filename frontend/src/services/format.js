const dateTime = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const timeOnly = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
});

const dayOnly = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function parse(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value) {
  const date = parse(value);
  return date ? dateTime.format(date) : "—";
}

export function formatDate(value) {
  const date = parse(value);
  return date ? dayOnly.format(date) : "—";
}

export function formatClock(value) {
  const date = parse(value);
  return date ? timeOnly.format(date) : "—";
}

export function formatGeo(latitude, longitude) {
  if (typeof latitude !== "number" || typeof longitude !== "number") return "Location unavailable";
  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
}

export function categoryLabel(category) {
  if (!category) return "—";
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function daysPendingLabel(days, status) {
  if (status === "completed") return "Completed";
  if (typeof days !== "number") return "—";
  if (days <= 0) return "Pending today";
  return `Pending ${days} day${days === 1 ? "" : "s"}`;
}

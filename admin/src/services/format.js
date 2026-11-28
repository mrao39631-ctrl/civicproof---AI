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

function parse(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value) {
  const date = parse(value);
  return date ? dateTime.format(date) : "—";
}

export function formatClock(value) {
  const date = parse(value);
  return date ? timeOnly.format(date) : "—";
}

export function categoryLabel(category) {
  if (!category) return "—";
  return category.charAt(0).toUpperCase() + category.slice(1);
}

export function daysLabel(days) {
  if (typeof days !== "number") return "—";
  return days === 1 ? "1 day" : `${days} days`;
}

export function geoLabel(latitude, longitude, altitude) {
  if (typeof latitude !== "number" || typeof longitude !== "number") return "Location unavailable";
  const base = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return typeof altitude === "number" ? `${base} · ${Math.round(altitude)} m` : base;
}

export function formatRupees(amount) {
  if (typeof amount !== "number") return "₹0";
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function confirmationLabel(status) {
  if (status === "awaiting_confirmation") return "Awaiting citizen";
  if (status === "confirmed") return "Confirmed";
  if (status === "rejected") return "Reopened by citizen";
  return null;
}

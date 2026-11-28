// Admin API client. The browser only talks to our own backend — never to
// Supabase storage or the database (PRD §4.1, §9).

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = "GET", token, body, form } = {}) {
  if (!BASE_URL) {
    throw new ApiError(0, "CONFIG", "The API address is not configured for this deployment.");
  }

  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach the server. Check your connection and try again.");
  }

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json().catch(() => null) : null;

  if (!response.ok) {
    const code = payload?.error?.code || "ERROR";
    const message =
      response.status === 503
        ? "This feature isn't available on this deployment yet."
        : payload?.error?.message || "Something went wrong. Try again.";
    throw new ApiError(response.status, code, message);
  }

  return payload;
}

/** GET /api/admin/complaints — list + summary (PRD §6.6, §8). */
export function adminListComplaints(token, params = {}) {
  const search = new URLSearchParams();
  if (params.department) search.set("department", params.department);
  if (params.status && params.status !== "all") search.set("status", params.status);
  if (params.priority && params.priority !== "all") search.set("priority", params.priority);
  if (params.sort) search.set("sort", params.sort);

  const query = search.toString();
  return request(`/admin/complaints${query ? `?${query}` : ""}`, { token });
}

/** GET /api/admin/complaints/{id} — full detail + timeline. */
export function adminGetComplaint(token, id) {
  return request(`/admin/complaints/${id}`, { token });
}

/** GET /api/admin/alerts — overdue complaints grouped by department. */
export function adminAlerts(token) {
  return request("/admin/alerts", { token });
}

/** POST /api/admin/complaints/{id}/complete — proof + note (multipart). */
export function adminCompleteComplaint(token, id, { proof, note }) {
  const form = new FormData();
  form.append("proof", proof, proof.name || "completion.jpg");
  form.append("note", note);
  return request(`/admin/complaints/${id}/complete`, { method: "POST", token, form });
}

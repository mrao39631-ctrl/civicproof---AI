// Backend API client. The browser only ever talks to our own API — never to
// Gemini, ElevenLabs or the database (PRD §4.1, §9).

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
      payload?.error?.message ||
      (response.status === 503
        ? "This feature isn't available on this deployment yet."
        : "Something went wrong. Try again.");
    throw new ApiError(response.status, code, message);
  }

  return payload;
}

function complaintForm({ photo, latitude, longitude, altitude, capturedAt, description, inputMethod, option }) {
  const form = new FormData();
  form.append("photo", photo, photo?.name || "complaint.jpg");
  form.append("latitude", String(latitude));
  form.append("longitude", String(longitude));
  if (altitude !== null && altitude !== undefined) form.append("altitude", String(altitude));
  form.append("captured_at", capturedAt);
  if (description) form.append("description", description);
  if (inputMethod) form.append("input_method", inputMethod);
  if (option) form.append("option", option);
  return form;
}

function geomFields({ latitude, longitude, altitude, capturedAt }) {
  return {
    latitude,
    longitude,
    altitude,
    capturedAt,
  };
}

/** POST /api/auth/init — create or return the user's token (PRD §6.1). */
export function authInit(token, identity) {
  return request("/auth/init", { method: "POST", token, body: identity || {} });
}

/** POST /api/complaints/analyze — Gemini check (PRD §6.3). */
export function analyzePhoto(token, capture) {
  return request("/complaints/analyze", {
    method: "POST",
    token,
    form: complaintForm({ ...geomFields(capture), photo: capture.photo, description: capture.description }),
  });
}

/** POST /api/complaints — validate and register (PRD §6.4, §6.5). */
export function createComplaint(token, capture) {
  return request("/complaints", {
    method: "POST",
    token,
    form: complaintForm({
      ...geomFields(capture),
      photo: capture.photo,
      description: capture.description,
      inputMethod: capture.inputMethod,
      option: capture.option,
    }),
  });
}

/** GET /api/complaints — my complaints (docs/OPEN-QUESTIONS.md #4). */
export function listComplaints(token) {
  return request("/complaints", { token });
}

/** GET /api/complaints/{id} — my complaint detail. */
export function getComplaint(token, id) {
  return request(`/complaints/${id}`, { token });
}

/** POST /api/complaints/{id}/confirm — citizen confirms or reopens completed work. */
export function confirmComplaint(token, id, { resolved, reason }) {
  return request(`/complaints/${id}/confirm`, {
    method: "POST",
    token,
    body: { resolved, reason: reason || null },
  });
}

/** GET /api/rewards — citizen reward balance & redemption history. */
export function getRewards(token) {
  return request("/rewards", { token });
}

/** POST /api/rewards/redeem — apply reward discount to a utility/bus bill. */
export function redeemReward(token, payload) {
  return request("/rewards/redeem", {
    method: "POST",
    token,
    body: payload,
  });
}

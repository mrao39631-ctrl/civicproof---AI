# UI INVENTORY — Civic Complaint Platform

**Source status:** the Stitch project (`https://stitch.google.com/projects/5354416461631637453`) resolves to a Google sign-in wall (`accounts.google.com/...`), so no Stitch screen could be inspected. This inventory is derived element-by-element from the master build prompt **§3 Page Briefs** and the design constraints in **§2**, and is marked `[BRIEF]` for every row. Stitch-only elements that the briefs do not mention cannot be known yet — see `OPEN-QUESTIONS.md` #2 and `GAP-ANALYSIS.md` (c).

Update rule: when Stitch becomes readable, re-walk each screen and add missing rows here **before** Phase 2/3 coding; nothing already listed is removed.

**Screens (13 total):** User App U1–U7 (7 pages, U6 has two outcomes, U7 has list + detail) · Admin A1–A6.

---

# USER APP — mobile-first, single column, 480px content width

Global shell: single column, max-width 480px, centred, page background `--color-page`, 8pt spacing, no bottom navigation implied by the brief (navigation via Home links only — see OPEN-QUESTIONS #10).

---

## U1 — Login  `[BRIEF]`

- **Route:** `/login` (only reachable route while signed out)
- **Purpose:** citizen authentication by phone + OTP; PRD: login is first and mandatory.

### Sections & components (top → bottom)
1. **Logo** — brand mark, no text required by brief.
2. **Headline** — one heading, 24px, navy.
3. **Phone input** — single field, phone number, with country dial prefix (OPEN-QUESTIONS #11: default +91 placeholder).
4. **"Send OTP" button** — primary, teal, 8px radius, full width.
5. **OTP input** — 6-digit code field (single input; OTP length from Supabase config).
6. **Verify button** — primary, teal.
7. **Resend timer** — countdown text under the OTP field, e.g. "Resend in 00:30"; becomes a "Resend OTP" text link at zero.
8. **Error state** — inline error text under the offending field, danger colour.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Send OTP | Calls Supabase `signInWithOtp({ phone })`; on success starts resend timer, enables OTP + Verify. | Phone empty or invalid |
| Verify | Calls Supabase `verifyOtp`; on success `POST /api/auth/init`, store session + token, go to Home. | OTP shorter than required length / verifying |
| Resend OTP (text link, appears at timer 0) | Re-sends OTP, restarts timer. | Timer running |

### States
- **default:** phone empty, OTP input + Verify disabled, timer hidden.
- **loading:** Send OTP / Verify show spinner + disabled; inputs disabled while verifying.
- **error:** invalid phone, OTP send failure, wrong/expired OTP ("That code didn't work. Try again."), rate-limited.
- **success:** session created → navigate Home.
- **empty:** n/a.

### Maps to
PRD-007, PRD-050, PRD-051, PRD-052, PRD-024, PRD-070 (shared auth mechanism, admin variant).

---

## U2 — Home  `[BRIEF]`

- **Route:** `/` (auth-guarded)
- **Purpose:** entry point after login; start a report; see the latest complaint.

### Sections & components
1. **Greeting** — "Hi" + short identifier, 24px navy (greeting name is not in the PRD — OPEN-QUESTIONS #12; default: "Hello").
2. **User token chip** — pill showing `USR-XXXXXX`, secondary text/border styling; from `POST /api/auth/init`.
3. **"Report an issue" camera CTA** — the largest element on the screen: full-width, tall (≥ 160px), teal, camera icon, 16px label, 12px radius card style.
4. **Last complaint status card** — card (white, 12px radius, 1px `--color-border`) with category, token, status chip; if none exists shows empty state "No complaints yet".
5. **Link to history** — text link/row "View all my complaints" → U7.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Report an issue (CTA) | Navigate to U3 Camera; requests camera permission. | Never disabled |
| Last complaint card | Opens U7 detail for that complaint. | No complaints (card not rendered) |
| View all my complaints | Navigate to U7. | Never disabled |

### States
- **default:** with last complaint.
- **empty:** no complaints → empty card text, card not clickable.
- **loading:** skeleton/placeholder while fetching last complaint + token (minimum skeleton, logged).
- **error:** fetch failed → inline retry row ("Couldn't load your complaints. Retry").
- **success:** n/a.

### Maps to
PRD-052, PRD-054, PRD-001, PRD-010, PRD-088.

---

## U3 — Camera  `[BRIEF]`

- **Route:** `/camera` (auth-guarded)
- **Purpose:** capture (or pick) the complaint photo with geo-tag.

### Sections & components
1. **Live preview** — full-bleed camera feed, front camera not required (rear default).
2. **Shutter** — circular primary control centred at the bottom.
3. **Gallery pick** — secondary icon button beside the shutter; opens file picker (`image/*`, capture hint).
4. **Geo-tag pill** — overlay pill above the shutter: `lat, long · HH:MM` with captured time; while locating shows "Locating…"; on denial shows "Location unavailable" (amber).
5. **Camera-permission-denied state** — replaces the preview: explanation text, "Allow camera" retry action (re-requests), "Use gallery instead" action.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Shutter | Captures current frame → attaches geo-tag → navigate U4 Analysing with the blob. | Permission denied / no stream yet |
| Gallery pick | Opens file picker; chosen file → attach geo-tag → U4. | Never |
| Allow camera | Re-requests `getUserMedia`. | Never |
| Use gallery instead | Opens file picker from the denied state. | Never |

### States
- **default:** stream live, geo pill resolved.
- **loading:** requesting permission ("Starting camera…"), locating GPS.
- **error:** permission denied; camera unavailable; geolocation denied/unavailable (photo still allowed, altitude null).
- **success:** capture → U4.
- **empty:** n/a.

### Maps to
PRD-055, PRD-056, PRD-058, PRD-045 (geo fields), PRD-156.

---

## U4 — Analysing  `[BRIEF]`

- **Route:** `/analysing` (auth-guarded; carries the captured image in state)
- **Purpose:** show the AI is checking while `POST /api/complaints/analyze` runs.

### Sections & components
1. **Photo thumbnail** — the captured image, 12px radius.
2. **Progress indicator** — indeterminate progress bar/spinner (teal).
3. **Text:** "AI is checking your photo" — 16px navy.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| (none in default state) | — | — |
| Back / cancel (only if the request fails) | Return to U3 with the photo discarded. | Hidden during the request |

### States
- **default/loading:** thumbnail + indeterminate progress + text.
- **error:** analyse request failed → error text + "Try again" (re-run analyse) and "Retake photo" (U3). *(minimum error state — logged in OPEN-QUESTIONS #13)*
- **success:** auto-navigate → U6 Result if Gemini is confident, or U5 Fallback if `needs fallback input`.
- **empty:** n/a.

### Maps to
PRD-059, PRD-060, PRD-101, PRD-088 (`analysing`).

---

## U5 — Fallback (only when Gemini is unsure)  `[BRIEF]`

- **Route:** `/fallback` (auth-guarded; reached only with `needs_fallback_input`)
- **Purpose:** let the citizen describe the issue by voice or pick it from a list, then resubmit.

### Sections & components
1. **Photo thumbnail** — same captured photo (read-only).
2. **Mic button** — beside the photo; starts/stops speech-to-text; recording state shows a listening indicator and the transcript appears as text under the thumbnail.
3. **Option list at the bottom** — single-select list of issue options (one list per department/category — OPEN-QUESTIONS #8), each row 16px, selected row navy border.
4. **Retry / Submit** — "Retry" re-runs analysis with no extra input; "Submit" sends the complaint with the voice text or chosen option.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Mic | Toggle browser speech recognition; fills description. | Browser does not support speech recognition → disabled with visible reason "Voice input isn't available in this browser" |
| Option row | Selects one option (deselects others). | Never |
| Retry | Re-runs `/analyze` with the same photo + geo-tag. | While a request is in flight |
| Submit | `POST /api/complaints` with `input_method = voice | option`, description, photo, geo. | Neither voice text nor option selected |

### States
- **default:** photo + mic + list, Submit disabled.
- **loading:** listening (mic active, transcript building); submitting (Submit spinner).
- **error:** speech not supported; mic permission denied; submit failed (inline retry).
- **success:** → U6 Result.
- **empty:** transcript empty + nothing selected → Submit disabled with reason.

### Maps to
PRD-060, PRD-061, PRD-062, PRD-153, PRD-157.

---

## U6 — Result  `[BRIEF]` (two outcomes)

- **Route:** `/result` (auth-guarded)
- **Purpose:** tell the citizen whether the complaint was registered.

### U6a — Registered
1. **Success mark** — teal tick / success treatment.
2. **Heading** — "Complaint registered" (24px).
3. **Category** — label + value (Sanitation / Electrical / Roads / Water).
4. **Priority** — chip: `MEDIUM` (teal outline) or `HIGH` (amber background, navy text).
5. **Token** — the complaint token `USR-XXXXXX…` (complaint reference, per PRD §6.1 token model).
6. **"What happens next"** — short explanatory block (registered → department → completed → you get a message).
7. **Primary action** — "Back to home"; secondary — "View my complaints" (U7).

### U6b — Not registered
1. **Danger mark** — `--color-danger` icon, no teal.
2. **Heading** — "Complaint not registered" (24px).
3. **Reason** — the rejection reason from the API (e.g. no issue detected).
4. **Primary action** — "Retry" → U3 Camera.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Back to home (registered) | Navigate `/`. | Never |
| View my complaints (registered) | Navigate `/history`. | Never |
| Retry (not registered) | Navigate `/camera`. | Never |

### States
- **default:** one of the two outcome layouts.
- **loading:** n/a (arrives with data); refresh without data → redirect Home.
- **error:** missing route state → redirect Home (minimum, logged).
- **success:** U6a.
- **empty:** U6b is the "empty" outcome.

### Maps to
PRD-002, PRD-063, PRD-064, PRD-065, PRD-102, PRD-088.

---

## U7 — Status / History  `[BRIEF]`

- **Route:** `/history` and `/history/:id` (auth-guarded)
- **Purpose:** list all my complaints with status; open one for detail.

### U7 list
1. **Header** — "My complaints" (24px) + back to Home.
2. **List of complaint rows/cards** — photo thumbnail, category, token, captured date, status chip.
3. **Status chip set:** `Analysing` (secondary/grey text on neutral), `Pending` (navy outline), `Overdue` (amber background), `Completed` (teal).
4. **Empty state** — "You haven't reported anything yet" + CTA to Camera.

### U7 detail
1. **Photo** — signed URL image.
2. **Meta** — token, category, priority chip, captured time, geo location (lat/long).
3. **Status** — current chip + days pending / completion date.
4. **Timeline** — full status history: captured → analysed → pending → (overdue alerts) → completed, with timestamps.
5. **Completion block** — when completed: completion note + proof image (signed URL).

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Back to home (list) | Navigate `/`. | Never |
| Complaint row | Navigate `/history/:id`. | Never |
| Report an issue (empty state) | Navigate `/camera`. | Never |
| Back (detail) | Navigate `/history`. | Never |

### States
- **default:** list with rows.
- **loading:** list/detail skeletons.
- **empty:** no complaints.
- **error:** load failure → inline retry; detail 404 → "Complaint not found" + back.
- **success:** n/a.

### Maps to
PRD-159, PRD-088, PRD-054, PRD-104 (detail data source — see OPEN-QUESTIONS #4).

---

# ADMIN DASHBOARD — desktop-first, left sidebar, 1200px content width

Global shell: fixed left sidebar (navy, 240px) with logo, nav items (Overview, Sanitation, Electrical, Roads, Water, Alerts), signed-in admin email at the bottom + sign out; content area max 1200px, page background `--color-page`.

---

## A1 — Login  `[BRIEF]`

- **Route:** `/login` (only route reachable while signed out)
- **Purpose:** single-admin password login. No sign-up UI exists.

### Sections & components
1. **Logo** (navy).
2. **Heading** — "Admin sign in" (24px).
3. **Email field** — 16px input, 8px radius, border `--color-border`.
4. **Password field** — same, with show/hide toggle (minimum affordance, logged).
5. **Submit button** — "Sign in", teal, full width.
6. **Error region** — danger text: invalid credentials / "This email is not authorised for the admin dashboard."

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Sign in | Supabase `signInWithPassword`; then verify `email === ADMIN_EMAIL` via an admin-guarded call; store session and enter Overview. | Email or password empty, or request in flight |
| Show/hide password | Toggles input type. | Never |

### States
- **default** / **loading** (button spinner) / **error** (wrong password, not allowlisted, network) / **success** → Overview.
- No sign-up link, no forgot-password link (not in PRD or brief).

### Maps to
PRD-011, PRD-070, PRD-114, PRD-120.

---

## A2 — Overview  `[BRIEF]`

- **Route:** `/` (admin-guarded)
- **Purpose:** department-wide health at a glance.

### Sections & components
1. **Page header** — "Overview" (32px) + last-updated timestamp.
2. **Alert banner** — full-width amber banner: overdue count ("12 complaints overdue across 4 departments") + link to A6 Alerts. Rendered only when overdue > 0.
3. **Total strip** — above the cards, single navy strip/card with four totals: received, pending, overdue, completed today.
4. **Department cards grid** — one card per department (Sanitation, Electrical, Roads, Water): department name, and four metrics — total received, pending, overdue, completed today. Card is clickable into A3.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Alert banner | Navigate `/alerts`. | Hidden when overdue = 0 |
| Department card (whole card) | Navigate `/department/:slug`. | Never |
| (no filter, sort or search controls on Overview — brief defines none) | — | — |

### States
- **default:** cards with data.
- **empty:** zero complaints → cards show zeros, no banner, and a neutral "No complaints yet" note (minimum empty state, logged #13).
- **loading:** card skeletons.
- **error:** load failure → inline retry.
- **success:** n/a.

### Maps to
PRD-013, PRD-069, PRD-071, PRD-075, PRD-106 (counts).

---

## A3 — Department view  `[BRIEF]`

- **Route:** `/department/:slug` (Sanitation | Electrical | Roads | Water)
- **Purpose:** same dataset filtered to one department, in a sortable table.

### Sections & components
1. **Department heading** (32px) + same four metrics as the card (received / pending / overdue / completed today).
2. **Filters row** — status select (All / Analysing / Pending / Overdue / Completed) and priority select (All / Medium / High). Two controls only.
3. **Complaint table** — columns: **Token**, **Photo** (thumbnail), **Category**, **Priority** (chip), **Days pending**, **Status** (chip). Rows clickable → A4.
4. **Sort** — default Days pending descending; column header on "Days pending" toggles asc/desc (brief specifies default sort only — see OPEN-QUESTIONS #14).
5. **Pagination** — not specified; load-more is not added. Full list with a scroll container (logged #13 if volume requires).

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Status filter | Re-queries `GET /api/admin/complaints?department=…&status=…`. | Never |
| Priority filter | Same with `&priority=…`. | Never |
| Days pending header (sort) | Toggles sort direction. | Never |
| Table row | Navigate `/complaints/:id`. | Never |

### States
- **default:** table sorted days-pending desc.
- **loading:** table skeleton rows.
- **empty:** "No complaints match these filters." (+ clear filters).
- **error:** retry row.
- **success:** n/a.

### Maps to
PRD-068, PRD-069, PRD-072, PRD-103, PRD-088.

---

## A4 — Complaint detail  `[BRIEF]`

- **Route:** `/complaints/:id`
- **Purpose:** everything about one complaint plus the completion action.

### Sections & components
1. **Back link** → department view.
2. **Photo** — large, signed URL.
3. **Meta grid** — token, geo-tag (lat/long + altitude), captured time (and server received time), category, priority chip, status chip, days pending.
4. **Timeline** — full event list with timestamps: received, analysed (confidence/summary), pending, each overdue alert, completed.
5. **Completion block** — if completed: completion note, proof image, completed_at.
6. **"Mark complete" action** — primary button opening A5 Complete form (inline panel or modal — brief says form, so a separate page section; decided: dedicated `/complaints/:id/complete` page).

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Back | Navigate to originating department view. | Never |
| Mark complete | Navigate `/complaints/:id/complete`. | Complaint already completed → button hidden, replaced by "Completed" label with date |

### States
- **default** / **loading** (skeleton) / **error** (retry) / **empty** n/a / **success** n/a.

### Maps to
PRD-072, PRD-074, PRD-104, PRD-116.

---

## A5 — Complete form  `[BRIEF]`

- **Route:** `/complaints/:id/complete`
- **Purpose:** submit proof → complaint completed → citizen notified.

### Sections & components
1. **Heading** — "Complete complaint" + token reference.
2. **Completion proof upload** — file input (image), preview thumbnail after selection, remove action.
3. **Completion note** — textarea (multi-line, required).
4. **Submit button** — "Submit completion".
5. **Result state** — success panel: "Complaint completed. The citizen has been notified." with return link.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Choose file | Opens file picker (image only). | Never |
| Remove (proof) | Clears selection. | No file selected |
| Submit completion | `POST /api/admin/complaints/{id}/complete` (multipart: proof + note) → success state. | No proof, note empty, or in flight |
| Return to complaint | Navigate `/complaints/:id`. | Never (success state only) |

### States
- **default** / **loading** (upload progress + disabled submit) / **error** (upload failed, note missing, API error with message) / **success** panel.

### Maps to
PRD-082, PRD-083, PRD-084, PRD-085, PRD-105.

---

## A6 — Alerts  `[BRIEF]`

- **Route:** `/alerts`
- **Purpose:** overdue complaints grouped by department, with alert history.

### Sections & components
1. **Heading** — "Alerts" (32px) + total overdue count.
2. **Department groups** — one section per department that has overdue complaints: department name + count, then rows of complaints (token, category, priority, days pending, **alert count**, **last alert time**, status chip). Row click → A4.

### Buttons
| Button | Action | Disabled when |
|---|---|---|
| Alert row | Navigate `/complaints/:id`. | Never |
| Department group header | Collapse/expand that group (minimum affordance, logged #13). | Never |

### States
- **default:** grouped list.
- **empty:** "No overdue complaints." (no groups).
- **loading:** skeleton groups.
- **error:** retry.
- **success:** n/a.

### Maps to
PRD-004, PRD-073, PRD-076–PRD-080, PRD-106, PRD-147.

---

# Cross-screen requirements

| Item | Requirement | Refs |
|---|---|---|
| Auth guard | Every user route except `/login` requires a session; every admin route except `/login` requires a session whose email equals the allowlist. | PRD-007, PRD-011, PRD-120 |
| Token chip | `USR-XXXXXX` shown on Home and on complaint rows/results; admin sees complaint tokens only. | PRD-052, PRD-054, PRD-111 |
| Priority chips | `MEDIUM` teal outline on white; `HIGH` amber background with navy text (never amber small text on white). | PRD-160/161, WCAG |
| Status chips | Analysing (secondary text), Pending (navy outline), Overdue (amber bg), Completed (teal bg/tint). | PRD-088 |
| No personal data | No screen anywhere renders phone, email or name of a citizen; admin sidebar shows only the admin's own email. | PRD-012, PRD-075, PRD-086 |
| Loading/error/empty | Minimum state per screen as listed; no extra screens invented for them. | OPEN-QUESTIONS #13 |
| Parity rule | Each button above maps to a real action or a visible disabled reason. A dead active button is a defect. | PRD-167 |

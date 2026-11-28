# Civic Complaint Platform

AI-assisted civic issue reporting, department-wise municipal resolution, and closed-loop citizen updates.

## Architecture (3 Independent Deployments)

Each folder is self-contained and deploys independently (e.g. as 3 separate Vercel projects):

| Folder | Role | Tech |
|---|---|---|
| `frontend/` | Citizen Portal (camera/gallery, geo-tag, description, AI verification, track & verify reports) | React + Vite |
| `admin/` | Municipal Admin Dashboard (overview, department queues, citizen reports, completion proof, overdue alerts) | React + Vite |
| `backend/` | Shared API (Supabase JWT auth, AES-256-GCM identity encryption, Gemini vision analysis, signed URLs, cron alerts) | FastAPI (Python) |
| `database/` | Supabase Postgres schema, RLS policies, private storage buckets, department seed | SQL |

---

## 1. Database Setup (Supabase)

1. Run `database/schema.sql` in the Supabase SQL Editor.
2. Create an admin user in Supabase Auth matching `ADMIN_EMAIL` (and keep `public.admin_config.allowed_email` in sync).

## 2. Deploy Backend (`backend/`)

- **Root Directory:** `backend`
- **Entrypoint:** `api/index.py` (configured in `backend/vercel.json`)
- **Health Check:** `GET /api/health`
- **Environment Variables:** (see `backend/.env.example`)
  - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET` (optional for asymmetric JWKS)
  - `ENCRYPTION_KEY` (32-byte AES-256-GCM key)
  - `ADMIN_EMAIL` (single authorized admin email)
  - `CRON_SECRET`
  - `ALLOWED_ORIGINS` (comma-separated deployed `frontend` and `admin` URLs, e.g. `https://citizen.example.com,https://admin.example.com`)
  - `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3-flash-preview`
  - Optional notifications: `ELEVENLABS_API_KEY`, `WHATSAPP_*`, `EMAIL_*`, `SMS_*`

## 3. Deploy Citizen Frontend (`frontend/`)

- **Root Directory:** `frontend`
- **Build Command:** `npm run build` | **Output:** `dist`
- **Environment Variables:** (see `frontend/.env.example`)
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_API_BASE_URL` (deployed backend URL, without trailing slash)

## 4. Deploy Admin Dashboard (`admin/`)

- **Root Directory:** `admin`
- **Build Command:** `npm run build` | **Output:** `dist`
- **Environment Variables:** (see `admin/.env.example`)
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`
  - `VITE_API_BASE_URL` (deployed backend URL, without trailing slash)

---

## Local Development

```bash
# Backend
cd backend
uvicorn app.main:app --host 127.0.0.1 --port 8010

# Citizen Frontend
cd frontend
npm run dev

# Admin Dashboard
cd admin
npm run dev
```

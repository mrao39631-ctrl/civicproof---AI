-- ============================================================================
-- Civic Complaint Platform — database/schema.sql
-- Master PRD v1.0 §7 (data model) and §9 (security).
--
-- Run once against the Supabase project (SQL editor or `supabase db execute`).
-- Idempotent: safe to re-run. No personal data is stored outside
-- public.users_private, and every table has RLS enabled with NO policies:
-- all access goes through the Backend API using the service role key.
-- ============================================================================

begin;

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- users_private — token ↔ identity mapping. PRD §7, §6.1, §9.
-- The three identity columns hold AES-256-GCM ciphertext produced by the
-- backend ("v1.<base64(nonce|ct|tag)>"). Plaintext never reaches this table.
-- ----------------------------------------------------------------------------
create table if not exists public.users_private (
    id          uuid primary key references auth.users (id) on delete cascade,
    token_id    text        not null unique,
    phone_enc   text,
    email_enc   text,
    name_enc    text,
    created_at  timestamptz not null default now(),
    constraint users_private_token_format check (token_id ~ '^USR-[A-Z0-9]{8}$')
);

comment on table public.users_private is
    'Encrypted citizen identity, keyed by auth user id and by token. Backend only (PRD §9).';

-- ----------------------------------------------------------------------------
-- departments — the four municipal departments. PRD §2.1, §7.
-- Every department owns the contact email/phone that receive overdue alerts.
-- ----------------------------------------------------------------------------
create table if not exists public.departments (
    id            smallint primary key generated always as identity,
    slug          text not null unique,
    name          text not null,
    contact_email text not null,
    contact_phone text not null,
    constraint departments_slug_format check (slug ~ '^[a-z]+$')
);

-- ----------------------------------------------------------------------------
-- complaints — no personal data, token reference only. PRD §6.5, §6.9, §7.
-- `overdue` is derived (status = 'pending' and older than 7 days), never stored.
-- ----------------------------------------------------------------------------
create table if not exists public.complaints (
    id                    uuid primary key default gen_random_uuid(),
    token_id              text not null,
    category              text not null,
    department_id         smallint not null references public.departments (id),
    priority              text not null,
    status                text not null default 'pending',
    description           text,
    input_method          text not null default 'photo',
    photo_path            text not null,
    latitude              double precision not null,
    longitude             double precision not null,
    altitude              double precision,
    captured_at           timestamptz not null,
    gemini_result         jsonb,
    created_at            timestamptz not null default now(),
    completed_at          timestamptz,
    completion_proof_path text,
    completion_note       text,
    last_alert_at         timestamptz,
    alert_count           integer not null default 0,

    constraint complaints_category_allowed
        check (category in ('sanitation', 'electrical', 'roads', 'water', 'unknown')),
    constraint complaints_priority_allowed
        check (priority in ('medium', 'high')),
    constraint complaints_status_allowed
        check (status in ('analysing', 'pending', 'completed')),
    constraint complaints_input_method_allowed
        check (input_method in ('photo', 'voice', 'option')),
    constraint complaints_latitude_range check (latitude between -90 and 90),
    constraint complaints_longitude_range check (longitude between -180 and 180),
    constraint complaints_alert_count_non_negative check (alert_count >= 0),
    constraint complaints_completed_fields
        check (
            (status <> 'completed')
            or (completed_at is not null and completion_proof_path is not null)
        )
);

comment on column public.complaints.token_id is
    'Citizen token (users_private.token_id). Never an auth id, email or phone (PRD §9).';

create index if not exists complaints_department_status_idx
    on public.complaints (department_id, status, created_at);
create index if not exists complaints_token_idx on public.complaints (token_id);
create index if not exists complaints_pending_age_idx
    on public.complaints (created_at)
    where status = 'pending';

-- ----------------------------------------------------------------------------
-- admin_config — the single allowed admin email. PRD §7, §9, §2.
-- Exactly one row is allowed. Kept in sync with the ADMIN_EMAIL env var, which
-- is what the API enforces; this table is the audit copy.
-- ----------------------------------------------------------------------------
create table if not exists public.admin_config (
    id            boolean primary key default true,
    allowed_email text not null,
    created_at    timestamptz not null default now(),
    constraint admin_config_single_row check (id)
);

-- ----------------------------------------------------------------------------
-- notification_log — every alert and citizen notification. PRD §6.7, §6.8, §7.
-- Contains no contact details: only the token or department is implied by
-- recipient, and the outcome is the provider status.
-- ----------------------------------------------------------------------------
create table if not exists public.notification_log (
    id           bigint primary key generated always as identity,
    complaint_id uuid not null references public.complaints (id) on delete cascade,
    recipient    text not null,
    channel      text not null,
    kind         text not null,
    status       text not null,
    created_at   timestamptz not null default now(),

    constraint notification_recipient_allowed
        check (recipient in ('citizen', 'department')),
    constraint notification_channel_allowed
        check (channel in ('dashboard', 'email', 'sms', 'whatsapp', 'voice')),
    constraint notification_kind_allowed
        check (kind in ('pending_alert', 'completion')),
    constraint notification_status_allowed
        check (status in ('queued', 'sent', 'failed'))
);

create index if not exists notification_log_complaint_idx
    on public.notification_log (complaint_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Seed: the four departments. Replace the contact values with the real
-- municipal mailboxes/numbers before go-live (PRD §2.1, §10.2).
-- ----------------------------------------------------------------------------
insert into public.departments (slug, name, contact_email, contact_phone)
values
    ('sanitation', 'Sanitation', 'sanitation@municipal.example', '+910000000001'),
    ('electrical', 'Electrical', 'electrical@municipal.example', '+910000000002'),
    ('roads',      'Roads',      'roads@municipal.example',      '+910000000003'),
    ('water',      'Water',      'water@municipal.example',      '+910000000004')
on conflict (slug) do nothing;

-- Seed: the single admin email. Must equal ADMIN_EMAIL in backend/.env.
insert into public.admin_config (id, allowed_email)
values (true, 'admin@municipal.example')
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Row Level Security — defence in depth (PRD §9, §7).
-- RLS on for every table, zero policies: anon/authenticated clients can read
-- and write nothing. Only the service role (backend) bypasses RLS.
-- ----------------------------------------------------------------------------
alter table public.users_private    enable row level security;
alter table public.departments      enable row level security;
alter table public.complaints       enable row level security;
alter table public.admin_config     enable row level security;
alter table public.notification_log enable row level security;

revoke all on public.users_private    from anon, authenticated;
revoke all on public.departments      from anon, authenticated;
revoke all on public.complaints       from anon, authenticated;
revoke all on public.admin_config     from anon, authenticated;
revoke all on public.notification_log from anon, authenticated;

-- The backend talks to PostgREST as service_role. Some projects do not give
-- that role default privileges on tables created outside the dashboard, which
-- surfaces as `42501 permission denied for table ...`. Grant it explicitly.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.users_private    to service_role;
grant select, insert, update, delete on public.departments      to service_role;
grant select, insert, update, delete on public.complaints       to service_role;
grant select, insert, update, delete on public.admin_config     to service_role;
grant select, insert, update, delete on public.notification_log to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ----------------------------------------------------------------------------
-- Private storage buckets (PRD §7, §9). Public access is off and no storage
-- policies are created: files are only ever reachable through short-lived
-- signed URLs minted by the backend.
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
    ('complaint-photos', 'complaint-photos', false),
    ('completion-proof', 'completion-proof', false)
on conflict (id) do update set public = false;

commit;

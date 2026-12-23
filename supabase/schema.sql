-- OBAC / NAF 2027 — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- Paste and run this once in Supabase Dashboard -> SQL Editor -> New Query.

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. PUBLIC CLUB WEBSITE TABLES
--    Anyone can read public content; only verified admin email can write.
-- ============================================================================

create table if not exists public.site_content (
  id text primary key default 'main',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.pages (
  id text primary key,
  slug text unique not null,
  data jsonb not null default '{}'::jsonb,
  visible boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.gallery (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.activities (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.site_content enable row level security;
alter table public.pages enable row level security;
alter table public.gallery enable row level security;
alter table public.activities enable row level security;

-- Public read policies
drop policy if exists "Public read site_content" on public.site_content;
create policy "Public read site_content"
  on public.site_content for select
  using (true);

drop policy if exists "Public read visible pages" on public.pages;
create policy "Public read visible pages"
  on public.pages for select
  using (visible = true);

drop policy if exists "Public read gallery" on public.gallery;
create policy "Public read gallery"
  on public.gallery for select
  using (true);

drop policy if exists "Public read activities" on public.activities;
create policy "Public read activities"
  on public.activities for select
  using (true);

-- Admin-only write policies (verified Google email in Supabase Auth JWT)
drop policy if exists "Admin manage site_content" on public.site_content;
create policy "Admin manage site_content"
  on public.site_content for all
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ahnafsha2009@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ahnafsha2009@gmail.com');

drop policy if exists "Admin manage pages" on public.pages;
create policy "Admin manage pages"
  on public.pages for all
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ahnafsha2009@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ahnafsha2009@gmail.com');

drop policy if exists "Admin manage gallery" on public.gallery;
create policy "Admin manage gallery"
  on public.gallery for all
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ahnafsha2009@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ahnafsha2009@gmail.com');

drop policy if exists "Admin manage activities" on public.activities;
create policy "Admin manage activities"
  on public.activities for all
  to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ahnafsha2009@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'ahnafsha2009@gmail.com');

-- ============================================================================
-- 2. PRIVATE NAF 2027 TABLES (SERVER-ONLY VIA SUPABASE SECRET KEY)
--    RLS is ENABLED with ZERO anon/authenticated policies, so browsers cannot
--    read or tamper with registrations, payments, QR secrets, or scanner codes.
-- ============================================================================

create table if not exists public.naf_settings (
  id text primary key default 'main',
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.naf_registrations (
  id text primary key,
  reg_id text unique not null,
  ticket_id text,
  participant_uid text,
  name text not null default '',
  email text not null default '',
  email_norm text not null default '',
  phone text not null default '',
  institute text not null default '',
  class_name text not null default '',
  segment text not null default '',
  segment_slug text not null default '',
  segment_category text not null default 'indoor',
  fee integer not null default 0,
  payment_method text,
  sender_number text,
  transaction_id text,
  transaction_id_norm text,
  amount_paid integer,
  rejection_reason text,
  file_url text,
  file_name text,
  file_size_bytes integer,
  file_source text,
  drive_synced boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  mail_status text not null default 'not_sent',
  mail_sent_at timestamptz,
  mail_error text,
  mail_count integer not null default 0,
  day1_entered_at timestamptz,
  day1_scanned_by text,
  day2_entered_at timestamptz,
  day2_scanned_by text,
  goodies jsonb not null default '{}'::jsonb,
  is_test_data boolean not null default false,
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  verified_by text,
  sheet_row_synced_at timestamptz,
  unique (email_norm, segment_slug)
);

-- Strictly block duplicate Transaction IDs across active (pending/verified) registrations
create unique index if not exists idx_naf_reg_active_txn
  on public.naf_registrations (transaction_id_norm)
  where transaction_id_norm is not null
    and transaction_id_norm <> ''
    and status in ('pending', 'verified');

create index if not exists idx_naf_reg_status on public.naf_registrations (status);
create index if not exists idx_naf_reg_segment_slug on public.naf_registrations (segment_slug);
create index if not exists idx_naf_reg_ticket_id on public.naf_registrations (ticket_id);

create table if not exists public.naf_tickets (
  ticket_id text primary key,
  qr_secret text not null,
  owner_uid text,
  owner_email_norm text not null,
  name text not null default '',
  email text not null default '',
  institute text not null default '',
  class_name text not null default '',
  day1_entered_at timestamptz,
  day1_scanned_by text,
  day2_entered_at timestamptz,
  day2_scanned_by text,
  goodies jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_naf_tickets_email on public.naf_tickets (owner_email_norm);

create table if not exists public.naf_scanner_passes (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.naf_audit_logs (
  id text primary key,
  timestamp timestamptz not null default now(),
  action text not null,
  actor text not null,
  ticket_id text,
  detail text not null default ''
);

create index if not exists idx_naf_audit_ts on public.naf_audit_logs (timestamp desc);

create table if not exists public.naf_files (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.naf_settings enable row level security;
alter table public.naf_registrations enable row level security;
alter table public.naf_tickets enable row level security;
alter table public.naf_scanner_passes enable row level security;
alter table public.naf_audit_logs enable row level security;
alter table public.naf_files enable row level security;

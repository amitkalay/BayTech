-- Pilot: BayTech submits applications from its own server for candidates who are switched on here.

-- Deliberately not granted to candidates: only an administrator turns the pilot on for an account.
alter table public.profiles add column if not exists server_apply boolean not null default false;

-- An employer may email the candidate a code. The candidate types it on the account page; the waiting server run reads it once.
alter table public.applications
  add column if not exists code_requested_at timestamptz,
  add column if not exists verification_code text check (verification_code ~ '^[A-Za-z0-9]{8}$');

create table if not exists public.job_signups (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 3 and 254),
  wants_concierge boolean not null default false,
  region text not null check (region in ('bay', 'portland')),
  preferences jsonb not null default '{}'::jsonb,
  source text not null default 'baytech.jobs',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.job_signups enable row level security;

comment on table public.job_signups is 'Private job alert and application concierge interest captured by the BayTech server.';
comment on column public.job_signups.wants_concierge is 'Interest only; no billing or enrollment has occurred.';

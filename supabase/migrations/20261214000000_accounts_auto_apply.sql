-- Candidate accounts (Supabase Auth with Google) and weekly auto-apply tracking.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 254),
  full_name text,
  linkedin_url text check (linkedin_url is null or linkedin_url ~* '^https://([a-z]{2,3}\.)?linkedin\.com/in/[^/?#\s]+/?$'),
  resume_path text,
  resume_filename text,
  auto_apply_enabled boolean not null default false,
  weekly_limit smallint not null default 5 check (weekly_limit between 1 and 10),
  region text not null default 'bay' check (region in ('bay', 'portland')),
  role_category text not null default 'all' check (role_category in ('all', 'Software engineering', 'Forward deployed')),
  keywords text[] not null default '{}' check (cardinality(keywords) <= 20),
  min_salary integer check (min_salary is null or min_salary between 0 and 2000000),
  needs_sponsorship boolean not null default false,
  include_remote boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.profiles.weekly_limit is 'Applications BayTech may queue per week for this candidate (default 5, at most 10).';

-- Every Google sign-in creates a profile that carries the verified account email.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

-- Only the auth trigger runs this; it is not callable through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert or update of email on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy "Candidates read their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Candidates update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- The email comes from Google and is not editable by the candidate.
revoke update on public.profiles from authenticated;
grant update (full_name, linkedin_url, resume_path, resume_filename, auto_apply_enabled, weekly_limit, region,
  role_category, keywords, min_salary, needs_sponsorship, include_remote, updated_at) on public.profiles to authenticated;

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  job_key text not null,
  role_fingerprint text not null,
  company text not null,
  title text not null,
  city text,
  apply_url text not null,
  score numeric not null default 0,
  status text not null default 'ready' check (status in ('ready', 'submitted', 'skipped')),
  status_note text,
  week_start date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A candidate is never queued twice for the same posting, or for a repost of the same role.
  unique (user_id, job_key),
  unique (user_id, role_fingerprint)
);

create index if not exists applications_user_week on public.applications (user_id, week_start);

alter table public.applications enable row level security;

create policy "Candidates read their own applications" on public.applications
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Candidates update their own applications" on public.applications
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Candidates may only record what they did with a pick; the server creates picks.
revoke update on public.applications from authenticated;
grant update (status, updated_at) on public.applications to authenticated;

-- Private resume storage: each candidate owns the folder named after their user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;

create policy "Candidates read their own resume" on storage.objects
  for select to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Candidates upload their own resume" on storage.objects
  for insert to authenticated with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Candidates replace their own resume" on storage.objects
  for update to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Candidates delete their own resume" on storage.objects
  for delete to authenticated using (bucket_id = 'resumes' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Typed roles, the details employers require, reusable answers, and submission tracking.

alter table public.profiles
  add column if not exists roles text[] not null default '{}' check (cardinality(roles) <= 10),
  add column if not exists phone text check (phone is null or char_length(phone) between 7 and 30),
  add column if not exists location text check (location is null or char_length(location) <= 120),
  add column if not exists work_status text check (work_status in ('authorized', 'authorized_needs_sponsorship', 'needs_sponsorship')),
  add column if not exists saved_answers jsonb not null default '{}' check (jsonb_typeof(saved_answers) = 'object' and pg_column_size(saved_answers) < 262144);

comment on column public.profiles.saved_answers is 'The candidate''s own answers to employer questions, keyed by job board and question.';

-- Carry the old engineering-only setting over to typed roles. Portland is no longer offered for auto-apply.
update public.profiles set roles = case role_category
  when 'Software engineering' then array['Software Engineer']
  when 'Forward deployed' then array['Forward Deployed Engineer']
  else array['Software Engineer', 'Forward Deployed Engineer'] end
where roles = '{}';
update public.profiles set region = 'bay' where region <> 'bay';

grant update (roles, phone, location, work_status, saved_answers) on public.profiles to authenticated;

-- "submitting" is recorded just before the form is sent, so an interrupted run can never apply twice.
alter table public.applications add column if not exists submitted_at timestamptz;
alter table public.applications drop constraint if exists applications_status_check;
alter table public.applications add constraint applications_status_check
  check (status in ('ready', 'submitting', 'submitted', 'skipped'));
grant update (status_note, submitted_at) on public.applications to authenticated;

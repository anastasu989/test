-- Таблица отчётов, которые присылают задачи Claude по расписанию.
-- Читать могут только вошедшие пользователи из списка allowed_emails.
-- Записывают задачи по расписанию через Supabase-коннектор (роль postgres, RLS не мешает).

create table if not exists public.reports (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  report_type   text not null check (report_type in ('daily_promo', 'dev_1_15', 'sales_weekly', 'other')),
  report_date   date not null,
  period        text,
  title         text not null,
  status        text check (status in ('green', 'yellow', 'red')),
  summary       text,
  metrics       jsonb not null default '{}'::jsonb,
  file_name     text,
  drive_url     text,
  delivered_to  text check (delivered_to in ('telegram', 'email', 'none')),
  delivery_note text
);

create index if not exists reports_date_idx on public.reports (report_date desc);
create index if not exists reports_type_date_idx on public.reports (report_type, report_date desc);

-- Кому разрешено смотреть панель отчётов.
create table if not exists public.allowed_emails (
  email      text primary key,
  added_at   timestamptz not null default now()
);

alter table public.reports enable row level security;
alter table public.allowed_emails enable row level security;

-- Проверка доступа живёт в закрытой схеме private: через REST API её не вызвать.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_allowed_viewer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.allowed_emails a
    where lower(a.email) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  );
$$;

revoke all on function private.is_allowed_viewer() from public, anon;
grant execute on function private.is_allowed_viewer() to authenticated;

drop policy if exists "reports: allowed viewers read" on public.reports;
create policy "reports: allowed viewers read"
  on public.reports for select
  to authenticated
  using ((select private.is_allowed_viewer()));

-- allowed_emails не читается и не меняется из браузера: только через SQL.
revoke all on public.allowed_emails from anon, authenticated;
revoke insert, update, delete on public.reports from anon, authenticated;

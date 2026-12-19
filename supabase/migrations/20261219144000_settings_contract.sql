-- Recover the relation referenced by the March policies. Preserve existing values.
create table if not exists public.project_settings(
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 setting_group text not null, setting_key text not null, setting_value text,
 notes text, is_sensitive boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.project_settings enable row level security;
create unique index if not exists compass_settings_key on public.project_settings(project_id,setting_group,setting_key);
grant select,insert,update,delete on public.project_settings to authenticated;

-- One shared allowance. Only a trusted operator can register a verified grant.
create schema compass_ai;
revoke all on schema compass_ai from public, anon, authenticated;
create table compass_ai.grants (
  ref text primary key,
  valid tstzrange not null check (not isempty(valid) and lower(valid) is not null
    and upper(valid) is not null and lower_inc(valid) and not upper_inc(valid)
    and upper(valid)-lower(valid)<=interval '32 days'),
  cents integer not null check (cents between 1 and 20000),
  paused boolean not null default true,
  exclude using gist (valid with &&)
);
create table compass_ai.links (
  project uuid primary key,
  provider text unique not null check(provider ~ '^proj_[A-Za-z0-9_-]+$'),
  enabled boolean not null default false
);
-- The existing purge routine rejects all new FK dependencies. Protect
-- mapped projects explicitly and serialize map creation with deletion.
create function compass_ai.guard_link() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='DELETE' then
    if exists(select 1 from compass_ai.links where project=old.id) then
      raise exception 'Unmap the AI project before deletion';
    end if;
    return old;
  end if;
  perform 1 from public.projects where id=new.project for key share;
  if not found then raise exception 'Missing Compass project'; end if;
  return new;
end $$;
create trigger compass_ai_validate before insert or update on compass_ai.links
  for each row execute function compass_ai.guard_link();
create trigger compass_ai_protect before delete on public.projects
  for each row execute function compass_ai.guard_link();

create table compass_ai.holds (
  ticket uuid primary key, grant_ref text not null references compass_ai.grants,
  project uuid not null, reserved int not null check(reserved between 1 and 20000),
  actual int check(actual between 0 and reserved),
  created timestamptz not null default clock_timestamp()
);
create index on compass_ai.holds(grant_ref,project);
create index on compass_ai.holds(created);
create table compass_ai.stops (
  actor uuid not null, grant_ref text not null, stopped_at timestamptz default clock_timestamp()
);
alter table compass_ai.grants enable row level security;
alter table compass_ai.links enable row level security;
alter table compass_ai.holds enable row level security;
alter table compass_ai.stops enable row level security;

-- Server only. A retry with the same ticket must never dispatch twice.
create function public.compass_ai_reserve(p_project uuid,p_ticket uuid,p_max_cents int)
returns text language plpgsql security definer set search_path='' as $$
declare g compass_ai.grants; target text; used bigint; monthly bigint; t timestamptz;
begin
  if current_setting('transaction_isolation') <> 'read committed' then raise exception 'Requires read committed'; end if;
  perform pg_advisory_xact_lock(732181140);
  t:=clock_timestamp();
  select * into strict g from compass_ai.grants where valid @> t and not paused for update;
  select l.provider into strict target from compass_ai.links l join public.projects p on p.id=l.project
    where l.project=p_project and l.enabled and p.is_active and p.trashed_at is null for update of l;
  select coalesce(sum(coalesce(actual,reserved)),0) into used from compass_ai.holds where grant_ref=g.ref;
  select coalesce(sum(coalesce(actual,reserved)),0) into monthly from compass_ai.holds
    where created>=date_trunc('month',t,'UTC');
  if used+p_max_cents>floor(g.cents*0.95) or monthly+p_max_cents>19000
    or clock_timestamp()+interval '10 minutes'>=least(upper(g.valid),date_trunc('month',t,'UTC')+interval '1 month')
    then raise exception 'AI spending blocked'; end if;
  insert into compass_ai.holds(ticket,grant_ref,project,reserved,created)
    values(p_ticket,g.ref,p_project,p_max_cents,t);
  return target;
end $$;
create function public.compass_ai_settle(p_ticket uuid,p_actual_cents int)
returns void language plpgsql security definer set search_path='' as $$
begin
  update compass_ai.holds set actual=p_actual_cents
    where ticket=p_ticket and actual is null and p_actual_cents is not null;
  if not found then raise exception 'Invalid or settled ticket'; end if;
end $$;
revoke all on function public.compass_ai_reserve(uuid,uuid,int),public.compass_ai_settle(uuid,int) from public,anon,authenticated;
grant execute on function public.compass_ai_reserve(uuid,uuid,int),public.compass_ai_settle(uuid,int) to service_role;

create function public.compass_ai_status(p_stop boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g compass_ai.grants; t timestamptz:=clock_timestamp(); used bigint; monthly bigint;
begin
  if (auth.jwt()->>'aal') is distinct from 'aal2' or public.has_role(auth.uid(),'admin') is not true
    then raise exception 'Admin MFA required' using errcode='42501'; end if;
  if p_stop then
    update compass_ai.grants set paused=true where valid @> t and not paused;
    if found then
      insert into compass_ai.stops(actor,grant_ref) select auth.uid(),ref from compass_ai.grants where valid @> t;
    end if;
  end if;
  select * into g from compass_ai.grants where valid @> t;
  select coalesce(sum(coalesce(actual,reserved)),0) into used from compass_ai.holds where grant_ref=g.ref;
  select coalesce(sum(coalesce(actual,reserved)),0) into monthly from compass_ai.holds where created>=date_trunc('month',t,'UTC');
  return jsonb_build_object('grant',g.cents,'expires',upper(g.valid),'paused',coalesce(g.paused,true),
    'available',case when g.paused=false and t+interval '10 minutes'<least(upper(g.valid),date_trunc('month',t,'UTC')+interval '1 month')
      then greatest(0,least(floor(g.cents*0.95)-used,19000-monthly)) else 0 end,
    'committed',used,'month',monthly,'projects',(
      select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'code',p.code,'territory',p.territory,
        'provider',l.provider,'enabled',l.enabled,'spent',coalesce(h.spent,0),'held',coalesce(h.held,0)) order by p.name,p.code),'[]')
      from public.projects p left join compass_ai.links l on l.project=p.id
      left join (select project,sum(actual) spent,sum(reserved) filter(where actual is null) held
        from compass_ai.holds where grant_ref=g.ref group by project) h on h.project=p.id
      where p.is_active and p.trashed_at is null));
end $$;
revoke all on function public.compass_ai_status(boolean) from public,anon;
grant execute on function public.compass_ai_status(boolean) to authenticated;

-- Opt-in only. A files-only identity stays restricted when its last grant is revoked.
begin;
create table compass.staff(person uuid primary key references public.profiles(id));
revoke all on compass.staff from public,anon,authenticated;
create trigger log_staff after insert or delete on compass.staff for each row execute function compass.record_change();

create function public.compass_staff_only() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from compass.staff where person=auth.uid())
$$;
create function public.compass_restrict(person_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true or
 (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Administrator MFA required'; end if;
 if auth.uid()=person_id or exists(select 1 from public.user_roles where user_id=person_id)
 or exists(select 1 from public.project_members where user_id=person_id)
 then raise exception 'Choose a dedicated account without existing roles or memberships'; end if;
 insert into compass.staff values(person_id) on conflict do nothing;
end $$;
revoke execute on function public.compass_staff_only(), public.compass_restrict(uuid) from public,anon;
grant execute on function public.compass_staff_only(), public.compass_restrict(uuid) to authenticated;

-- Preserve existing policies for everyone else. No change to existing grants or ownership.
do $$
declare r record;
begin
 for r in select relname from pg_catalog.pg_class where relnamespace='public'::regnamespace and relkind in ('r','p') and relrowsecurity loop
 execute format('create policy compass_staff_boundary on public.%I as restrictive for all to authenticated using (not (select public.compass_staff_only())) with check (not (select public.compass_staff_only()))',r.relname);
 end loop;
end $$;
alter view if exists public.v_project_burn set (security_invoker=true);
alter view if exists public.v_launch_readiness set (security_invoker=true);
-- Do not combine privileged legacy identities with restricted accounts.
create function compass.prevent_role_mix() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from compass.staff where person=new.user_id) then raise exception 'Files-only identity'; end if;
 return new;
end $$;
revoke all on function compass.prevent_role_mix() from public,anon,authenticated;
create trigger staff_role_guard before insert or update on public.user_roles for each row execute function compass.prevent_role_mix();
create trigger staff_membership_guard before insert or update on public.project_members for each row execute function compass.prevent_role_mix();
commit;

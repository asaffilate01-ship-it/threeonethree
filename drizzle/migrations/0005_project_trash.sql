-- Keep project identities, grants, audit records and linked assets intact.
alter table public.projects add column trashed_at timestamptz,
 add column trash_was_active boolean,
 add constraint project_trash_state check (
 (trashed_at is null and trash_was_active is null) or
 (trashed_at is not null and is_active is false and trash_was_active is not null));
revoke delete on public.projects from public,anon,authenticated;
drop policy if exists "Admins can delete projects" on public.projects;
create policy project_trash_visibility on public.projects as restrictive for select to authenticated
 using (trashed_at is null or public.has_role(auth.uid(),'admin'));
--> statement-breakpoint
create function compass.guard_trash() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
   if new.trashed_at is not null then raise exception 'Create active or archived projects only';end if;
   return new;
 end if;
 if old.trashed_at is null and new.trashed_at is null then return new; end if;
 if old.trashed_at is not distinct from new.trashed_at or current_user in ('anon','authenticated')
   or auth.uid() is null or public.has_role(auth.uid(),'admin') is not true
   or (auth.jwt()->>'aal') is distinct from 'aal2'
 then raise exception 'Use administrator trash controls';end if;
 return new;
end $$;
create trigger project_trash_guard before insert or update on public.projects
 for each row execute function compass.guard_trash();
--> statement-breakpoint
create function public.compass_trash(project_id uuid, expected_version timestamptz, expected_code text, restore boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare p public.projects; next_active boolean;
begin
 if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true or
    (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Administrator MFA required'; end if;
 select * into p from public.projects where id=project_id for update;
 if not found or expected_version is null or p.updated_at is distinct from expected_version or
    expected_code is distinct from p.code or restore is distinct from (p.trashed_at is not null)
 then raise exception 'Project changed. Refresh and check the record.';end if;
 next_active:=case when restore then p.trash_was_active else false end;
 update public.projects set is_active=next_active,trashed_at=case when restore then null else now() end,
    trash_was_active=case when restore then null else coalesce(p.is_active,false) end where id=p.id;
 insert into compass.history(actor,entity,action,previous,current_row) values
 (auth.uid(),'projects',case when restore then 'RESTORE' else 'TRASH' end,
 jsonb_build_object('project',p.id,'title',p.name,'status',case when restore then 'Trash' when p.is_active then 'Active' else 'Archived' end),
 jsonb_build_object('project',p.id,'title',p.name,'status',case when not restore then 'Trash' when next_active then 'Active' else 'Archived' end));
 return next_active;
end $$;
revoke all on function public.compass_trash(uuid,timestamptz,text,boolean) from public,anon;
grant execute on function public.compass_trash(uuid,timestamptz,text,boolean) to authenticated;
--> statement-breakpoint
create or replace function compass.level_for(who uuid,p uuid,s text) returns int language sql stable set search_path='' as $$
 select case when exists(select 1 from public.projects x where x.id=p and x.trashed_at is not null) then 0
 when public.has_role(who,'admin') then 4 else coalesce(max(case permission
 when 'read' then 1 when 'assigned' then 2 when 'edit' then 3 when 'manage' then 4 end),0) end
 from compass.access where person=who and (project is null or project=p) and section in ('*',s)
$$;

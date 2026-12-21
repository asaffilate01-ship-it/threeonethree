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
--> statement-breakpoint
-- A preview is advisory. Always repeat every check while holding the row lock.
create function public.compass_purge_empty(project_id uuid, expected_version timestamptz, confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.projects; dep record; linked boolean; blockers text[]:=array[]::text[];
begin
 if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true
 or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Administrator MFA required';end if;
 select * into p from public.projects where id=project_id for update;
 if not found or p.trashed_at is null or p.is_active is not false or expected_version is null
 or p.updated_at is distinct from expected_version or nullif(trim(p.code),'') is null then raise exception 'Project changed or outside Trash';end if;
 if confirmation is not null and confirmation is distinct from ('DELETE '||p.code) then raise exception 'Incorrect confirmation';end if;
 if p.stage::text <> 'idea' or p.launch_target_date is not null or length(trim(concat(p.short_description,p.industry,p.owner,p.audience,p.revenue_model)))>0 then
 blockers:=array_append(blockers,'Project brief, ownership or launch details');end if;
 if coalesce(p.is_live,false) or coalesce(p.has_logo,false) or coalesce(p.email_api_configured,false)
 or coalesce(p.payment_gateway_configured,false) or coalesce(p.whatsapp_configured,false)
 or coalesce(p.stripe_configured,false) or coalesce(p.analytics_configured,false)
 or length(trim(concat(p.notes,p.logo_url,p.test_domain,p.social_facebook,p.social_tiktok,p.social_instagram,
 p.social_youtube,p.social_x,p.social_linkedin,p.whatsapp_number)))>0 then
 blockers:=array_append(blockers,'Project notes, branding, contacts or live configuration');
 end if;
 -- Derive blockers from the live catalogue so future foreign keys also protect their rows.
 for dep in
 select ns.nspname as ns,rel.relname as tbl,src.attname as col,dst.attname as dest,
 cardinality(c.conkey) as width from pg_catalog.pg_constraint c
 join pg_catalog.pg_class rel on rel.oid=c.conrelid
 join pg_catalog.pg_namespace ns on ns.oid=rel.relnamespace
 join pg_catalog.pg_attribute src on src.attrelid=c.conrelid and src.attnum=c.conkey[1]
 join pg_catalog.pg_attribute dst on dst.attrelid=c.confrelid and dst.attnum=c.confkey[1]
 where c.contype='f' and c.confrelid='public.projects'::regclass
 loop
 if dep.width<>1 or dep.ns not in ('public','compass') or dep.dest not in ('id','code') then raise exception 'Unsupported project dependency';end if;
 if dep.dest='id' then
 execute format('select exists(select 1 from %I.%I where %I=$1)',dep.ns,dep.tbl,dep.col) into linked using p.id;
 else
 execute format('select exists(select 1 from %I.%I where %I=$1)',dep.ns,dep.tbl,dep.col) into linked using p.code;
 end if;
 if linked then blockers:=array_append(blockers,replace(dep.tbl,'_',' '));end if;
 end loop;
 if exists(select 1 from compass.identities where project=p.id) or exists(select 1 from compass.launches where project=p.id) then
 blockers:=array_append(blockers,'Linked sign-in records');end if;
 if confirmation is null or cardinality(blockers)>0 then return jsonb_build_object('deleted',false,'blockers',blockers);end if;
 insert into compass.history(actor,entity,action,previous,current_row)
 values(auth.uid(),'projects','PURGE',jsonb_build_object('project',p.id,'title',p.name,'code',p.code,'status','Trash'),
 jsonb_build_object('project',p.id,'title',p.name,'code',p.code,'status','Permanently deleted'));
 delete from public.projects where id=p.id and trashed_at is not null and not is_active;
 if not found then raise exception 'Project changed';end if;
 return jsonb_build_object('deleted',true,'blockers',blockers);
end $$;
revoke all on function public.compass_purge_empty(uuid,timestamptz,text) from public,anon;
grant execute on function public.compass_purge_empty(uuid,timestamptz,text) to authenticated;

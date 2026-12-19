-- Private storage. Only the three authenticated RPCs below are exposed.
begin;
create schema compass;
revoke all on schema compass from public, anon, authenticated;

create table compass.access (
 id uuid primary key default gen_random_uuid(),
 person uuid not null references public.profiles(id),
 project uuid references public.projects(id),
 section text not null check(section in ('Work','Correspondence','Brand','Connections','Renewals','AI briefs','*')),
 permission text not null check(permission in ('read','assigned','edit','manage')),
 unique nulls not distinct(person,project,section)
);
create table compass.entries (
 id uuid primary key default gen_random_uuid(),
 project uuid not null references public.projects(id),
 section text not null,
 kind text not null,
 title text not null check(length(trim(title)) between 1 and 200),
 body text not null check(length(body)<=20000),
 reference text not null check(length(reference)<=500),
 topic text not null check(length(topic)<=120),
 status text not null check(status in ('To do','In progress','Blocked','Review','Done')),
 assignee uuid references public.profiles(id),
 due date,
 revision integer not null default 1,
 actor uuid not null,
 changed timestamptz not null default now()
);
create index on compass.entries(project,section,changed desc);
create index on compass.entries(assignee,due);
create table compass.history(
 seq bigint generated always as identity primary key,
 actor uuid not null, happened timestamptz not null default now(),
 entity text not null, action text not null, previous jsonb, current_row jsonb
);
create index on compass.history(happened desc);
create function compass.record_change() returns trigger language plpgsql set search_path='' as $$
begin
 insert into compass.history(actor,entity,action,previous,current_row)
 values(auth.uid(),tg_table_name,tg_op,to_jsonb(old),to_jsonb(new));
 return null;
end $$;
create trigger log_entries after insert or update or delete on compass.entries for each row execute function compass.record_change();
create trigger log_access after insert or update or delete on compass.access for each row execute function compass.record_change();
create table compass.sources (
 id uuid primary key, title text not null check(length(title) between 1 and 250),
 workspace text not null check(length(workspace) between 1 and 200),
 project uuid not null references public.projects(id)
);
create trigger log_sources after insert or update or delete on compass.sources for each row execute function compass.record_change();
create function public.compass_link(source_id uuid,source_title text,workspace_name text,project_id uuid,prior_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true or (auth.jwt()->>'aal') is distinct from 'aal2'
 then raise exception 'Administrator MFA required'; end if;
 if prior_id is null then
 insert into compass.sources values(source_id,source_title,workspace_name,project_id);
 elsif project_id is null then
 delete from compass.sources where id=source_id and project=prior_id;
 else
 update compass.sources set project=project_id where id=source_id and project=prior_id;
 end if;
 if not found then raise exception 'Mapping changed. Refresh and review.'; end if;
end $$;
revoke execute on function public.compass_link(uuid,text,text,uuid,uuid) from public,anon;
grant execute on function public.compass_link(uuid,text,text,uuid,uuid) to authenticated;

create function compass.level_for(who uuid,p uuid,s text) returns int language sql stable set search_path='' as $$
 select case when public.has_role(who,'admin') then 4 else coalesce(max(case permission
 when 'read' then 1 when 'assigned' then 2 when 'edit' then 3 when 'manage' then 4 end),0) end
 from compass.access where person=who and (project is null or project=p) and section in ('*',s)
$$;

create function public.compass_grant(person_id uuid,project_id uuid,area text,mode text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true or
 (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Administrator MFA required'; end if;
 if mode='remove' then
 delete from compass.access where person=person_id and project is not distinct from project_id and section=area;
 else
 insert into compass.access(person,project,section,permission) values(person_id,project_id,area,mode)
 on conflict(person,project,section) do update set permission=excluded.permission;
 end if;
end $$;

create function public.compass_save(item jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); p uuid:=(item->>'project')::uuid; k text:=item->>'kind';
 a uuid:=nullif(item->>'assignee','')::uuid; i uuid:=(item->>'id')::uuid;
 s text; lvl int; prior compass.entries; state text:=item->>'status';
begin
 if u is null then raise exception 'Sign in required'; end if;
 s:=case when k in ('Task','Issue','Note','Message','Action') then 'Work'
 when k in ('Inbound record','Outbound record','Email draft','Email template') then 'Correspondence'
 when k in ('Logo','Slogan','Brand guide','Content brief') then 'Brand'
 when k='Integration' then 'Connections' when k='Renewal' then 'Renewals'
 when k='AI request' then 'AI briefs' end;
 if s is null then raise exception 'Unknown type'; end if;
 lvl:=compass.level_for(u,p,s);
 if lvl<2 then raise exception 'Read only'; end if;
 if i is not null then
 select * into prior from compass.entries where id=i and project=p and kind=k for update;
 if not found or prior.revision is distinct from (item->>'revision')::int or
 (lvl=2 and prior.assignee is distinct from u) then raise exception 'Unavailable or changed. Refresh the file.'; end if;
 if lvl<4 and (prior.assignee is distinct from a or prior.status='Done' or prior.due is distinct from (item->>'due')::date)
 then raise exception 'Manager required'; end if;
 if k in ('Message','Inbound record','Outbound record') then raise exception 'Append a correction instead'; end if;
 elsif lvl<3 or (lvl<4 and a is not null and a<>u) then raise exception 'Cannot create or delegate'; end if;
 if a is not null and compass.level_for(a,p,s)<2 then raise exception 'Give the assignee edit access in this section first'; end if;
 if state='Done' and lvl<4 and k not in ('Message','Note') then raise exception 'Submit for manager review'; end if;
 if state='Blocked' and coalesce(trim(item->>'body'),'')='' then raise exception 'Describe the blocker'; end if;
 if state='Done' and k='Integration' and coalesce(trim(item->>'reference'),'')='' then raise exception 'Record verification evidence'; end if;
 if k='Renewal' and item->>'due' is null then raise exception 'Renewal date required'; end if;
 if i is null then
 insert into compass.entries(project,section,kind,title,body,reference,topic,status,assignee,due,actor)
 values(p,s,k,item->>'title',item->>'body',item->>'reference',item->>'topic',state,a,(item->>'due')::date,u) returning id into i;
 else
 update compass.entries set title=item->>'title',body=item->>'body',reference=item->>'reference',topic=item->>'topic',
 status=state,assignee=a,due=(item->>'due')::date,actor=u,changed=now(),revision=revision+1 where id=i;
 end if;
 return i;
end $$;

create function public.compass_desk() returns jsonb language sql stable security definer set search_path='' as $$
 with me as (select auth.uid() uid,public.has_role(auth.uid(),'admin') admin),
 visible as materialized (
 select p.id,p.name,p.code,p.territory,jsonb_object_agg(s,l) rights
 from public.projects p cross join me cross join unnest(array['Work','Brand','Correspondence','Connections','Renewals','AI briefs']) s
 cross join lateral (select compass.level_for(me.uid,p.id,s) l) rights
 where me.uid is not null and l>0 group by p.id
 ), items as materialized (
 select e.* from compass.entries e join visible v on e.project=v.id cross join me
 where (v.rights->>e.section)::int>=3 or ((v.rights->>e.section)::int=1)
 or ((v.rights->>e.section)::int=2 and e.assignee=me.uid)
 )
 select jsonb_build_object('admin',admin,'mfa',coalesce(auth.jwt()->>'aal'='aal2',false),
 'projects',coalesce((select jsonb_agg(v order by name) from visible v),'[]'),
 'entries',coalesce((select jsonb_agg(e order by changed desc) from items e),'[]'),
 'sources',case when admin then coalesce((select jsonb_agg(src) from compass.sources src),'[]') else '[]'::jsonb end,
 'existing',case when admin then coalesce((select jsonb_agg(r order by due nulls last) from (
 select project_id project,id::text id,'Domain' kind,domain_name title,status::text state,renew_date due,registrar detail from public.domains
 union all select project_id,id::text,'API',name,status::text,null,vendor from public.project_apis
 union all select project_id,id::text,'Case',title,status,due_date,case_reference from public.operational_cases
 union all select project_id,id::text,'QA',title,status,null,severity from public.qa_issues
 union all select project_id,id::text,'Lifecycle',title,status,due_date,workstream from public.project_lifecycle_items where archived_at is null
 union all select project_id,project_id::text,'Brand',brand_name,primary_territory,null,slogan from public.project_profiles where archived_at is null
 union all select project_id,i.id::text,'Integration',c.name,case when i.is_live then 'Live flag' when i.is_configured then 'Configured' when i.is_required then 'Required' else 'Optional' end,null,c.vendor
 from public.project_integrations i join public.integrations c on c.id=i.integration_id
 union all select project_id,id::text,'Task',title,status::text,due_date,assigned_to::text from public.tasks
 union all select p.id,t.id::text,'Operations',t.title,t.status::text,t.due_date,t.owner from public.operating_tasks t join public.projects p on p.code=t.project_code
 ) r join visible v on v.id=r.project),'[]') else '[]'::jsonb end,
 'people',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',coalesce(p.display_name,p.id::text),'email',case when admin then au.email end))
 from public.profiles p join auth.users au on au.id=p.id where admin or p.id=me.uid or p.id in(select actor from items union select assignee from items)),'[]'),
 'grants',case when admin then coalesce((select jsonb_agg(a) from compass.access a),'[]') else '[]'::jsonb end,
 'history',case when admin then coalesce((select jsonb_agg(h order by seq desc) from
 (select seq,actor,happened,entity,action,coalesce(current_row,previous)->>'project' project,
 coalesce(current_row,previous)->>'title' title,previous->>'status' before,current_row->>'status' after,
 previous->>'assignee' old_owner,current_row->>'assignee' new_owner,
 coalesce(current_row,previous)->>'person' person,coalesce(current_row,previous)->>'section' section,
 previous->>'permission' old_permission,current_row->>'permission' new_permission
 from compass.history order by seq desc limit 500) h),'[]') else '[]'::jsonb end)
 from me where uid is not null
$$;
revoke all on all tables in schema compass from public, anon, authenticated;
revoke all on all functions in schema compass from public, anon, authenticated;
revoke execute on function public.compass_desk(),public.compass_save(jsonb),public.compass_grant(uuid,uuid,text,text) from public,anon;
grant execute on function public.compass_desk(),public.compass_save(jsonb),public.compass_grant(uuid,uuid,text,text) to authenticated;
-- Transactional checklist. Repeated requests skip existing topics per project.
create function public.compass_pack(items jsonb) returns int language plpgsql security definer set search_path='' as $$
declare x jsonb; p uuid; n int:=0;
begin
 if jsonb_typeof(items)<>'array' or jsonb_array_length(items) not between 1 and 500 then raise exception 'Choose 1 to 500 checks'; end if;
 for x in select value from jsonb_array_elements(items) order by value->>'project',value->>'topic' loop
  p:=(x->>'project')::uuid;
  if auth.uid() is null or compass.level_for(auth.uid(),p,'Work')<>4 or
     x->>'kind' is distinct from 'Task' or x ? 'id' or x->>'status' is distinct from 'To do' or
     coalesce(trim(x->>'topic'),'')='' then raise exception 'Manager and named tasks required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p::text||(x->>'topic'),0));
  if not exists(select 1 from compass.entries where project=p and kind='Task' and topic=x->>'topic') then
   perform public.compass_save(x);
   n:=n+1;
  end if;
 end loop;
 return n;
end $$;
revoke execute on function public.compass_pack(jsonb) from public,anon;
grant execute on function public.compass_pack(jsonb) to authenticated;
commit;

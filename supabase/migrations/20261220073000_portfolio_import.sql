begin;
create table compass.imports(
 id uuid primary key default gen_random_uuid(), source text unique not null,
 project uuid unique not null references public.projects(id), actor uuid not null,
 approval text not null, manifest jsonb not null, created timestamptz default now());
create table compass.import_items(
 batch uuid references compass.imports(id), external_id text primary key,
 entry uuid unique not null references compass.entries(id));
create table compass.prerequisites(
 task uuid references compass.entries(id), required uuid references compass.entries(id),
 primary key(task,required),check(task<>required));
create index prerequisite_reverse on compass.prerequisites(required);
revoke all on compass.imports,compass.import_items,compass.prerequisites from public,anon,authenticated;

create function compass.check_dependencies() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from compass.import_items where entry=old.id) then
 if new.topic<>old.topic then raise exception 'Keep the import reference'; end if;
 if new.status<>old.status then
 perform pg_advisory_xact_lock(hashtextextended(old.project::text,73));
 if new.status in ('In progress','Review','Done') and exists(
 select from compass.prerequisites d join compass.entries e on e.id=d.required where d.task=old.id and e.status<>'Done')
 then raise exception 'Complete prerequisites first';end if;
 if old.status='Done' and exists(select from compass.prerequisites d join compass.entries e on e.id=d.task where d.required=old.id and e.status in ('In progress','Review','Done'))
 then raise exception 'Reopen dependent tasks first';end if;
 end if;
 end if;
 return new;
end $$;
revoke execute on function compass.check_dependencies() from public,anon,authenticated;
create trigger check_dependencies before update on compass.entries for each row execute function compass.check_dependencies();

create function public.compass_import(target uuid, expected_code text, expected_name text, expected_territory text, plan jsonb, operation text, approval_ref text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); src text:=plan->>'source'; rowdata jsonb; k text; dep text;
 seen text[]:='{}'; edges int:=0; b compass.imports; item uuid; n int; existing int;
begin
 if u is null or public.has_role(u,'admin') is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Administrator MFA required';end if;
 if coalesce(operation,'') not in ('preview','apply','rollback') or coalesce(src,'') !~ '^[A-Z0-9]{2,32}$'
 or plan->>'format' is distinct from 'compass-1' or plan->>'identity' is distinct from 'Source identity verified'
 or jsonb_typeof(plan->'tasks') is distinct from 'array' or jsonb_array_length(plan->'tasks') not between 1 and 100
 or octet_length(plan::text)>1000000 then raise exception 'Invalid or unverified plan';end if;
 if operation<>'preview' and coalesce(length(trim(approval_ref)),0) not between 5 and 160 then raise exception 'Approval reference required';end if;
 perform pg_advisory_xact_lock(hashtextextended(src,72));
 perform pg_advisory_xact_lock(hashtextextended(target::text,73));
 perform from public.projects where id=target and is_active and code=expected_code and name=expected_name and territory is not distinct from expected_territory for update;
 if not found then raise exception 'Target changed or inactive';end if;
 select * into b from compass.imports where source=src or project=target limit 1;
 if found and (b.project<>target or b.manifest<>plan) then raise exception 'Conflicting project or changed plan';end if;
 for rowdata in select value from jsonb_array_elements(plan->'tasks') loop
 k:=rowdata->>'id';
 if coalesce(k,'') !~ ('^'||src||'-[A-Z0-9-]{2,40}$') or k=any(seen)
 or coalesce(length(trim(rowdata->>'title')),0) not between 1 and 200
 or coalesce(length(trim(rowdata->>'brief')),0) not between 1 and 18000
 or coalesce(rowdata->>'priority','') not in ('P0','P1','P2')
 or jsonb_typeof(rowdata->'requires') is distinct from 'array'
 or position('[Compass task]' in (rowdata->>'brief'))>0 then raise exception 'Invalid task or duplicate ID';end if;
 for dep in select jsonb_array_elements_text(rowdata->'requires') loop
 if dep is null or not dep=any(seen) then raise exception 'Missing or unordered dependency';end if;
 edges:=edges+1;
 end loop;
 if (select count(distinct value) from jsonb_array_elements_text(rowdata->'requires'))<>jsonb_array_length(rowdata->'requires') then raise exception 'Duplicate dependency';end if;
 seen:=array_append(seen,k);
 end loop;
 n:=cardinality(seen);
 if b.id is null then
 if operation='rollback' then raise exception 'No matching batch';end if;
 if exists(select from compass.entries e join jsonb_array_elements(plan->'tasks') t on lower(trim(e.title))=lower(trim(t->>'title')) or e.topic='PA '||(t->>'id') where e.project=target and e.kind='Task')
 or exists(select from public.tasks e join jsonb_array_elements(plan->'tasks') t on lower(trim(e.title))=lower(trim(t->>'title')) where e.project_id=target)
 or exists(select from public.operating_tasks e join jsonb_array_elements(plan->'tasks') t on lower(trim(e.title))=lower(trim(t->>'title')) where e.project_code=expected_code)
 then raise exception 'Existing work needs reconciliation';end if;
 if operation='apply' then
 insert into compass.imports(source,project,actor,approval,manifest) values(src,target,u,trim(approval_ref),plan) returning * into b;
 for rowdata in select value from jsonb_array_elements(plan->'tasks') loop
 item:=public.compass_save(jsonb_build_object('project',target,'kind','Task','topic','PA '||(rowdata->>'id'),'title',rowdata->>'title','reference','','status','To do',
 'body',(rowdata->>'brief')||chr(10)||'Requires: '||coalesce((select string_agg(value,', ') from jsonb_array_elements_text(rowdata->'requires')),'None')||chr(10)||chr(10)||'[Compass task] '||
 jsonb_build_object('priority',case rowdata->>'priority' when 'P0' then 'Critical' when 'P1' then 'High' else 'Normal' end,'waiting','','minutes',0,'depends','','repeat','None')::text));
 insert into compass.import_items values(b.id,rowdata->>'id',item);
 insert into compass.prerequisites select item,i.entry from compass.import_items i where i.batch=b.id and (rowdata->'requires') ? i.external_id;
 end loop;
 end if;
 existing:=0;
 else
 existing:=n;
 if operation='rollback' then
 perform from compass.entries e join compass.import_items i on i.entry=e.id where i.batch=b.id for update of e;
 if exists(select from compass.import_items i join compass.entries e on e.id=i.entry where i.batch=b.id and (e.revision<>1 or e.assignee is not null or e.status<>'To do' or exists(select from compass.documents where entry=e.id))) then raise exception 'Batch has activity';end if;
 delete from compass.prerequisites where task in(select entry from compass.import_items where batch=b.id);
 with removed as (delete from compass.import_items where batch=b.id returning entry) delete from compass.entries where id in(select entry from removed);
 delete from compass.imports where id=b.id;
 end if;
 end if;
 if operation='rollback' or (operation='apply' and existing=0) then
 insert into compass.history(actor,entity,action,current_row) values(u,'portfolio',operation,jsonb_build_object('project',target,'title',src||' · '||n||' tasks','batch',b.id,'approval',trim(approval_ref)));
 end if;
 return jsonb_build_object('batch',b.id,'new_count',n-existing,'existing',existing,'edges',edges,'operation',operation);
end $$;
revoke execute on function public.compass_import(uuid,text,text,text,jsonb,text,text) from public,anon;
grant execute on function public.compass_import(uuid,text,text,text,jsonb,text,text) to authenticated;
commit;

-- Private by default. Browser roles get RPC execution only.
create table compass.asset_access (
 person uuid references compass.staff(person) not null,
 project uuid references public.projects(id),
 area text not null check(area in ('*','Domain','Hosting','Email','Repository','Social','Provider','Brand','Certificate','Subscription','App','Trademark')),
 mode text not null check(mode in ('hidden','read','assigned','edit','review')),
 unique nulls not distinct(person,project,area)
);
create table compass.assets (
 id uuid primary key default gen_random_uuid(),
 project uuid references public.projects(id),
 area text not null check(area in ('Account','Domain','Hosting','Email','Repository','Social','Provider','Brand','Certificate','Subscription','App','Trademark')),
 name text not null check(length(trim(name)) between 1 and 200),
 details jsonb not null default '{}',
 account_id uuid references compass.assets(id),
 assignee uuid references public.profiles(id),
 due date,
 state text not null default 'Draft' check(state in ('Draft','Review','Approved','Archived')),
 revision int not null default 1,
 actor uuid,
 changed timestamptz not null default now(),
 check((area='Account')=(project is null)),
 check(area<>'Account' or account_id is null)
);
create unique index asset_names on compass.assets(project,area,lower(trim(name))) nulls not distinct where state<>'Archived';
create index asset_accounts on compass.assets(account_id);
create table compass.asset_files(
 id uuid primary key default gen_random_uuid(),asset uuid not null references compass.assets(id),
 filename text not null,payload bytea not null check(octet_length(payload) between 1 and 2097152),
 actor uuid not null,created timestamptz not null default now()
);
create index asset_attachments on compass.asset_files(asset);
create table compass.asset_log (
 seq bigint generated always as identity primary key,
 asset uuid,actor uuid,action text not null,previous jsonb,current_row jsonb,
 happened timestamptz not null default now()
);
alter table compass.assets enable row level security;
alter table compass.asset_access enable row level security;
alter table compass.asset_files enable row level security;
alter table compass.asset_log enable row level security;
revoke all on compass.assets,compass.asset_access,compass.asset_files,compass.asset_log from public,anon,authenticated;
--> statement-breakpoint
create function compass.record_asset() returns trigger language plpgsql set search_path='' as $$
begin
 insert into compass.asset_log(asset,actor,action,previous,current_row)
 values((coalesce(to_jsonb(new),to_jsonb(old))->>'id')::uuid,auth.uid(),tg_table_name||' '||tg_op,to_jsonb(old),to_jsonb(new));
 return coalesce(new,old);
end $$;
create trigger asset_history after insert or update on compass.assets for each row execute function compass.record_asset();
create trigger asset_permissions after insert or update or delete on compass.asset_access for each row execute function compass.record_asset();
-- Precedence: project and category, project default, global category, global default.
create function compass.asset_mode(p uuid,a text) returns text language sql stable set search_path='' as $$
 select case when public.has_role(auth.uid(),'admin') then
 case when auth.jwt()->>'aal'='aal2' then 'admin' when a<>'Account' then 'read' else 'hidden' end
 when a='Account' then 'hidden'
 else coalesce((select mode from compass.asset_access where person=auth.uid() and (project=p or project is null) and area in (a,'*')
 order by (project is not null) desc,(area<>'*') desc limit 1),'hidden') end
$$;
revoke all on function compass.asset_mode(uuid,text),compass.record_asset() from public,anon,authenticated;
--> statement-breakpoint
create function public.compass_assets(op text,item jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); boss boolean:=coalesce(public.has_role(auth.uid(),'admin') and auth.jwt()->>'aal'='aal2',false);
 r compass.assets; p uuid:=(item->>'project')::uuid; a text:=item->>'area'; who uuid:=(item->>'person')::uuid;
 perm text; result jsonb; fields jsonb:=coalesce(item->'details','{}'); state_next text:=item->>'state';
 file_row compass.asset_files; bytes bytea; fname text:=item->>'filename'; field record;
begin
 if u is null then raise exception 'Sign in required';end if;
 if op='list' then
 with scope as materialized (
 select pr.id,pr.name,pr.code,k,compass.asset_mode(pr.id,k) mode from public.projects pr
 cross join unnest(array['Domain','Hosting','Email','Repository','Social','Provider','Brand','Certificate','Subscription','App','Trademark']) k where pr.is_active
 ), visible as (
 select x.* from compass.assets x left join scope s on s.id=x.project and s.k=x.area
 where (x.project is null and boss) or (s.mode<>'hidden' and (boss or x.state<>'Archived') and (s.mode<>'assigned' or x.assignee=u))
 )
 select jsonb_build_object('admin',boss,
 'projects',coalesce((select jsonb_agg(z order by z.name) from (select id,name,code,jsonb_object_agg(k,mode) rights from scope where mode<>'hidden' group by id,name,code) z),'[]'),
 'items',coalesce((select jsonb_agg((case when boss then to_jsonb(v) else to_jsonb(v)-'account_id'-'actor'-'assignee' end)
 ||jsonb_build_object('mine',coalesce(v.assignee=u,false),'files',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'filename',f.filename,'created',f.created) order by created desc) from compass.asset_files f where f.asset=v.id),'[]')) order by v.due nulls last,v.name) from visible v),'[]'),
 'grants',case when boss then coalesce((select jsonb_agg(g) from compass.asset_access g),'[]') else '[]'::jsonb end,
 'staff',case when boss then coalesce((select jsonb_agg(person) from compass.staff),'[]') else '[]'::jsonb end) into result;
 return result;
 elsif op='grant' then
 if not boss then raise exception 'Administrator MFA required';end if;
 if not exists(select 1 from compass.staff where person=who) then raise exception 'Choose restricted staff';end if;
 if item->>'mode'='remove' then delete from compass.asset_access where person=who and project is not distinct from p and area=a;
 else insert into compass.asset_access values(who,p,a,item->>'mode') on conflict(person,project,area) do update set mode=excluded.mode;
 end if;return 'true'::jsonb;
 elsif op='history' then
 if not boss then raise exception 'Administrator MFA required';end if;
 return coalesce((select jsonb_agg(t) from (select * from compass.asset_log where asset is not distinct from (item->>'id')::uuid and seq<coalesce((item->>'before')::bigint,9223372036854775807) order by seq desc limit 40)t),'[]');
 end if;
 if item->>'id' is not null then
 select * into r from compass.assets where id=(item->>'id')::uuid for update;
 if not found then raise exception 'Unavailable';end if;
 p:=r.project;a:=r.area;
 end if;
 perm:=compass.asset_mode(p,a);
 if perm is null or perm='hidden' or (perm='assigned' and r.assignee is distinct from u)
 or (r.state='Archived' and not boss) or (a<>'Account' and not exists(select 1 from public.projects where id=p and is_active))
 then raise exception 'Unavailable';end if;
 if op='download' then
 select * into strict file_row from compass.asset_files where asset=r.id and id=(item->>'file')::uuid;
 insert into compass.asset_log(asset,actor,action,current_row) values(r.id,u,'Download',jsonb_build_object('file',file_row.filename));
 return to_jsonb(encode(file_row.payload,'base64'));
 end if;
 if perm='read' or (r.state='Archived' and not boss) then raise exception 'Read only';end if;
 if r.id is not null and r.revision is distinct from (item->>'revision')::int then raise exception 'Refresh before saving';end if;
 if op='upload' then
 if r.id is null or r.state<>'Draft' or perm='review' or coalesce(fname,'') !~ '^[A-Za-z0-9_ -]{1,100}[.](pdf|png|jpg)$' or length(item->>'data')>2796204 then raise exception 'Check file or state';end if;
 bytes:=decode(item->>'data','base64');
 if not ((right(fname,4)='.pdf' and substring(bytes,1,5)=decode('255044462d','hex')) or (right(fname,4)='.png' and substring(bytes,1,8)=decode('89504e470d0a1a0a','hex')) or (right(fname,4)='.jpg' and substring(bytes,1,3)=decode('ffd8ff','hex'))) then raise exception 'Invalid file';end if;
 insert into compass.asset_files(asset,actor,filename,payload) values(r.id,u,fname,bytes);
 insert into compass.asset_log(asset,actor,action,current_row) values(r.id,u,'Upload',jsonb_build_object('file',fname));
 update compass.assets set revision=revision+1,actor=u,changed=now() where id=r.id;
 return 'true'::jsonb;
 elsif op='approve' then
 if perm not in ('admin','review') or r.state is distinct from 'Review' or (not boss and r.actor=u) then raise exception 'Review required';end if;
 update compass.assets set state='Approved',revision=revision+1,actor=u,changed=now() where id=r.id;
 return 'true'::jsonb;
 elsif op='archive' then
 if not boss or r.id is null or exists(select 1 from compass.assets where account_id=r.id and state<>'Archived') then raise exception 'Check access or linked assets';end if;
 update compass.assets set state='Archived',revision=revision+1,actor=u,changed=now() where id=r.id;
 return 'true'::jsonb;
 elsif op is distinct from 'save' or perm='review' or state_next not in ('Draft','Review') or (not boss and r.state in ('Approved','Review')) then raise exception 'Read only';end if;
 if jsonb_typeof(fields)<>'object' or length(fields::text)>10000 or (a<>'Account' and fields ?| array['login','vault','holder','portal','payment']) then raise exception 'Invalid fields';end if;
 for field in select key,value from jsonb_each(fields) loop
 if field.key not in ('provider','holderName','holder','login','portal','vault','payment','dns','purchased','renewal','price','billing','responsible','kind','environment','region','plan','url','repository','branch','database','backup','lastBackup','domain','purpose','imap','smtp','forwarding','delegate','storage','signature','spf','dkim','dmarc','sent','received','evidence','notes','verified','start','source','ssl','status')
 or jsonb_typeof(field.value)<>'string' or length(fields->>field.key)>1500 then raise exception 'Invalid field';end if;
 if field.key in ('portal','url','repository','evidence') and fields->>field.key <>'' and fields->>field.key !~ '^https://[A-Za-z0-9.-]+(/[A-Za-z0-9_./%~-]*)?$' then raise exception 'Use a clean HTTPS link';end if;
 end loop;
 if (fields::text||' '||(item->>'name')) ~* '(password|api[_ -]?key|secret|token|bearer|private key|recovery code|sk_live|sk_test|ghp_|AKIA[A-Z0-9]{16}|[0-9]{13,19})' then raise exception 'Remove sensitive values';end if;
 if (fields ? 'price' and fields->>'price'<>'' and fields->>'price' !~ '^[0-9]{1,9}([.][0-9]{1,2})?$') or (fields ? 'payment' and fields->>'payment'<>'' and fields->>'payment' !~ '^[0-9]{4}$') then raise exception 'Check amount or card suffix';end if;
 if a='Domain' and lower(item->>'name') !~ '^[a-z0-9][a-z0-9.-]*[.][a-z]{2,}$' or a='Email' and item->>'name' !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' then raise exception 'Check domain or mailbox';end if;
 if boss then
 r.account_id:=(item->>'account_id')::uuid;r.assignee:=(item->>'assignee')::uuid;
 if r.account_id is not null then perform 1 from compass.assets where id=r.account_id and area='Account' and state<>'Archived' for update;if not found then raise exception 'Select active account';end if;end if;
 elsif r.id is null then r.assignee:=u;
 end if;
 if r.id is null then
 insert into compass.assets(project,area,name,details,account_id,assignee,due,state,actor) values(p,a,trim(item->>'name'),fields,r.account_id,r.assignee,(item->>'due')::date,state_next,u) returning id into r.id;
 else
 update compass.assets set name=trim(item->>'name'),details=fields,account_id=r.account_id,assignee=r.assignee,due=(item->>'due')::date,state=state_next,actor=u,revision=revision+1,changed=now() where id=r.id;
 end if;
 return to_jsonb(r.id);
end $$;
revoke all on function public.compass_assets(text,jsonb) from public,anon;
grant execute on function public.compass_assets(text,jsonb) to authenticated;
--> statement-breakpoint
-- Keep original registers intact. One-time drafts, with provenance and no approval.
insert into compass.assets(project,area,name,due,details)
select p.id,'Domain',lower(trim(d.domain_name)),d.renew_date,jsonb_strip_nulls(jsonb_build_object('source','Domain register '||d.id,'provider',d.registrar,'purchased',d.purchase_date::text,'price',d.annual_cost_gbp::text,'billing','Annual','renewal',case when d.auto_renew then 'Automatic' when not d.auto_renew then 'Manual' end))
from public.domains d join public.projects p on p.id=d.project_id and p.is_active
where length(trim(d.domain_name)) between 1 and 200 on conflict do nothing;
insert into compass.assets(project,area,name,details)
select p.id,'Hosting',left(h.provider||' · '||coalesce(h.environment::text,'Hosting')||' · '||left(h.id::text,8),200),jsonb_strip_nulls(jsonb_build_object('source','Hosting register '||h.id,'provider',h.provider,'kind',h.hosting_type::text,'environment',h.environment::text,'region',h.region,'start',h.start_date::text,'price',coalesce(h.monthly_cost_gbp,h.annual_cost_gbp)::text,'billing',case when h.monthly_cost_gbp is not null then 'Monthly' else 'Annual' end))
from public.hosting h join public.projects p on p.id=h.project_id and p.is_active where h.provider is not null on conflict do nothing;
insert into compass.assets(project,area,name,details)
select p.id,'Provider',left('Mail service · '||e.provider||' · '||coalesce(e.primary_domain,left(e.id::text,8)),200),jsonb_strip_nulls(jsonb_build_object('source','Email register '||e.id,'provider',e.provider,'domain',e.primary_domain,'kind','Email service','price',coalesce(e.monthly_cost_gbp,e.annual_cost_gbp)::text,'billing',case when e.monthly_cost_gbp is not null then 'Monthly' else 'Annual' end))
from public.email_services e join public.projects p on p.id=e.project_id and p.is_active where e.provider is not null on conflict do nothing;
-- Use only the reviewed lines still present on their original UUID.
with reviewed as (
 select distinct p.id,p.code,line from public.projects p join public.operations_audit_log l on l.row_id=p.id::text and l.table_name='projects'
 cross join lateral regexp_split_to_table(l.new_data->>'notes',E'\n') line
 where p.is_active and l.new_data->>'source'='Portfolio source review 2026-12-20' and position(line in p.notes)>0
), candidates as (
 select id,'Repository' area,substring(line from 'https://github.com/asaffilate01-ship-it/[A-Za-z0-9_.-]+$') label from reviewed where line ~ '^(GitHub — |Repository: )'
 union all select id,'Domain',lower(substring(line from 'https://([a-zA-Z0-9.-]+[.][a-z]{2,})/')) from reviewed where line ~ '^(https://[a-zA-Z0-9.-]+/  [(]|Website in the release source: https://|Website — https://)'
 union all select id,'Email',lower(substring(line from '([a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+[.][a-z]{2,})')) from reviewed where line ~ '^([a-zA-Z0-9._+-]+@[^ ]+  [(]|(General enquiries|Privacy|Legal) — )'
)
insert into compass.assets(project,area,name,details)
select id,area,label,jsonb_build_object('source','Source review 20 Dec 2026 · ownership and live service unverified') || case when area='Repository' then jsonb_build_object('url',label) else '{}'::jsonb end
from candidates where length(label) between 3 and 200 on conflict do nothing;
insert into compass.assets(project,area,name,details)
select e.project_id,'Brand','Source logo',jsonb_build_object('url',e.file_url,'source',e.checksum,'kind','Logo')
from public.evidence_register e join public.projects p on p.id=e.project_id and p.is_active
where e.category='Brand' and e.checksum ~ '^git-blob:[0-9a-f]{40}$' and e.file_url ~ '^https://github.com/asaffilate01-ship-it/[a-zA-Z0-9_.-]+/blob/[0-9a-f]{40}/[a-zA-Z0-9_./-]+$'
on conflict do nothing;

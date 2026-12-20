begin;
alter table compass.dispatch drop constraint dispatch_provider_check;
alter table compass.dispatch add constraint dispatch_provider_check check(provider in ('Resend','SMS','WhatsApp','Facebook','OpenAI','Claude','Runway','GitHub','Render','Lovable','MCP'));
create or replace function public.compass_approve(entry_id uuid,version int,tool text,destination text) returns uuid
language plpgsql security definer set search_path='' as $$
declare e compass.entries; result uuid;
begin
 if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Administrator MFA required';end if;
 select * into e from compass.entries where id=entry_id for update;
 if not found or e.revision is distinct from version or e.status<>'Review' or trim(e.body)='' or
 not exists(select 1 from public.projects where id=e.project and is_active) then raise exception 'Review a current active draft first';end if;
 if tool='Resend' then
  if e.kind<>'Email draft' or destination is null or destination !~ '^[^[:space:],;<>@]+@[^[:space:],;<>@]+[.][^[:space:],;<>@]+$' or length(destination)>254 or e.title ~ '[[:cntrl:]]' then raise exception 'One valid recipient and subject required';end if;
 elsif tool in ('SMS','WhatsApp') then
  if e.kind<>'Email draft' or coalesce(destination,'') !~ '^[+][1-9][0-9]{7,14}$' or length(e.body)>1600 then raise exception 'Check number and message';end if;
 elsif tool='Facebook' then
  if e.kind<>'Content brief' or coalesce(destination,'') !~ '^[0-9]{5,30}$' then raise exception 'Page and post required';end if;
 elsif e.kind<>'AI request' or destination is not null then raise exception 'Check request type';
 end if;
 insert into compass.dispatch(project,entry,revision,provider,recipient,approver)
 values(e.project,e.id,e.revision,tool,destination,auth.uid()) returning id into result;
 return result;
end $$;
create or replace function public.compass_take(p uuid,enabled text[]) returns jsonb language plpgsql security definer set search_path='' as $$
declare j compass.dispatch;
begin
 update compass.dispatch set state='uncertain' where project=p and state='processing' and started<now()-interval '20 minutes';
 update compass.dispatch set state='cancelled' where project=p and state='queued' and (not public.has_role(approver,'admin') or approved<now()-interval '24 hours');
 select * into j from compass.dispatch where project=p and state='queued' and exists(select 1 from public.projects where id=p and is_active) and provider=any(enabled) and public.has_role(approver,'admin') order by approved limit 1 for update skip locked;
 if not found then return null;end if;
 update compass.dispatch set state='processing',started=now() where id=j.id;
 return (select jsonb_build_object('id',j.id,'provider',j.provider,'recipient',j.recipient,'title',title,'body',body) from compass.entries where id=j.entry and project=p and revision=j.revision);
end $$;
create or replace function public.compass_finish(job uuid,p uuid,ok boolean,result text,proof text) returns void language plpgsql security definer set search_path='' as $$
declare j compass.dispatch; e compass.entries;
begin
 select * into j from compass.dispatch where id=job and project=p and state='processing' for update;
 if not found then raise exception 'Unknown or closed job';end if;
 select * into strict e from compass.entries where id=j.entry and project=p;
 if ok is not true or nullif(trim(proof),'') is null then update compass.dispatch set state='uncertain' where id=j.id;return;end if;
 update compass.entries set status='Done',revision=revision+1,changed=now(),actor=j.approver where id=j.entry;
 update compass.dispatch set state='accepted',receipt=left(proof,500) where id=j.id;
 insert into compass.entries(project,section,kind,title,topic,body,reference,status,assignee,actor)
 values(p,e.section,case when j.provider in ('Resend','SMS','WhatsApp','Facebook') then 'Outbound record' else 'AI request' end,
 left(j.provider||' · '||e.title,200),e.topic,left(case when j.provider in ('Resend','SMS','WhatsApp','Facebook') then 'To '||j.recipient||chr(10)||e.body else result end,20000),
 left(proof,500),case when j.provider in ('Resend','SMS','WhatsApp','Facebook') then 'Done' else 'In progress' end,j.approver,j.approver);
end $$;
create table compass.channel_receipts(sid text primary key, project uuid not null references public.projects(id));
revoke all on compass.channel_receipts from public,anon,authenticated;
create function public.compass_incoming(p uuid,owner_id uuid,channel text,sid text,sender text,message text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if public.has_role(owner_id,'admin') is not true or not exists(select 1 from public.projects where id=p and is_active)
 or coalesce(channel,'') not in ('SMS','WhatsApp') or coalesce(sid,'') !~ '^(SM|MM)[a-fA-F0-9]{32}$'
 or coalesce(sender,'') !~ '^[+][1-9][0-9]{7,14}$' then raise exception 'Invalid channel';end if;
 insert into compass.channel_receipts values(sid,p) on conflict do nothing;
 if not found then
 if not exists(select 1 from compass.channel_receipts c where c.sid=$4 and c.project=p) then raise exception 'Check channel ownership';end if;
 return false;end if;
 insert into compass.entries(project,section,kind,title,topic,body,reference,status,actor)
 values(p,'Correspondence','Inbound record',channel||' from '||sender,channel||' '||sender,left(coalesce(nullif(message,''),'Check media at provider'),20000),sid,'To do',owner_id);
 return true;
end $$;
revoke execute on function public.compass_incoming(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.compass_incoming(uuid,uuid,text,text,text,text) to service_role;

create table compass.documents(
 entry uuid references compass.entries(id), version int, filename text not null,
 payload bytea not null check(octet_length(payload) between 1 and 2097152),
 author uuid not null, created timestamptz default now(), primary key(entry,version));
revoke all on compass.documents from public,anon,authenticated;
create function public.compass_documents(entry_id uuid,download_version int default null,filename text default null,encoded text default null,expected int default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e compass.entries; lvl int; latest int; bytes bytea; result jsonb;
begin
 select * into e from compass.entries where id=entry_id for share;
 if not found or auth.uid() is null then raise exception 'Unavailable';end if;
 lvl:=compass.level_for(auth.uid(),e.project,e.section);
 if coalesce(lvl,0)<1 or (lvl=2 and e.assignee is distinct from auth.uid()) then raise exception 'Unavailable';end if;
 if encoded is not null then
  if lvl<2 or e.status='Done' or e.kind in ('Inbound record','Outbound record') or
    exists(select 1 from compass.dispatch where entry=e.id) or not exists(select 1 from public.projects where id=e.project and is_active)
    or coalesce(filename,'') !~ '^[A-Za-z0-9_ -]{1,100}[.](pdf|png|jpg)$' or length(encoded)>2796204
    then raise exception 'Check file and permissions';end if;
  perform pg_advisory_xact_lock(hashtextextended(entry_id::text,42));
  select coalesce(max(version),0) into latest from compass.documents where entry=e.id;
  if expected is distinct from latest then raise exception 'Reload versions';end if;
  bytes:=decode(encoded,'base64');
  if not (right(filename,4)='.pdf' and substring(bytes,1,5)=decode('255044462d','hex')
   or right(filename,4)='.png' and substring(bytes,1,8)=decode('89504e470d0a1a0a','hex')
   or right(filename,4)='.jpg' and substring(bytes,1,3)=decode('ffd8ff','hex')) then raise exception 'Invalid file format';end if;
  insert into compass.documents(entry,version,filename,payload,author) values(e.id,latest+1,filename,bytes,auth.uid());
  insert into compass.history(actor,entity,action,current_row) values(auth.uid(),'document','UPLOAD',jsonb_build_object('entry',e.id,'project',e.project,'version',latest+1,'filename',filename));
 elsif download_version is not null then
  select jsonb_build_object('data',encode(payload,'base64'),'name',d.filename) into strict result from compass.documents d where entry=e.id and version=download_version;
  insert into compass.history(actor,entity,action,current_row) values(auth.uid(),'document','DOWNLOAD',jsonb_build_object('entry',e.id,'project',e.project,'version',download_version));
  return result;
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('name',d.filename,'version',version,'created',created,'author',author,'size',octet_length(payload)) order by version desc) from compass.documents d where entry=e.id),'[]'::jsonb);
end $$;
revoke execute on function public.compass_documents(uuid,int,text,text,int) from public,anon;
grant execute on function public.compass_documents(uuid,int,text,text,int) to authenticated;
-- The completion and next task share one transaction and the manual scheduler's deduplication key.
create function compass.repeat_completed() returns trigger language plpgsql security definer set search_path='' as $$
declare marker text:=chr(10)||chr(10)||'[Compass task] '; suffix text; plan jsonb; stamp date;
begin
 if new.kind<>'Task' or new.status<>'Done' or new.due is null or auth.uid() is null
 or (tg_op='UPDATE' and old.status='Done') or position(marker in new.body)=0 then return null;end if;
 suffix:=split_part(new.body,marker,-1);
 begin plan:=suffix::jsonb; exception when invalid_text_representation then return null;end;
 if plan->>'repeat'='Weekly' then stamp:=new.due+7;
 elsif plan->>'repeat'='Monthly' then stamp:=(new.due+interval '1 month')::date;
 else return null;end if;
 if not exists(select 1 from public.projects where id=new.project and is_active) then return null;end if;
 perform public.compass_pack(jsonb_build_array(jsonb_build_object('project',new.project,'kind','Task','status','To do',
 'topic','Repeat '||new.id::text||' '||to_char(stamp,'YYYY-MM-DD'),'title',new.title,'assignee',new.assignee,
 'due',stamp,'body',left(new.body,length(new.body)-length(suffix))||(plan||'{"depends":"","minutes":0,"waiting":""}'::jsonb)::text,'reference','')));
 return null;
end $$;
revoke execute on function compass.repeat_completed() from public,anon,authenticated;
create trigger repeat_completed after insert or update on compass.entries for each row execute function compass.repeat_completed();
commit;

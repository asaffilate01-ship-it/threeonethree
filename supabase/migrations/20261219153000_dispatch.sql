begin;
-- An explicit review decision binds the exact saved revision to one destination.
create table compass.dispatch(
 id uuid primary key default gen_random_uuid(),
 project uuid not null references public.projects(id),
 entry uuid not null unique references compass.entries(id),
 revision int not null, provider text not null check(provider in ('Resend','OpenAI','Claude','Runway','GitHub','Render','Lovable','MCP')),
 recipient text, approver uuid not null, state text not null default 'queued' check(state in ('queued','processing','accepted','uncertain','cancelled')),
 approved timestamptz not null default now(),started timestamptz,receipt text
);
create table compass.mail_receipts(
 project uuid references public.projects(id), mailbox text, folder text, validity text,
 last_uid bigint not null, primary key(project,mailbox,folder,validity)
);
revoke all on compass.dispatch,compass.mail_receipts from public,anon,authenticated;
create function compass.audit_dispatch() returns trigger language plpgsql set search_path='' as $$
begin
 insert into compass.history(actor,entity,action,previous,current_row)
 values(new.approver,'dispatch',new.state,to_jsonb(old),to_jsonb(new));return null;
end $$;
create trigger audit_dispatch after insert or update on compass.dispatch for each row execute function compass.audit_dispatch();
create function compass.freeze_approved() returns trigger language plpgsql set search_path='' as $$
begin
 if auth.uid() is not null and exists(select 1 from compass.dispatch where entry=old.id and state in ('queued','processing','accepted','uncertain')) then
 raise exception 'Already approved. Create a new draft instead.';end if;
 return new;
end $$;
create trigger freeze_approved before update on compass.entries for each row execute function compass.freeze_approved();
create function public.compass_approve(entry_id uuid,version int,tool text,destination text) returns uuid
language plpgsql security definer set search_path='' as $$
declare e compass.entries; result uuid;
begin
 if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true or (auth.jwt()->>'aal') is distinct from 'aal2' then raise exception 'Administrator MFA required';end if;
 select * into e from compass.entries where id=entry_id for update;
 if not found or e.revision is distinct from version or e.status<>'Review' or trim(e.body)='' or
 e.kind not in ('Email draft','AI request') or (e.kind='Email draft') is distinct from (tool='Resend') then raise exception 'Review a current draft first';end if;
 if tool='Resend' and (destination is null or destination !~ '^[^[:space:],;<>@]+@[^[:space:],;<>@]+[.][^[:space:],;<>@]+$' or length(destination)>254 or e.title ~ '[[:cntrl:]]') then raise exception 'One valid recipient and subject required';end if;
 insert into compass.dispatch(project,entry,revision,provider,recipient,approver)
 values(e.project,e.id,e.revision,tool,case when tool='Resend' then destination end,auth.uid()) returning id into result;
 return result;
end $$;
create function public.compass_dispatches() returns jsonb language sql stable security definer set search_path='' as $$
 select case when public.has_role(auth.uid(),'admin') then coalesce((select jsonb_agg(d order by approved desc) from compass.dispatch d),'[]') else '[]'::jsonb end
$$;
create function public.compass_take(p uuid,enabled text[]) returns jsonb language plpgsql security definer set search_path='' as $$
declare j compass.dispatch;
begin
 update compass.dispatch set state='uncertain' where project=p and state='processing' and started<now()-interval '20 minutes';
 update compass.dispatch set state='cancelled' where project=p and state='queued' and (not public.has_role(approver,'admin') or approved<now()-interval '24 hours');
 select * into j from compass.dispatch where project=p and state='queued' and provider=any(enabled) and public.has_role(approver,'admin') order by approved limit 1 for update skip locked;
 if not found then return null;end if;
 update compass.dispatch set state='processing',started=now() where id=j.id;
 return (select jsonb_build_object('id',j.id,'provider',j.provider,'recipient',j.recipient,'title',title,'body',body) from compass.entries where id=j.entry and project=p and revision=j.revision);
end $$;
-- Record server imports against their nominated administrator and distinguish system actions.
create or replace function compass.record_change() returns trigger language plpgsql set search_path='' as $$
begin
 insert into compass.history(actor,entity,action,previous,current_row)
 values(coalesce(auth.uid(),(to_jsonb(new)->>'actor')::uuid),tg_table_name,
 case when auth.uid() is null then 'WORKER_'||tg_op else tg_op end,to_jsonb(old),to_jsonb(new));return null;
end $$;
create function public.compass_finish(job uuid,p uuid,ok boolean,result text,proof text) returns void language plpgsql security definer set search_path='' as $$
declare j compass.dispatch; e compass.entries;
begin
 select * into j from compass.dispatch where id=job and project=p and state='processing' for update;
 if not found then raise exception 'Unknown or closed job';end if;
 select * into strict e from compass.entries where id=j.entry and project=p;
 if ok is not true or nullif(trim(proof),'') is null then update compass.dispatch set state='uncertain' where id=j.id;return;end if;
 update compass.entries set status='Done',revision=revision+1,changed=now(),actor=j.approver where id=j.entry;
 update compass.dispatch set state='accepted',receipt=left(proof,500) where id=j.id;
 insert into compass.entries(project,section,kind,title,topic,body,reference,status,assignee,actor)
 values(p,e.section,case when j.provider='Resend' then 'Outbound record' else 'AI request' end,
 left(j.provider||' · '||e.title,200),e.topic,left(case when j.provider='Resend' then 'To '||j.recipient||chr(10)||e.body else result end,20000),
 left(proof,500),case when j.provider='Resend' then 'Done' else 'In progress' end,j.approver,j.approver);
end $$;
create function public.compass_mail(p uuid,owner_id uuid,box text,folder_name text,epoch text,items jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare last_seen bigint; m jsonb; n bigint;
begin
 if public.has_role(owner_id,'admin') is not true or folder_name not in ('Inbox','Sent') or jsonb_array_length(items)>50 then raise exception 'Invalid mailbox';end if;
 insert into compass.mail_receipts values(p,box,folder_name,epoch,0) on conflict do nothing;
 select last_uid into strict last_seen from compass.mail_receipts where project=p and mailbox=box and folder=folder_name and validity=epoch for update;
 for m in select value from jsonb_array_elements(items) order by (value->>'uid')::bigint loop
 n:=(m->>'uid')::bigint;
 if n<=last_seen then continue;end if;
 insert into compass.entries(project,section,kind,title,topic,body,reference,status,actor)
 values(p,'Correspondence',case when folder_name='Inbox' then 'Inbound record' else 'Outbound record' end,
 coalesce(nullif(trim(left(m->>'title',200)),''),'No subject'),left(m->>'thread',120),left(m->>'body',20000),left(m->>'ref',500),
 case when folder_name='Inbox' then 'To do' else 'Done' end,owner_id);
 last_seen:=n;
 end loop;
 update compass.mail_receipts set last_uid=last_seen where project=p and mailbox=box and folder=folder_name and validity=epoch;
 return last_seen;
end $$;
revoke execute on function public.compass_approve(uuid,int,text,text), public.compass_dispatches() from public,anon;
grant execute on function public.compass_approve(uuid,int,text,text), public.compass_dispatches() to authenticated;
revoke execute on function public.compass_take(uuid,text[]),public.compass_finish(uuid,uuid,boolean,text,text),public.compass_mail(uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.compass_take(uuid,text[]),public.compass_finish(uuid,uuid,boolean,text,text),public.compass_mail(uuid,uuid,text,text,text,jsonb) to service_role;
commit;

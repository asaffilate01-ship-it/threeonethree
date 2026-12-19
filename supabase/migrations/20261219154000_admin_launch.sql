-- Provision mappings out of band after checking both identity directories.
begin;
create table compass.targets(
 project uuid primary key references public.projects(id),
 service_identity uuid unique not null references compass.staff(person),
 start_url text unique not null check(start_url ~ '^https://[A-Za-z0-9.-]+/compass/start$'),
 enabled boolean not null default false
);
create table compass.identities(
 project uuid references compass.targets(project),person uuid references public.profiles(id),
 issuer text not null check(issuer like 'https://%'),subject text not null check(length(subject)>0),
 primary key(project,person),unique(project,issuer,subject)
);
create table compass.launches(
 id uuid primary key default gen_random_uuid(),project uuid not null references compass.targets(project),
 actor uuid not null,reason text not null check(length(trim(reason)) between 5 and 180),
 issuer text not null,subject text not null, issued timestamptz not null default now(),used timestamptz
);
revoke all on compass.targets,compass.identities,compass.launches from public,anon,authenticated;
create function public.compass_launch(p uuid,purpose text) returns text language plpgsql security definer set search_path='' as $$
declare target text; ticket uuid; identity_row compass.identities;
begin
 if auth.uid() is null or public.has_role(auth.uid(),'admin') is not true or (auth.jwt()->>'aal') is distinct from 'aal2'
 then raise exception 'Administrator MFA required';end if;
 select start_url into target from compass.targets where project=p and enabled;
 select * into identity_row from compass.identities where project=p and person=auth.uid();
 if target is null or not found then raise exception 'Target or identity not enrolled';end if;
 insert into compass.launches(project,actor,reason,issuer,subject)
 values(p,auth.uid(),purpose,identity_row.issuer,identity_row.subject) returning id into ticket;
 return target||'?request='||ticket;
end $$;
create function public.compass_consume(ticket uuid,p uuid,issuer_id text,subject_id text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 update compass.launches l set used=now() from compass.targets t,compass.identities i
 where l.id=ticket and l.project=p and t.project=p and t.enabled and t.service_identity=auth.uid()
 and i.project=p and i.person=l.actor and i.issuer=issuer_id and i.subject=subject_id
 and i.issuer=l.issuer and i.subject=l.subject and public.has_role(l.actor,'admin')
 and l.used is null and l.issued>now()-interval '120 seconds'
 returning l.actor into result;
 if result is null then raise exception 'Expired, used or unauthorised request';end if;
 return result;
end $$;
create function compass.audit_launch() returns trigger language plpgsql set search_path='' as $$
begin
 insert into compass.history(actor,entity,action,current_row) values(new.actor,'launch',
 case when new.used is null then 'REQUEST' else 'CONSUME' end,jsonb_build_object('project',new.project,'title',new.reason));
 return null;
end $$;
create trigger audit_launch after insert or update on compass.launches for each row execute function compass.audit_launch();
revoke execute on function public.compass_launch(uuid,text), public.compass_consume(uuid,uuid,text,text) from public,anon;
grant execute on function public.compass_launch(uuid,text), public.compass_consume(uuid,uuid,text,text) to authenticated;
commit;

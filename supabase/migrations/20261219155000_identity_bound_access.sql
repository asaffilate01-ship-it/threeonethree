-- Owner text remains a label. Authorisation uses durable identities.
begin;
create or replace function public.can_view_project(_user_id uuid,_project_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select 1 from compass.staff where person=_user_id) and (
 public.has_role(_user_id,'admin') or exists(
 select 1 from public.project_members where user_id=_user_id and project_id=_project_id))
$$;
create or replace function public.can_edit_project(_user_id uuid,_project_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(select 1 from compass.staff where person=_user_id) and (
 public.has_role(_user_id,'admin') or exists(
 select 1 from public.project_members where user_id=_user_id and project_id=_project_id and access_level in ('edit','full')))
$$;
-- Prevent automatic adoption of a privileged role during invitation.
create function public.compass_invite_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.has_role(auth.uid(),'admin') and auth.jwt()->>'aal'='aal2',false)
$$;
revoke execute on function public.compass_invite_allowed() from public,anon;
grant execute on function public.compass_invite_allowed() to authenticated;
commit;

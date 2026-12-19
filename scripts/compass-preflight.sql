-- Read-only. Run as the database owner before applying pending releases.
select version from supabase_migrations.schema_migrations order by version;
select t, to_regclass('public.'||t) is not null as present from unnest(array[
 'profiles','project_settings','operating_tasks','access_requests','operational_cases','case_updates','approval_requests','project_profiles','project_lifecycle_items']) t;
select count(*) as label_only_owner_matches from public.projects p join public.profiles u on p.owner=u.display_name
where not public.has_role(u.id,'admin') and not exists(select from public.project_members pm where pm.project_id=p.id and pm.user_id=u.id and pm.access_level in ('edit','full'));
select count(*) as public_tables_without_rls from pg_tables where schemaname='public' and not rowsecurity;
select to_regnamespace('compass') is not null as files_schema_exists;

-- Legacy sensitive values stay inaccessible to browser roles, including admins.
create policy compass_settings_filter on public.project_settings as restrictive for all to authenticated
 using (not is_sensitive and setting_key not in ('stripe_secret_key','stripe_webhook_secret','whatsapp_api_key'))
 with check (not is_sensitive and setting_key not in ('stripe_secret_key','stripe_webhook_secret','whatsapp_api_key'));
create policy compass_settings_read on public.project_settings for select to authenticated using (public.can_view_project(auth.uid(),project_id));
create policy compass_settings_edit on public.project_settings for all to authenticated using (public.can_edit_project(auth.uid(),project_id)) with check (public.can_edit_project(auth.uid(),project_id));

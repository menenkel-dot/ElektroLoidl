revoke update on public.project_notes from authenticated;
grant update (text) on public.project_notes to authenticated;

create policy project_notes_update_admin on public.project_notes
for update to authenticated
using ((select private.is_admin()) and private.project_is_active(project_id))
with check ((select private.is_admin()) and private.project_is_active(project_id));

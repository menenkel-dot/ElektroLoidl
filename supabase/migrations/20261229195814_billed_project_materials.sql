create table public.billed_project_materials (
  material_id uuid primary key references public.project_materials(id) on delete cascade
);

alter table public.billed_project_materials enable row level security;
revoke all on public.billed_project_materials from public, anon, authenticated;
grant select, insert, delete on public.billed_project_materials to authenticated;

create policy billed_project_materials_admin on public.billed_project_materials
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

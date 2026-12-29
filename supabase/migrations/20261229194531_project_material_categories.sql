lock table public.project_materials, public.material_categories in access exclusive mode;

alter table public.material_categories
  add column project_id uuid references public.projects(id) on delete cascade;
drop index public.material_categories_name_unique_idx;

-- One independent copy per used (project, category) pair, including archived projects.
create temporary table category_map on commit drop as
select used.*, gen_random_uuid() as new_id
from (select distinct project_id, category_id from public.project_materials
      where category_id is not null) used;

insert into public.material_categories (id, project_id, name, created_at)
select m.new_id, m.project_id, c.name, c.created_at
from category_map m join public.material_categories c on c.id = m.category_id;

update public.project_materials p set category_id = m.new_id
from category_map m
where p.project_id = m.project_id and p.category_id = m.category_id;

alter table public.project_materials drop constraint project_materials_category_id_fkey;
delete from public.material_categories where project_id is null;
alter table public.material_categories
  alter column project_id set not null,
  add unique (project_id, id);
create unique index material_categories_name_unique_idx
  on public.material_categories (project_id, lower(btrim(name)));
alter table public.project_materials add constraint project_materials_category_id_fkey
  foreign key (project_id, category_id) references public.material_categories(project_id, id)
  on delete set null (category_id);

drop policy material_categories_select on public.material_categories;
drop policy material_categories_admin_insert on public.material_categories;
drop policy material_categories_admin_update on public.material_categories;
drop policy material_categories_admin_delete on public.material_categories;
revoke update on public.material_categories from authenticated;
grant update (name) on public.material_categories to authenticated;

create policy material_categories_select on public.material_categories for select to authenticated
  using (private.can_read_project_contents(project_id));
create policy material_categories_insert on public.material_categories for insert to authenticated
  with check (private.project_is_active(project_id));
create policy material_categories_update on public.material_categories for update to authenticated
  using (private.project_is_active(project_id)) with check (private.project_is_active(project_id));
create policy material_categories_delete on public.material_categories for delete to authenticated
  using (private.project_is_active(project_id));

comment on table public.material_categories is 'Material categories scoped to a single project.';
comment on column public.project_materials.category_id is 'Optional category belonging to this project.';

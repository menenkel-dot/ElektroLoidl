-- Keep billing independent of employee edits and time-entry validation triggers.
create table public.billed_time_entries (
  entry_id uuid primary key references public.time_entries(id) on delete cascade
);
alter table public.billed_time_entries enable row level security;
revoke all on public.billed_time_entries from public, anon, authenticated;
grant select, insert, delete on public.billed_time_entries to authenticated;
create policy billed_time_entries_admin on public.billed_time_entries
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create or replace function public.get_project_time_summary(target_project uuid, page_number integer default 0)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if not coalesce((select private.is_admin()), false) then
    raise exception 'Nur Administratoren dürfen Auftragszeiten aller Mitarbeiter abrufen.' using errcode = '42501';
  end if;
  if page_number < 0 then raise exception 'Ungültige Seite'; end if;
  return jsonb_build_object(
    'total_minutes', (select coalesce(sum(duration_minutes), 0) from public.time_entries where project_id = target_project),
    'count', (select count(*) from public.time_entries where project_id = target_project),
    'members', (select coalesce(jsonb_agg(to_jsonb(m) order by m.name), '[]'::jsonb) from (
      select e.user_id, coalesce(nullif(trim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Mitarbeiter nicht verfügbar') as name,
        sum(e.duration_minutes) as minutes
      from public.time_entries e left join public.profiles p on p.id = e.user_id
      where e.project_id = target_project group by e.user_id, p.first_name, p.last_name
    ) m),
    'entries', (select coalesce(jsonb_agg(to_jsonb(e) order by e.date desc, e.start_time desc, e.id desc), '[]'::jsonb) from (
      select e.id, e.date, e.start_time, e.end_time, e.duration_minutes, e.description,
        exists (select 1 from public.billed_time_entries b where b.entry_id = e.id) as billed,
        coalesce(nullif(trim(concat_ws(' ', p.first_name, p.last_name)), ''), 'Mitarbeiter nicht verfügbar') as name
      from public.time_entries e left join public.profiles p on p.id = e.user_id
      where e.project_id = target_project order by e.date desc, e.start_time desc, e.id desc
      limit 25 offset page_number * 25
    ) e)
  );
end;
$$;

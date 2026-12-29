create or replace function public.get_project_time_summary(target_project uuid, page_number integer default 0)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if not coalesce((select private.is_admin()), false) then
    raise exception 'Nur Administratoren dürfen Auftragszeiten aller Mitarbeiter abrufen.' using errcode = '42501';
  end if;
  if page_number < 0 then raise exception 'Ungültige Seite'; end if;
  return (select jsonb_build_object(
    'total_minutes', coalesce(sum(t.duration_minutes), 0),
    'billed_minutes', coalesce(sum(t.duration_minutes) filter (where b.entry_id is not null), 0),
    'count', count(*)
  ) from public.time_entries t
    left join public.billed_time_entries b on b.entry_id = t.id
    where t.project_id = target_project) || jsonb_build_object(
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

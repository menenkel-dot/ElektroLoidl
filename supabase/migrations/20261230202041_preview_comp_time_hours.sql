create function public.preview_comp_time_hours(target_user uuid, first_day date, last_day date)
returns numeric language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or target_user is null or
     (target_user <> auth.uid() and not coalesce(private.is_admin(), false)) then
    raise exception 'Kein Zugriff auf dieses Überstundenkonto' using errcode = '42501';
  end if;
  if first_day is null or last_day is null then
    raise exception 'Zeitraum fehlt';
  end if;
  return (select coalesce(sum((value->>'minutes')::numeric), 0) / 60
    from jsonb_each(private.absence_charge(target_user, first_day, last_day, 'comp_time')));
end;
$$;
revoke all on function public.preview_comp_time_hours(uuid,date,date) from public, anon;
grant execute on function public.preview_comp_time_hours(uuid,date,date) to authenticated;

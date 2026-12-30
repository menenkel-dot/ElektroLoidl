create function public.preview_vacation_days(target_user uuid, first_day date, last_day date)
returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or target_user is null or
     (target_user <> auth.uid() and not coalesce(private.is_admin(), false)) then
    raise exception 'Kein Zugriff auf dieses Urlaubskonto' using errcode = '42501';
  end if;
  if first_day is null or last_day is null then
    raise exception 'Zeitraum fehlt';
  end if;
  return (select coalesce(sum((value->>'vacation')::integer), 0)::integer
    from jsonb_each(private.absence_charge(target_user, first_day, last_day, 'vacation')));
end;
$$;
revoke all on function public.preview_vacation_days(uuid,date,date) from public, anon;
grant execute on function public.preview_vacation_days(uuid,date,date) to authenticated;

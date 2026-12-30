-- Refuse an ambiguous opening balance rather than guessing historical deductions.
lock table public.absences, public.profiles in share row exclusive mode;
do $$
begin
  if exists (
    select 1 from public.absences a where a.type='vacation' and a.status='approved'
    and (a.start_date < date '2026-01-01' or a.charged_vacation_days is distinct from
      (select sum((value->>'vacation')::integer) from jsonb_each(a.charge_days)))
  ) or exists (
    select 1 from public.profiles p where coalesce(p.vacation_used,0) <>
      (select coalesce(sum(a.charged_vacation_days),0) from public.absences a
       where a.user_id=p.id and a.type='vacation' and a.status='approved')
  ) then
    raise exception 'Urlaubsaltbestand vor der Jahresumstellung prüfen';
  end if;
end $$;

create table public.vacation_entitlements (
  user_id uuid references public.profiles(id) on delete cascade,
  calendar_year integer check (calendar_year between 2026 and 9999),
  days numeric not null check (days between 0 and 366),
  primary key(user_id,calendar_year)
);
alter table public.vacation_entitlements enable row level security;
revoke all on public.vacation_entitlements from public, anon, authenticated;
grant select on public.vacation_entitlements to authenticated;
create policy vacation_read on public.vacation_entitlements for select to authenticated
  using (user_id=(select auth.uid()) or (select private.is_admin()));

insert into public.vacation_entitlements
select id,2026,coalesce(vacation_total,30) from public.profiles;

-- Account creation can insert the profile first and then upsert its initial allowance.
create function private.init_vacation_entitlement() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.vacation_entitlements(user_id,calendar_year,days)
    values(new.id,extract(year from now() at time zone 'Europe/Berlin')::integer,coalesce(new.vacation_total,30))
    on conflict(user_id,calendar_year) do update set days=excluded.days;
  return new;
end $$;
revoke all on function private.init_vacation_entitlement() from public,anon,authenticated;
create trigger init_vacation_entitlement after insert on public.profiles
  for each row execute function private.init_vacation_entitlement();
create trigger finalize_vacation_entitlement after update of vacation_total on public.profiles
  for each row when (new.vacation_total is distinct from old.vacation_total and auth.role()='service_role')
  execute function private.init_vacation_entitlement();

create function public.save_vacation_entitlement(target_user uuid,target_year integer,annual_days numeric)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(private.is_admin(),false) then
    raise exception 'Nur Administratoren dürfen Urlaubsansprüche ändern' using errcode='42501';
  end if;
  if not exists (select 1 from public.vacation_entitlements
    where user_id=target_user and calendar_year<=target_year) then
    raise exception 'Für dieses Jahr besteht noch kein Urlaubskonto';
  end if;
  insert into public.vacation_entitlements values(target_user,target_year,annual_days)
    on conflict(user_id,calendar_year) do update set days=excluded.days;
end $$;

-- Each explicit allowance applies until replaced. Sum prior years exactly once.
create function public.get_vacation_balances(target_year integer)
returns table(user_id uuid, entitlement numeric, inherited boolean, carry numeric, approved numeric, remaining numeric)
language sql stable security invoker set search_path='' as $$
  with periods as (
    select e.*, lead(e.calendar_year,1,target_year+1) over
      (partition by e.user_id order by e.calendar_year) as next_year
    from public.vacation_entitlements e where e.calendar_year<=target_year
  ), rights as (
    select p.user_id, max(p.days) filter(where next_year>target_year) as base,
      max(calendar_year)<target_year as inherited,
      sum(p.days*(least(next_year,target_year)-calendar_year)) as previous
    from periods p group by p.user_id
  ), deductions as (
    select a.user_id, extract(year from d.key::date)::integer as yr,
      sum((d.value->>'vacation')::numeric) as days
    from public.absences a cross join lateral jsonb_each(a.charge_days) d
    where a.status='approved' and a.type='vacation' and a.start_date<make_date(target_year,12,31)+1
    group by 1,2
  ), balances as (
    select r.user_id,r.base,r.inherited,
      r.previous-coalesce(sum(d.days) filter(where d.yr<target_year),0) as carry,
      coalesce(sum(d.days) filter(where d.yr=target_year),0) as used
    from rights r left join deductions d on d.user_id=r.user_id
    group by r.user_id,r.base,r.inherited,r.previous
  )
  select b.user_id,b.base,b.inherited,b.carry,b.used,b.base+b.carry-b.used from balances b;
$$;
revoke all on function public.get_vacation_balances(integer), public.save_vacation_entitlement(uuid,integer,numeric) from public,anon;
grant execute on function public.get_vacation_balances(integer), public.save_vacation_entitlement(uuid,integer,numeric) to authenticated;

-- Pushen: einmal pro Tag und Browser, Zähler summiert über alle Tage.
alter table public.projekt_pushes add column if not exists tag date;
update public.projekt_pushes set tag = (erstellt at time zone 'Europe/Berlin')::date where tag is null;
alter table public.projekt_pushes alter column tag set not null;
alter table public.projekt_pushes alter column tag set default ((now() at time zone 'Europe/Berlin')::date);
alter table public.projekt_pushes drop constraint if exists projekt_pushes_pkey;
alter table public.projekt_pushes add primary key (projekt, browser, tag);

create or replace function public.projekt_pushes_liste(p_browser uuid)
returns table (projekt text, anzahl bigint, gepusht boolean)
language sql stable security definer set search_path = ''
as $$
  select pp.projekt, count(*),
         bool_or(pp.browser = p_browser and pp.tag = (now() at time zone 'Europe/Berlin')::date)
  from public.projekt_pushes pp
  group by pp.projekt;
$$;

create or replace function public.projekt_push_umschalten(p_projekt text, p_browser uuid)
returns table (anzahl bigint, gepusht boolean)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  heute date := (now() at time zone 'Europe/Berlin')::date;
begin
  if p_projekt is null or char_length(p_projekt) not between 1 and 100 or p_browser is null then
    raise exception 'ungültig';
  end if;
  delete from public.projekt_pushes where projekt = p_projekt and browser = p_browser and tag = heute;
  if not found then
    insert into public.projekt_pushes (projekt, browser, tag) values (p_projekt, p_browser, heute);
  end if;
  return query
    select count(*), coalesce(bool_or(pp.browser = p_browser and pp.tag = heute), false)
    from public.projekt_pushes pp where pp.projekt = p_projekt;
end;
$$;

revoke all on function public.projekt_pushes_liste(uuid) from public;
revoke all on function public.projekt_push_umschalten(text, uuid) from public;
grant execute on function public.projekt_pushes_liste(uuid) to anon, authenticated;
grant execute on function public.projekt_push_umschalten(text, uuid) to anon, authenticated;

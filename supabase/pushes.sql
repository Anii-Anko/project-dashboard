-- Pushes für die Projektübersicht: Besucher können ein Projekt "pushen",
-- um zu zeigen, dass sie es sich eher fertig wünschen. Ein Push pro Browser und Tag (siehe pushes-taeglich.sql).
-- Kein direkter Zugriff auf die Tabelle, nur über die zwei Funktionen unten.

create table if not exists public.projekt_pushes (
  projekt text not null check (char_length(projekt) between 1 and 100),
  browser uuid not null,
  erstellt timestamptz not null default now(),
  primary key (projekt, browser)
);

alter table public.projekt_pushes enable row level security;
revoke all on public.projekt_pushes from anon, authenticated;

-- Anzahl der Pushes je Projekt, dazu ob dieser Browser schon gepusht hat.
create or replace function public.projekt_pushes_liste(p_browser uuid)
returns table (projekt text, anzahl bigint, gepusht boolean)
language sql stable security definer set search_path = ''
as $$
  select pp.projekt, count(*), bool_or(pp.browser = p_browser)
  from public.projekt_pushes pp
  group by pp.projekt;
$$;

-- Push setzen oder zurücknehmen. Gibt den neuen Zustand zurück.
create or replace function public.projekt_push_umschalten(p_projekt text, p_browser uuid)
returns table (anzahl bigint, gepusht boolean)
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if p_projekt is null or char_length(p_projekt) not between 1 and 100 or p_browser is null then
    raise exception 'ungültig';
  end if;
  delete from public.projekt_pushes where projekt = p_projekt and browser = p_browser;
  if not found then
    insert into public.projekt_pushes (projekt, browser) values (p_projekt, p_browser);
  end if;
  return query
    select count(*), coalesce(bool_or(pp.browser = p_browser), false)
    from public.projekt_pushes pp where pp.projekt = p_projekt;
end;
$$;

revoke all on function public.projekt_pushes_liste(uuid) from public;
revoke all on function public.projekt_push_umschalten(text, uuid) from public;
grant execute on function public.projekt_pushes_liste(uuid) to anon, authenticated;
grant execute on function public.projekt_push_umschalten(text, uuid) to anon, authenticated;

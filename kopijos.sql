-- =====================================================================
--  MKC DARBAI — mėnesinė atsarginė kopija
--  Kiekvieno mėnesio 1 d. naktį duomenys surašomi į atskirą lentelę,
--  iš kurios administratorius programėlėje gali parsisiųsti failą.
--  Laikomos 24 paskutinės kopijos (dveji metai).
-- =====================================================================

create table if not exists kopijos (
  id       bigserial primary key,
  sukurta  timestamptz not null default now(),
  menuo    text not null,
  irasu    integer not null default 0,
  duomenys jsonb not null
);

alter table kopijos enable row level security;

drop policy if exists kopijos_skaityti on kopijos;
create policy kopijos_skaityti on kopijos for select to authenticated
  using (mano_role() = 'administratorius');

-- kopiją kuria tik funkcija (SECURITY DEFINER) arba naktinis laikmatis
revoke all on table kopijos from anon, authenticated;
grant select on table kopijos to authenticated;

create or replace function sukurti_kopija()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  m text;
  n integer;
begin
  -- iš programėlės kviesti gali tik administratorius; naktinis laikmatis kviečia be naudotojo
  if auth.uid() is not null and coalesce(mano_role(), '') <> 'administratorius' then
    raise exception 'Kopiją kurti gali tik administratorius';
  end if;

  m := to_char(now() - interval '1 day', 'YYYY-MM');
  select count(*) into n from uzduotys;

  insert into kopijos (menuo, irasu, duomenys)
  values (m, n, jsonb_build_object(
    'sukurta',     now(),
    'menuo',       m,
    'uzduotys',    (select coalesce(jsonb_agg(to_jsonb(u) order by u.data), '[]'::jsonb) from uzduotys u),
    'darbuotojai', (select coalesce(jsonb_agg(to_jsonb(d) order by d.id), '[]'::jsonb) from darbuotojai d),
    'profiliai',   (select coalesce(jsonb_agg(jsonb_build_object(
                       'vardas_prisijungimo', p.vardas_prisijungimo,
                       'darbuotojas', p.darbuotojas,
                       'role', p.role,
                       'aktyvus', p.aktyvus)), '[]'::jsonb) from profiliai p),
    'istorija',    (select coalesce(jsonb_agg(to_jsonb(h) order by h.laikas), '[]'::jsonb)
                      from istorija h where h.laikas > now() - interval '13 months')
  ));

  -- paliekamos 24 naujausios
  delete from kopijos
   where id not in (select id from kopijos order by sukurta desc limit 24);

  return m;
end $$;

revoke all on function sukurti_kopija() from public, anon;
grant execute on function sukurti_kopija() to authenticated;   -- mygtukas „Sukurti dabar“ (RLS neleidžia ne administratoriui matyti rezultato)

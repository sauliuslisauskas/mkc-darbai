-- =====================================================================
--  MKC DARBAI — Supabase duomenų bazės schema
--  Paleisti: Supabase -> SQL Editor -> New query -> įklijuoti -> Run
-- =====================================================================

-- 1. Darbuotojai ------------------------------------------------------
create table if not exists darbuotojai (
  id        text primary key,
  vardas    text not null,
  el_pastas text,
  telefonas text,
  aktyvus   boolean default true
);

insert into darbuotojai (id, vardas) values
  ('matukynas','Artūras Matukynas'),
  ('murauskas','Virginijus Murauskas'),
  ('kacinauskas','Artūras Kačinauskas'),
  ('brokas','Rimvydas Brokas'),
  ('bakula','Vygandas Bakula'),
  ('kulikauskas','Giedrius Kulikauskas'),
  ('kavaliauskas','Vidas Kavaliauskas'),
  ('urboniene','Aira Urbonienė'),
  ('latoziene','Rita Latožienė'),
  ('cirtautaite','Daina Cirtautaitė')
on conflict (id) do nothing;

-- 2. Užduotys ---------------------------------------------------------
create table if not exists uzduotys (
  id           text primary key,
  data         date not null,                 -- darbas be datos neįvedamas
  laikas       time,
  vieta        text,
  renginys     text,
  uzduotis     text not null,
  pastaba      text,
  atsakingi    text[] not null default '{}',   -- gali būti keli vykdytojai
  busena       text not null default 'nauja'
               check (busena in ('nauja','priskirta','vykdoma','atlikta','nukelta')),
  atlikta_data date,
  atliko       text,                          -- kas pažymėjo atliktu
  sukurta      timestamptz default now(),
  atnaujinta   timestamptz default now()
);

create index if not exists uzduotys_data_idx on uzduotys (data);
create index if not exists uzduotys_atsakingi_idx on uzduotys using gin (atsakingi);

-- 2b. Naudotojų profiliai ir rolės ------------------------------------
-- Prisijungimo vardas: vardas.pavarde (el. paštas vardas.pavarde@marijampoleskc.lt).
-- Paskyras kuria ir slaptažodžius keičia tik administratorius per
-- „naudotojai“ Edge funkciją — darbuotojas pats registruotis negali.
create table if not exists profiliai (
  id                  uuid primary key references auth.users(id) on delete cascade,
  vardas_prisijungimo text unique not null,
  darbuotojas         text references darbuotojai(id),
  role                text not null default 'darbuotojas'
                      check (role in ('administratorius','darbuotojas')),
  aktyvus             boolean not null default true,
  sukurta             timestamptz default now()
);

create or replace function mano_role() returns text as $$
  select role from profiliai where id = auth.uid() and aktyvus
$$ language sql stable security definer;

create or replace function mano_darbuotojas() returns text as $$
  select darbuotojas from profiliai where id = auth.uid() and aktyvus
$$ language sql stable security definer;

-- 3. Pakeitimų istorija (kas ir kada ką keitė) ------------------------
create table if not exists istorija (
  id         bigserial primary key,
  uzduotis_id text,
  laukas     text,
  sena       text,
  nauja      text,
  laikas     timestamptz default now()
);

create or replace function zymeti_pakeitima() returns trigger as $$
begin
  new.atnaujinta := now();
  if old.busena is distinct from new.busena then
    insert into istorija (uzduotis_id, laukas, sena, nauja)
    values (new.id, 'busena', old.busena, new.busena);
  end if;
  if old.atsakingi is distinct from new.atsakingi then
    insert into istorija (uzduotis_id, laukas, sena, nauja)
    values (new.id, 'atsakingi',
            array_to_string(old.atsakingi, ', '),
            array_to_string(new.atsakingi, ', '));
  end if;
  if old.laikas is distinct from new.laikas then
    insert into istorija (uzduotis_id, laukas, sena, nauja)
    values (new.id, 'laikas', old.laikas::text, new.laikas::text);
  end if;
  return new;
end $$ language plpgsql;

drop trigger if exists uzduotys_pakeitimai on uzduotys;
create trigger uzduotys_pakeitimai before update on uzduotys
  for each row execute function zymeti_pakeitima();

-- 4. Atnaujinimai realiu laiku ----------------------------------------
do $$
begin
  alter publication supabase_realtime add table uzduotys;
exception when duplicate_object then null;
end $$;

-- 5. Teisės -----------------------------------------------------------
alter table uzduotys enable row level security;
alter table darbuotojai enable row level security;
alter table profiliai enable row level security;

-- A VARIANTAS (pradžiai, kol nėra prisijungimų):
-- kiekvienas, kas žino adresą, gali skaityti ir keisti.
-- Tinka tik tol, kol nuoroda neplatinama už įstaigos ribų.
create policy "visiems skaityti"  on uzduotys    for select using (true);
create policy "visiems rasyti"    on uzduotys    for insert with check (true);
create policy "visiems keisti"    on uzduotys    for update using (true);
create policy "visiems trinti"    on uzduotys    for delete using (true);
create policy "darbuotojai matyti" on darbuotojai for select using (true);
create policy "savo profilis" on profiliai for select
  using (id = auth.uid() or mano_role() = 'administratorius');

-- B VARIANTAS (įjungus prisijungimus — rekomenduojama).
-- Administratorius gali viską; darbuotojas mato darbus, bet keisti gali tik
-- savo darbo atlikimo žymą — ir tik per funkciją pazymeti().
-- Pirma ištrinti A varianto politikas:
--   drop policy "visiems skaityti" on uzduotys;
--   drop policy "visiems rasyti"   on uzduotys;
--   drop policy "visiems keisti"   on uzduotys;
--   drop policy "visiems trinti"   on uzduotys;
-- Tada:
--
-- create policy "prisijungusiems skaityti" on uzduotys for select
--   using (mano_role() is not null);
-- create policy "administratorius rasyti" on uzduotys for insert
--   with check (mano_role() = 'administratorius');
-- create policy "administratorius keisti" on uzduotys for update
--   using (mano_role() = 'administratorius');
-- create policy "administratorius trinti" on uzduotys for delete
--   using (mano_role() = 'administratorius');
--
-- create policy "savo profilis" on profiliai for select
--   using (id = auth.uid() or mano_role() = 'administratorius');
--
-- -- darbuotojo vienintelis leidžiamas veiksmas:
-- create or replace function pazymeti(p_id text, p_atlikta boolean)
-- returns void as $$
--   update uzduotys set
--     busena = case when p_atlikta then 'atlikta'
--                   when array_length(atsakingi, 1) > 0 then 'priskirta' else 'nauja' end,
--     atlikta_data = case when p_atlikta then current_date else null end,
--     atliko = case when p_atlikta then mano_darbuotojas() else null end
--   where id = p_id
--     and (mano_darbuotojas() = any(atsakingi) or mano_role() = 'administratorius');
-- $$ language sql security definer;
-- revoke all on function pazymeti(text, boolean) from public;
-- grant execute on function pazymeti(text, boolean) to authenticated;

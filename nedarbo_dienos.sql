-- =====================================================================
--  MKC DARBAI — administracijos skiriamos nedarbo dienos
--  Administratorius programėlėje paskelbia dieną nedarbo diena;
--  ji kalendoriuje nusidažo violetine ir visi mato pranešimą.
-- =====================================================================

create table if not exists nedarbo_dienos (
  data       date primary key,
  priezastis text,
  sukure     text,
  sukurta    timestamptz not null default now()
);

alter table nedarbo_dienos enable row level security;

drop policy if exists nd_skaityti on nedarbo_dienos;
create policy nd_skaityti on nedarbo_dienos for select to authenticated
  using (mano_role() is not null);

drop policy if exists nd_ideti on nedarbo_dienos;
create policy nd_ideti on nedarbo_dienos for insert to authenticated
  with check (mano_role() = 'administratorius');

drop policy if exists nd_trinti on nedarbo_dienos;
create policy nd_trinti on nedarbo_dienos for delete to authenticated
  using (mano_role() = 'administratorius');

grant select, insert, delete on table nedarbo_dienos to authenticated;
revoke all on table nedarbo_dienos from anon;

do $$
begin
  alter publication supabase_realtime add table nedarbo_dienos;
exception when duplicate_object then null;
end $$;

-- =====================================================================
--  MKC DARBAI — griežtos teisės (B variantas)
--  Administratorius gali viską; darbuotojas mato darbus, bet keisti
--  gali tik savo darbo atlikimo žymą, ir tik per funkciją pazymeti().
-- =====================================================================

-- 1. Senosios atviros politikos -------------------------------------
drop policy if exists "visiems skaityti"  on uzduotys;
drop policy if exists "visiems rasyti"    on uzduotys;
drop policy if exists "visiems keisti"    on uzduotys;
drop policy if exists "visiems trinti"    on uzduotys;
drop policy if exists "darbuotojai matyti" on darbuotojai;
drop policy if exists "istorija skaityti"  on istorija;

-- 2. Užduotys --------------------------------------------------------
create policy "prisijungusiems skaityti" on uzduotys for select
  using (mano_role() is not null);
create policy "administratorius rasyti" on uzduotys for insert
  with check (mano_role() = 'administratorius');
create policy "administratorius keisti" on uzduotys for update
  using (mano_role() = 'administratorius')
  with check (mano_role() = 'administratorius');
create policy "administratorius trinti" on uzduotys for delete
  using (mano_role() = 'administratorius');

-- 3. Darbuotojai ir istorija -----------------------------------------
create policy "darbuotojus mato prisijungusieji" on darbuotojai for select
  using (mano_role() is not null);
create policy "istoriją mato prisijungusieji" on istorija for select
  using (mano_role() is not null);

-- 4. Vienintelis darbuotojo veiksmas ---------------------------------
create or replace function pazymeti(p_id text, p_atlikta boolean)
returns void as $$
  update uzduotys set
    busena = case when p_atlikta then 'atlikta'
                  when coalesce(array_length(atsakingi, 1), 0) > 0 then 'priskirta'
                  else 'nauja' end,
    atlikta_data = case when p_atlikta then current_date else null end,
    atliko = case when p_atlikta then mano_darbuotojas() else null end
  where id = p_id
    and (mano_darbuotojas() = any(atsakingi) or mano_role() = 'administratorius');
$$ language sql security definer set search_path = public;

revoke all on function pazymeti(text, boolean) from public;
grant execute on function pazymeti(text, boolean) to authenticated;

-- 5. Patikra ----------------------------------------------------------
select tablename, policyname, cmd from pg_policies
 where schemaname = 'public' order by tablename, policyname;

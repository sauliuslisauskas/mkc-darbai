-- =====================================================================
--  MKC DARBAI — pasibaigusios dienos budėjimai užsidaro automatiškai
--  Kai diena praėjo, budėjimas laikomas įvykdytu: nieko žymėti nereikia.
--  Funkciją kviečia programėlė kiekvieną kartą ją atvėrus ir pasikeitus
--  datai, todėl atskiro laikmačio serveryje nereikia.
-- =====================================================================

create or replace function uzdaryti_budejimus()
returns integer as $$
  with pakeista as (
    update uzduotys
       set busena = 'atlikta',
           atlikta_data = data
     where tipas = 'budejimas'
       and data < current_date
       and busena <> 'atlikta'
    returning 1
  )
  select coalesce(count(*), 0)::int from pakeista;
$$ language sql security definer set search_path = public;

revoke all on function uzdaryti_budejimus() from public;
grant execute on function uzdaryti_budejimus() to authenticated;
revoke all on function uzdaryti_budejimus() from anon;   -- neprisijungusiems neleidžiama

-- patikra: kiek budėjimų dar atvirų iš praėjusių dienų
select count(*) as liko_atviru
  from uzduotys
 where tipas = 'budejimas' and data < current_date and busena <> 'atlikta';

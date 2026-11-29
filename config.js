/* ------------------------------------------------------------------
   MKC DARBAI — prisijungimo nustatymai

   Kol šie laukai tušti, programėlė veikia DEMONSTRACINIU režimu:
   duomenys laikomi tik tavo naršyklėje ir niekur nesiunčiami.

   Kai turėsi Supabase projektą (Settings -> API), įrašyk:
     url      = "Project URL"
     anonKey  = "anon public" raktas
   anon raktas yra viešas pagal savo prigimtį — jį saugo duomenų bazės
   teisės (RLS), aprašytos faile schema.sql.
   SERVICE_ROLE rakto čia dėti NEGALIMA niekada.
------------------------------------------------------------------- */
window.MKC_CONFIG = {
  url: "https://fblaecrehgajrspadljm.supabase.co",
  anonKey: "sb_publishable_OPeQ1TddL2k9pdUPNwFSuQ_OX8eYthe",
  istaiga: "Marijampolės kultūros centras",
  // viešasis pranešimų (Web Push) raktas — jį matyti galima, privatusis saugomas serveryje
  vapidPublic: "BKsEmywDzJZ9rOxs1qBvZwOVmK7RF0V9FpaRsU8OH3GECrFkirfRUE7g4YGx1vGJo4-DeGnldywoyEaQ6q8Zook"
};

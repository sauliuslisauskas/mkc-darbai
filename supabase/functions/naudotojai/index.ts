/* =====================================================================
   Supabase Edge Function „naudotojai“
   Leidžia TIK administratoriui kurti paskyras, keisti slaptažodžius ir
   išjungti darbuotojus. Slaptas SERVICE_ROLE raktas lieka serveryje ir
   į programėlę niekada nepatenka.

   Įdiegimas:
     supabase functions deploy naudotojai
   ===================================================================== */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DOMENAS = "marijampoleskc.lt";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Max-Age": "86400"
};

const atsakymas = (kunas: unknown, statusas = 200) =>
  new Response(JSON.stringify(kunas), {
    status: statusas,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type, x-supabase-api-version"
    }
  });

Deno.serve(async (req) => {
  // 204 negali turėti turinio — grąžinamas tuščias atsakymas su CORS antraštėmis
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  // 1. Kas kreipiasi?
  const authHeader = req.headers.get("Authorization") ?? "";
  const kaipNaudotojas = createClient(URL, ANON, {
    global: { headers: { Authorization: authHeader } }
  });
  const { data: { user } } = await kaipNaudotojas.auth.getUser();
  if (!user) return atsakymas({ klaida: "Neprisijungta" }, 401);

  // 2. Ar jis administratorius?
  const { data: profilis } = await kaipNaudotojas
    .from("profiliai").select("role").eq("id", user.id).single();
  if (!profilis || profilis.role !== "administratorius")
    return atsakymas({ klaida: "Šį veiksmą gali atlikti tik administratorius" }, 403);

  // 3. Veiksmai su tarnybinėmis teisėmis
  const admin = createClient(URL, SERVICE);
  const { veiksmas, vardas, pilnas_vardas, role, slaptazodis, id, aktyvus } = await req.json();

  if (veiksmas === "sukurti") {
    if (!vardas || !slaptazodis || slaptazodis.length < 6)
      return atsakymas({ klaida: "Trūksta vardo arba slaptažodis per trumpas" }, 400);

    const { data, error } = await admin.auth.admin.createUser({
      email: `${vardas}@${DOMENAS}`,
      password: slaptazodis,
      email_confirm: true                      // patvirtinimo laiškai nesiunčiami
    });
    if (error) return atsakymas({ klaida: error.message }, 400);

    // darbuotojas atsiranda kartu su paskyra — atskiro sąrašo nebereikia
    await admin.from("darbuotojai").upsert({
      id: vardas,
      vardas: pilnas_vardas ?? vardas,
      el_pastas: `${vardas}@${DOMENAS}`,
      aktyvus: true
    });

    const { error: pk } = await admin.from("profiliai").insert({
      id: data.user.id,
      vardas_prisijungimo: vardas,
      darbuotojas: vardas,
      role: role === "administratorius" ? "administratorius" : "darbuotojas",
      aktyvus: true
    });
    if (pk) return atsakymas({ klaida: pk.message }, 400);
    return atsakymas({ vardas, id: data.user.id });
  }

  if (veiksmas === "keisti_slaptazodi") {
    if (!id || !slaptazodis || slaptazodis.length < 6)
      return atsakymas({ klaida: "Slaptažodis per trumpas" }, 400);
    const { error } = await admin.auth.admin.updateUserById(id, { password: slaptazodis });
    return error ? atsakymas({ klaida: error.message }, 400) : atsakymas({ gerai: true });
  }

  if (veiksmas === "aktyvumas") {
    const { error } = await admin.from("profiliai").update({ aktyvus }).eq("id", id);
    if (!error && aktyvus === false) {
      // išjungus iškart nutraukiami visi to naudotojo seansai
      await admin.auth.admin.signOut(id, "global").catch(() => {});
    }
    return error ? atsakymas({ klaida: error.message }, 400) : atsakymas({ gerai: true });
  }

  if (veiksmas === "trinti") {
    if (!id) return atsakymas({ klaida: "Nenurodytas naudotojas" }, 400);

    // kuris darbuotojas susietas su paskyra (profilis dingsta kartu su naudotoju)
    const { data: prof } = await admin.from("profiliai")
      .select("darbuotojas").eq("id", id).single();

    await admin.from("pranesimu_prenumeratos").delete().eq("naudotojas", id);
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) return atsakymas({ klaida: error.message }, 400);

    if (prof?.darbuotojas) {
      // jei žmogus niekur neminimas — šalinamas visai; jei turi darbų istoriją — tik išjungiamas
      const { count } = await admin.from("uzduotys")
        .select("id", { count: "exact", head: true })
        .contains("atsakingi", [prof.darbuotojas]);
      if (!count) await admin.from("darbuotojai").delete().eq("id", prof.darbuotojas);
      else await admin.from("darbuotojai").update({ aktyvus: false }).eq("id", prof.darbuotojas);
    }
    return atsakymas({ gerai: true });
  }

  return atsakymas({ klaida: "Nežinomas veiksmas" }, 400);
});

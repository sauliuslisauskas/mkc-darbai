/* =====================================================================
   Supabase Edge Function „pranesimai“
   Išsiunčia pranešimą į telefonus tiems darbuotojams, kuriems priskirtas
   darbas. Kviečiama iš programėlės, kai:
     • sukuriamas naujas darbas šiandienai ar rytdienai
     • darbas priskiriamas naujam žmogui
     • pasikeičia šiandienos darbo laikas arba darbas atšaukiamas
   Privatusis VAPID raktas saugomas „Supabase“ paslaptyse (VAPID_PRIVATE).
   ===================================================================== */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VAPID_PUBLIC = "BKsEmywDzJZ9rOxs1qBvZwOVmK7RF0V9FpaRsU8OH3GECrFkirfRUE7g4YGx1vGJo4-DeGnldywoyEaQ6q8Zook";
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE")!;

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
    headers: { ...CORS, "Content-Type": "application/json" }
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  const authHeader = req.headers.get("Authorization") ?? "";
  const kaipNaudotojas = createClient(URL_, ANON, {
    global: { headers: { Authorization: authHeader } }
  });
  const { data: { user } } = await kaipNaudotojas.auth.getUser();
  if (!user) return atsakymas({ klaida: "Neprisijungta" }, 401);

  const { data: profilis } = await kaipNaudotojas
    .from("profiliai").select("role").eq("id", user.id).single();
  if (!profilis || profilis.role !== "administratorius")
    return atsakymas({ klaida: "Pranešimus siunčia tik administratorius" }, 403);

  const { uzduotis_id, priezastis, kam, testas } = await req.json();
  const admin = createClient(URL_, SERVICE);

  webpush.setVapidDetails("mailto:info@marijampoleskc.lt", VAPID_PUBLIC, VAPID_PRIVATE);

  // bandomasis pranešimas tam, kas kreipiasi
  if (testas) {
    const { data: prof } = await admin.from("profiliai")
      .select("darbuotojas").eq("id", user.id).single();
    const { data: sav } = await admin.from("pranesimu_prenumeratos")
      .select("*").eq("naudotojas", user.id);
    let n = 0;
    for (const p of sav ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } },
          JSON.stringify({ title: "MKC darbai", body: "Bandomasis pranešimas — viskas veikia.",
                           tag: "bandymas", url: "./index.html" }));
        n++;
      } catch (e) { /* pasenusi prenumerata */ }
    }
    return atsakymas({ issiusta: n, darbuotojas: prof?.darbuotojas ?? null });
  }

  const { data: u } = await admin.from("uzduotys").select("*").eq("id", uzduotis_id).single();
  if (!u) return atsakymas({ klaida: "Darbas nerastas" }, 404);

  const gavejai: string[] = (kam && kam.length ? kam : (u.atsakingi ?? []));
  if (!gavejai.length) return atsakymas({ issiusta: 0, zinute: "Nėra kam siųsti" });

  const { data: prenumeratos } = await admin
    .from("pranesimu_prenumeratos").select("*").in("darbuotojas", gavejai);

  // kas iš gavėjų dar neįjungęs pranešimų — kad administratorius žinotų
  const turi = new Set((prenumeratos ?? []).map(p => p.darbuotojas));
  const trūksta = gavejai.filter(g => !turi.has(g));
  const { data: zmones } = await admin.from("darbuotojai").select("id, vardas").in("id", trūksta);
  const beprenumeratos = (zmones ?? []).map(z => {
    const d = z.vardas.trim().split(/\s+/);
    return d.length > 1 ? `${d[d.length - 1]} ${d[0][0]}.` : z.vardas;
  });

  if (!prenumeratos || !prenumeratos.length)
    return atsakymas({ issiusta: 0, beprenumeratos,
                       zinute: "Darbuotojai dar neįjungę pranešimų" });

  const data = u.data ? new Date(u.data).toLocaleDateString("lt-LT") : "";
  const antrastes: Record<string, string> = {
    naujas: "Naujas darbas",
    priskirta: "Tau priskirtas darbas",
    laikas: "Pasikeitė darbo laikas",
    atsaukta: "Darbas atšauktas"
  };
  const payload = JSON.stringify({
    title: antrastes[priezastis] ?? "MKC darbai",
    body: `${data}${u.laikas ? " " + String(u.laikas).slice(0, 5) : ""}${u.vieta ? " · " + u.vieta : ""}\n${u.uzduotis}`,
    tag: "uzduotis-" + u.id + "-" + priezastis,
    svarbu: priezastis === "atsaukta" || priezastis === "laikas",
    url: "./index.html"
  });

  let issiusta = 0;
  const pasenusios: number[] = [];
  for (const p of prenumeratos) {
    try {
      await webpush.sendNotification(
        { endpoint: p.endpoint, keys: { p256dh: p.p256dh, auth: p.auth } },
        payload
      );
      issiusta++;
    } catch (e) {
      // 404 / 410 — prenumerata nebegalioja (programėlė pašalinta)
      const kodas = (e as { statusCode?: number }).statusCode;
      if (kodas === 404 || kodas === 410) pasenusios.push(p.id);
    }
  }
  if (pasenusios.length)
    await admin.from("pranesimu_prenumeratos").delete().in("id", pasenusios);

  return atsakymas({ issiusta, pasalinta: pasenusios.length, beprenumeratos });
});

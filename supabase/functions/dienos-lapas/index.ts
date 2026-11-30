/* =====================================================================
   Supabase Edge Function „dienos-lapas“
   Atiduoda artimiausių dienų darbus ir budėjimus „Google“ dokumentui.
   Tik skaitymas. Apsauga — bendras raktas antraštėje x-lapas-tokenas,
   saugomas „Supabase“ paslaptyse (LAPAS_TOKENAS).
   ===================================================================== */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TOKENAS = Deno.env.get("LAPAS_TOKENAS")!;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-lapas-tokenas"
};

const atsakymas = (k: unknown, s = 200) =>
  new Response(JSON.stringify(k), {
    status: s,
    headers: { ...CORS, "Content-Type": "application/json" }
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const duotas = req.headers.get("x-lapas-tokenas") ?? url.searchParams.get("tokenas");
  if (!TOKENAS || duotas !== TOKENAS) return atsakymas({ klaida: "Neteisingas raktas" }, 401);

  const dienu = Math.min(Math.max(Number(url.searchParams.get("dienu") ?? 7), 1), 31);
  const nuo = new Date();
  const iki = new Date(); iki.setDate(iki.getDate() + dienu - 1);
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  const db = createClient(URL_, SERVICE);
  const { data: u, error } = await db.from("uzduotys").select("*")
    .gte("data", iso(nuo)).lte("data", iso(iki))
    .order("data").order("laikas", { nullsFirst: false });
  if (error) return atsakymas({ klaida: error.message }, 500);

  const { data: zm } = await db.from("darbuotojai").select("id, vardas");
  const vardai: Record<string, string> = {};
  (zm ?? []).forEach(z => {
    const d = z.vardas.trim().split(/\s+/);
    vardai[z.id] = d.length > 1 ? `${d[d.length - 1]} ${d[0][0]}.` : z.vardas;
  });

  const eilute = (x: Record<string, unknown>) => ({
    laikas: x.laikas ? String(x.laikas).slice(0, 5) : "",
    vieta: x.vieta ?? "",
    uzduotis: x.uzduotis ?? "",
    busena: x.busena ?? "",
    atlikta: x.busena === "atlikta",
    kas: ((x.atsakingi as string[]) ?? []).map(id => vardai[id] ?? id)
  });

  const dienos: Record<string, { darbai: unknown[]; budejimai: unknown[] }> = {};
  (u ?? []).forEach(x => {
    const d = String(x.data);
    dienos[d] ??= { darbai: [], budejimai: [] };
    if (x.tipas === "budejimas") dienos[d].budejimai.push(eilute(x));
    else dienos[d].darbai.push(eilute(x));
  });

  return atsakymas({ sugeneruota: new Date().toISOString(), nuo: iso(nuo), iki: iso(iki), dienos });
});

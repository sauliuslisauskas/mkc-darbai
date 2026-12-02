/* =======================================================================
   MKC DARBAI — ūkio ir renginių darbų programėlė
   Veikia dviem režimais:
     • DEMO  — kai config.js tuščias: duomenys tik šioje naršyklėje
     • LIVE  — kai įrašytas Supabase URL ir anon raktas: bendra duomenų
               bazė + atnaujinimai realiu laiku visuose telefonuose
   ===================================================================== */

const CFG = window.MKC_CONFIG || {};
const LIVE = Boolean(CFG.url && CFG.anonKey);

const BUSENOS = {
  nauja:     "Nauja",
  priskirta: "Priskirta",
  vykdoma:   "Vykdoma",
  atlikta:   "Atlikta",
  nukelta:   "Nukelta"
};

/* Darbuotojai imami iš duomenų bazės — jie atsiranda kuriant paskyras.
   Šis sąrašas naudojamas tik demonstraciniame režime. */
let ZMONES = [
  { id: "lisauskas", vardas: "Saulius Lisauskas" }
];

/* ---------- datos pagalbininkai ---------- */
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const SAVAITE = ["Sk", "Pr", "An", "Tr", "Kt", "Pn", "Št"];
const MEN = ["sausio","vasario","kovo","balandžio","gegužės","birželio",
             "liepos","rugpjūčio","rugsėjo","spalio","lapkričio","gruodžio"];
const TODAY = iso(new Date());
function pridetiDienas(isoStr, n) {
  const d = new Date(isoStr + "T12:00:00");
  d.setDate(d.getDate() + n);
  return iso(d);
}
function ilgaData(isoStr) {
  if (!isoStr) return "Be datos";
  const d = new Date(isoStr + "T12:00:00");
  return `${MEN[d.getMonth()]} ${d.getDate()} d., ${["sekmadienis","pirmadienis","antradienis","trečiadienis","ketvirtadienis","penktadienis","šeštadienis"][d.getDay()]}`;
}
/* ---------- laisvos dienos ----------
   Komandos laisvadieniai: sekmadieniai ir pirmadieniai.
   Valstybės šventės: Darbo kodekso 123 str. 1 d. sąrašas
   (sausio 1, vasario 16, kovo 11, Velykos ir antroji Velykų diena,
    gegužės 1, pirmasis gegužės sekmadienis, pirmasis birželio sekmadienis,
    birželio 24, liepos 6, rugpjūčio 15, lapkričio 1 ir 2,
    gruodžio 24, 25 ir 26). */
const KOMANDOS_LAISVOS = [0, 1];            // 0 = sekmadienis, 1 = pirmadienis

function velykos(m) {                        // Gauso algoritmas, vakarietiškos Velykos
  const a = m % 19, b = Math.floor(m / 100), c = m % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const men = Math.floor((h + l - 7 * mm + 114) / 31);
  const dien = ((h + l - 7 * mm + 114) % 31) + 1;
  return new Date(m, men - 1, dien);
}

function pirmasSekmadienis(metai, menuo) {   // menuo: 0 = sausis
  const d = new Date(metai, menuo, 1);
  d.setDate(1 + ((7 - d.getDay()) % 7));
  return d;
}

const sventesCache = {};
function sventes(metai) {
  if (sventesCache[metai]) return sventesCache[metai];
  const v = velykos(metai);
  const v2 = new Date(v); v2.setDate(v.getDate() + 1);
  const m = {
    [`${metai}-01-01`]: "Naujieji metai",
    [`${metai}-02-16`]: "Valstybės atkūrimo diena",
    [`${metai}-03-11`]: "Nepriklausomybės atkūrimo diena",
    [iso(v)]:  "Velykos",
    [iso(v2)]: "Antroji Velykų diena",
    [`${metai}-05-01`]: "Tarptautinė darbo diena",
    [iso(pirmasSekmadienis(metai, 4))]: "Motinos diena",
    [iso(pirmasSekmadienis(metai, 5))]: "Tėvo diena",
    [`${metai}-06-24`]: "Rasos ir Joninės",
    [`${metai}-07-06`]: "Valstybės diena",
    [`${metai}-08-15`]: "Žolinė",
    [`${metai}-11-01`]: "Visų Šventųjų diena",
    [`${metai}-11-02`]: "Vėlinės",
    [`${metai}-12-24`]: "Kūčios",
    [`${metai}-12-25`]: "Kalėdos",
    [`${metai}-12-26`]: "Antroji Kalėdų diena"
  };
  sventesCache[metai] = m;
  return m;
}

/* grąžina null arba { svente:bool, pavadinimas } */
function laisva(isoStr) {
  if (!isoStr) return null;
  const metai = Number(isoStr.slice(0, 4));
  const pav = sventes(metai)[isoStr];
  if (pav) return { svente: true, pavadinimas: pav };
  const dn = new Date(isoStr + "T12:00:00").getDay();
  if (KOMANDOS_LAISVOS.includes(dn))
    return { svente: false, pavadinimas: "komandos laisva diena" };
  return null;
}

const zmogus = id => ZMONES.find(z => z.id === id);
/* atsakingų sąrašas; senas vieno asmens laukas irgi suprantamas */
const atsak = u => Array.isArray(u.atsakingi) ? u.atsakingi : (u.atsakingas ? [u.atsakingas] : []);
const yraBudejimas = u => (u.tipas || "darbas") === "budejimas";
const yraDarbas = u => !yraBudejimas(u);
const pavarde = id => { const z = zmogus(id); return z ? (z.vardas.split(" ")[1] || z.vardas) : ""; };
/* „Matukynas A." — pavardė ir vardo pirma raidė */
const pavardeSuRaide = id => {
  const z = zmogus(id);
  if (!z) return id;
  const d = z.vardas.trim().split(/\s+/);
  return d.length > 1 ? `${d[d.length - 1]} ${d[0][0]}.` : z.vardas;
};
const inicialai = v => v ? v.split(" ").map(x => x[0]).join("").slice(0, 2).toUpperCase() : "?";
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c]));

/* ---------- pradiniai duomenys (tikri gruodžio darbai) ---------- */
function seed() {
  const d1 = "2026-12-01", d4 = "2026-12-04";
  return [
    { id:"u1", data:d1, laikas:"10:00", vieta:"Didžioji salė", renginys:"Profesinio rengimo centro renginys",
      uzduotis:"Pastatyti profesinio rengimo centro rėmą; tentas rūbinėje, nuleidžiamas prie pat rėmo apačios; patiesti raudoną kilimą",
      atsakingi:["matukynas","brokas"], busena:"priskirta", pastaba:"", budejimas:"", atlikta_data:null },
    { id:"u2", data:d1, laikas:"10:30", vieta:"Miesto erdvė", renginys:"Prakartėlė",
      uzduotis:"Prakartėlės statymas ir gyvulių vežimas",
      atsakingi:["murauskas"], busena:"vykdoma", pastaba:"", budejimas:"", atlikta_data:null },
    { id:"u3", data:d1, laikas:null, vieta:"Miesto erdvė", renginys:"Prakartėlė",
      uzduotis:"Kupolo puošyba po prakartėlės pastatymo",
      atsakingi:[], busena:"nauja", pastaba:"Vykdoma iškart po prakartėlės pastatymo", atlikta_data:null },
    { id:"u4", data:d4, laikas:"08:30", vieta:"Seimas, Vilnius", renginys:"R. Bartkaus instaliacija",
      uzduotis:"Instaliacijos nuvežimas į Seimą; telferis pristatomas remontui į Pramonės g. 101, Vilnius",
      atsakingi:[], busena:"nauja",
      pastaba:"Kontaktinis asmuo sandėlininkas Žilvinas, tel. +370 615 12787. Pietų pertrauka 12–13 val.", atlikta_data:null },
    { id:"u5", data:d4, laikas:null, vieta:"Vidara", renginys:"",
      uzduotis:"25 renginių tvorelių parsivežimas",
      atsakingi:["bakula"], busena:"priskirta", pastaba:"", budejimas:"", atlikta_data:null },
    { id:"u6", data:d4, laikas:null, vieta:"Didžioji salė", renginys:"",
      uzduotis:"Priimti grąžinamą rėmą ir raudoną kilimą iš „Spindulio“",
      atsakingi:[], busena:"nauja", pastaba:"Paskolinta; grąžinimas gruodžio 4 d.", atlikta_data:null },
    { id:"u7", data:"2026-12-02", laikas:null, vieta:"Liudvinavas", renginys:"",
      uzduotis:"Nuvežti 6 pakylas su laiptais ir 50 cm kojomis",
      atsakingi:[], busena:"nauja", pastaba:"Laiką derinti su Liudvinavo skyriumi", atlikta_data:null },
    { id:"u8", data:"2026-12-02", laikas:null, vieta:"Mažoji salė", renginys:"",
      uzduotis:"Rozetės mažojoje salėje",
      atsakingi:["kacinauskas"], busena:"priskirta", pastaba:"", budejimas:"", atlikta_data:null },
    { id:"u9", data:"2026-12-03", laikas:null, vieta:"Garažas → Sidabros kabinetas", renginys:"",
      uzduotis:"Lentynų pernešimas iš garažo",
      atsakingi:[], busena:"nauja", pastaba:"", budejimas:"", atlikta_data:null },
    { id:"u10", data:"2026-12-03", laikas:null, vieta:"Didžioji scena", renginys:"",
      uzduotis:"Scenoje perkabinti kulisus",
      atsakingi:["kulikauskas"], busena:"nauja", pastaba:"Prieš pradedant suderinti su koordinatoriumi", atlikta_data:null }
  ];
}

/* =======================================================================
   DUOMENŲ SLUOKSNIS
   ===================================================================== */
const Duomenys = {
  uzduotys: [],
  sb: null,

  async start(onChange) {
    this.onChange = onChange;
    if (LIVE) {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
      this.sb = createClient(CFG.url, CFG.anonKey);
      // duomenys kraunami tik prisijungus — be prisijungimo teisės jų neduoda
    } else {
      try {
        const saved = localStorage.getItem("mkc-darbai");
        this.uzduotys = saved ? JSON.parse(saved) : seed();
      } catch (e) { this.uzduotys = seed(); }
      await this.uzdarytiBudejimus();
      // demo režime pakeitimai keliauja tarp atvertų kortelių tame pačiame įrenginyje
      try {
        this.kanalas = new BroadcastChannel("mkc-darbai");
        this.kanalas.onmessage = ev => {
          this.uzduotys = ev.data.uzduotys;
          onChange(ev.data.zinute);
        };
      } catch (e) {}
    }
  },

  /* iškviečiama po sėkmingo prisijungimo */
  async pradetiLive() {
    if (!LIVE || this.gyvai) return;
    this.gyvai = true;
    await this.darbuotojai();
    await this.uzdarytiBudejimus();
    await this.perkrauti();
    this.sb.channel("uzduotys-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "uzduotys" }, p => {
        this.pritaikyti(p);
        this.onChange(this.zinute(p));
      })
      .subscribe();
  },

  /* darbuotojų sąrašas = paskyrų savininkai */
  async darbuotojai() {
    const { data } = await this.sb.from("darbuotojai")
      .select("id, vardas, aktyvus").order("vardas");
    if (data) ZMONES = data.filter(d => d.aktyvus !== false)
      .map(d => ({ id: d.id, vardas: d.vardas }));
  },

  /* pasibaigusios dienos budėjimai automatiškai tampa įvykdyti */
  async uzdarytiBudejimus() {
    const sianden = iso(new Date());
    if (LIVE) {
      const { data, error } = await this.sb.rpc("uzdaryti_budejimus");
      return error ? 0 : (data || 0);
    }
    let n = 0;
    this.uzduotys = this.uzduotys.map(u => {
      if (yraBudejimas(u) && u.data < sianden && u.busena !== "atlikta") {
        n++;
        return { ...u, busena: "atlikta", atlikta_data: u.data };
      }
      return u;
    });
    if (n) { try { localStorage.setItem("mkc-darbai", JSON.stringify(this.uzduotys)); } catch (e) {} }
    return n;
  },

  async perkrauti() {
    const { data, error } = await this.sb.from("uzduotys").select("*");
    if (!error && data) this.uzduotys = data;
  },

  pritaikyti(p) {
    // naujas įrašas jau gali būti pridėtas vietoje — nedubliuojam
    if (p.eventType === "INSERT") {
      if (!this.uzduotys.some(u => u.id === p.new.id)) this.uzduotys.push(p.new);
      else this.uzduotys = this.uzduotys.map(u => u.id === p.new.id ? p.new : u);
    }
    else if (p.eventType === "UPDATE")
      this.uzduotys = this.uzduotys.map(u => u.id === p.new.id ? p.new : u);
    else if (p.eventType === "DELETE")
      this.uzduotys = this.uzduotys.filter(u => u.id !== p.old.id);
  },

  zinute(p) {
    if (p.eventType === "INSERT") return `Naujas darbas: ${p.new.uzduotis}`;
    if (p.eventType === "UPDATE") return `Pakeista: ${p.new.uzduotis}`;
    return "Darbas pašalintas";
  },

  async irasyti(id, patch, zinute) {
    this.uzduotys = this.uzduotys.map(u => u.id === id ? { ...u, ...patch } : u);
    if (LIVE) await this.sb.from("uzduotys").update(patch).eq("id", id);
    else this.vietoje(zinute);
  },

  /* vienintelis veiksmas, leidžiamas darbuotojui — atlikimo žyma */
  async pazymeti(id, atlikta) {
    const u = this.uzduotys.find(x => x.id === id);
    const patch = {
      busena: atlikta ? "atlikta" : (atsak(u).length ? "priskirta" : "nauja"),
      atlikta_data: atlikta ? TODAY : null,
      atliko: atlikta ? (Seansas.as ? Seansas.as.darbuotojas : null) : null
    };
    this.uzduotys = this.uzduotys.map(x => x.id === id ? { ...x, ...patch } : x);
    if (LIVE) {
      const { error } = await this.sb.rpc("pazymeti", { p_id: id, p_atlikta: atlikta });
      if (error) { toast("Nepavyko pažymėti: " + error.message); await this.perkrauti(); }
    } else {
      this.vietoje(`${u.uzduotis} — ${atlikta ? "atlikta" : "atžymėta"}`);
    }
  },

  async salinti(id) {
    const u = this.uzduotys.find(x => x.id === id);
    this.uzduotys = this.uzduotys.filter(x => x.id !== id);
    if (LIVE) await this.sb.from("uzduotys").delete().eq("id", id);
    else this.vietoje(`Darbas ištrintas: ${u ? u.uzduotis : ""}`);
  },

  async prideti(t) {
    this.uzduotys.push(t);
    if (LIVE) await this.sb.from("uzduotys").insert(t);
    else this.vietoje(`Naujas darbas: ${t.uzduotis}`);
  },

  vietoje(zinute) {
    try { localStorage.setItem("mkc-darbai", JSON.stringify(this.uzduotys)); } catch (e) {}
    try { this.kanalas && this.kanalas.postMessage({ uzduotys: this.uzduotys, zinute }); } catch (e) {}
  }
};

/* =======================================================================
   BŪSENA IR VAIZDAS
   ===================================================================== */
const S = {
  vaizdas: "darbai",               // darbai | naudotojai | ataskaita
  ataskaitosMenuo: null,
  role: "koordinatorius",          // arba darbuotojo id
  diena: TODAY,                    // pasirinkta diena koordinatoriaus vaizde
  filtras: "",                     // atsakingo filtras
  rodytiAtliktus: false,
  dienos: 45,                      // kiek dienų į priekį juostoje (auginama slenkant)
  slinktis: 0                      // juostos padėtis, kad nenušoktų perpiešus
};

const $ = s => document.querySelector(s);

function temaPradzia() {
  let t = "dark";
  try { t = localStorage.getItem("mkc-tema") || "dark"; } catch (e) {}
  document.documentElement.dataset.theme = t;
}
function temaKeisti() {
  const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("mkc-tema", t); } catch (e) {}
}

/* ---------- rikiavimas ---------- */
function rikiuoti(a, b) {
  if (!a.laikas && b.laikas) return 1;
  if (a.laikas && !b.laikas) return -1;
  if (a.laikas && b.laikas) return a.laikas.localeCompare(b.laikas);
  return 0;
}
const veluoja = u => u.data && u.data < TODAY && u.busena !== "atlikta" && u.busena !== "nukelta";

/* ---------- kortelė ---------- */
function kortele(u, kaip) {
  const kas = atsak(u);
  const kl = `card s-${u.busena}${veluoja(u) ? " late" : ""}`;
  const laikas = u.laikas
    ? `<div class="time">${u.laikas}</div>`
    : `<div class="time none">—</div>`;

  let veiksmai = "";
  if (kaip === "darbuotojas") {
    veiksmai = u.busena === "atlikta"
      ? `<button class="act" data-veiksmas="atzymeti" data-id="${u.id}">Atžymėti</button>`
      : `<button class="act go" data-veiksmas="atlikti" data-id="${u.id}">Pažymėti atliktu</button>`;
  } else {
    veiksmai = `
      <button class="act" data-veiksmas="priskirti" data-id="${u.id}">
        ${kas.length ? "Keisti atsakingus" : "Priskirti"}
      </button>
      <select class="sel" data-veiksmas="busena" data-id="${u.id}">
        ${Object.entries(BUSENOS).map(([k, v]) =>
          `<option value="${k}"${k === u.busena ? " selected" : ""}>${v}</option>`).join("")}
      </select>
      <button class="act" data-veiksmas="perkelti" data-id="${u.id}" title="Perkelti į kitą dieną">Perkelti</button>
      <button class="act" data-veiksmas="redaguoti" data-id="${u.id}" title="Redaguoti darbą">Redaguoti</button>
      <button class="act del" data-veiksmas="trinti" data-id="${u.id}" title="Ištrinti">Ištrinti</button>`;
  }

  return `
  <article class="${kl}">
    <div class="chead">
      ${laikas}
      <div style="flex:1">
        <div class="ctitle">${esc(u.uzduotis)}</div>
        <p class="place">${esc(u.vieta || "")}${u.renginys ? " · " + esc(u.renginys) : ""}${veluoja(u) ? " · <b style='color:var(--bad)'>terminas praėjo</b>" : ""}${laisva(u.data) ? " · <b style='color:var(--bad)'>" + esc(laisva(u.data).svente ? laisva(u.data).pavadinimas : "laisva diena") + "</b>" : ""}</p>
      </div>
    </div>
    ${u.pastaba ? `<div class="note">${esc(u.pastaba)}</div>` : ""}
    <div class="cfoot">
      <span class="chip ${u.busena}">${BUSENOS[u.busena]}</span>
      ${u.busena === "atlikta" && u.atliko
        ? `<span class="who">pažymėjo ${esc(pavarde(u.atliko))}${u.atlikta_data ? ", " + u.atlikta_data : ""}</span>` : ""}
      ${kaip === "darbuotojas"
        ? (kas.length > 1
            ? `<span class="who">Kartu: ${kas.filter(x => x !== S.role).map(x => esc(pavarde(x))).join(", ")}</span>`
            : "")
        : (kas.length
            ? `<span class="who">
                 <span class="avstack">${kas.slice(0, 4).map(x =>
                   `<span class="av" title="${esc(zmogus(x) ? zmogus(x).vardas : "")}">${inicialai(zmogus(x) && zmogus(x).vardas)}</span>`).join("")}</span>
                 ${kas.length === 1 ? esc(pavarde(kas[0])) : kas.length + " darbuotojai"}
               </span>`
            : `<span class="who" style="color:var(--warn)">be atsakingo</span>`)}
      <span class="sp"></span>
      ${veiksmai}
    </div>
  </article>`;
}

/* tos dienos budėjimai — raudona kortelė po visų darbų */
function budejimuKortele(diena) {
  const admin = Seansas.adminas();
  const irasai = Duomenys.uzduotys.filter(u => yraBudejimas(u) && u.data === diena)
    .sort((a, b) => String(a.laikas || "").localeCompare(String(b.laikas || "")));
  // seni budėjimai, įrašyti prie darbo
  const seni = [...new Set(Duomenys.uzduotys
    .filter(u => yraDarbas(u) && u.data === diena && u.budejimas && u.budejimas.trim())
    .map(u => u.budejimas.trim()))];

  if (!irasai.length && !seni.length) return "";

  const visiIvykdyti = diena < TODAY
    && irasai.every(u => u.busena === "atlikta");

  const eilute = (laikas, tekstas, kas, id, baigta) => `
    <div class="budejimo-eilute${baigta ? " ivykdyta" : ""}">
      <div class="be-tekstas">
        ${laikas ? `<b>${String(laikas).slice(0,5)}</b> ` : ""}${esc(tekstas)}
        ${baigta ? `<span class="be-zyme">✓ įvykdyta</span>` : ""}
        ${kas && kas.length
          ? `<div class="be-kas">Budi: ${kas.map(x => esc(pavardeSuRaide(x))).join(", ")}</div>`
          : `<div class="be-kas be-nera">Budintis nepaskirtas</div>`}
      </div>
      ${admin && id ? `<div class="be-veiksmai">
        <button class="act" data-bveiksmas="redaguoti" data-id="${id}">Keisti</button>
        <button class="act del" data-bveiksmas="trinti" data-id="${id}">Ištrinti</button>
      </div>` : ""}
    </div>`;

  return `
    <section class="group">
      <article class="card budejimas${visiIvykdyti ? " uzdaryta" : ""}">
        <div class="chead">
          <div style="flex:1">
            <div class="ctitle">BUDĖJIMAS${visiIvykdyti ? " — įvykdyta" : ""}</div>
          </div>
        </div>
        <div class="budejimu-sarasas">
          ${irasai.map(u => eilute(u.laikas, u.uzduotis, atsak(u), u.id, u.busena === "atlikta")).join("")}
          ${seni.map(x => eilute(null, x, null, null, diena < TODAY)).join("")}
        </div>
      </article>
    </section>`;
}

function grupe(pav, sarasas, kaip, alert) {
  if (!sarasas.length) return "";
  return `<section class="group">
    <div class="ghead${alert ? " alert" : ""}">${pav}<span class="count">${sarasas.length}</span></div>
    <div class="cards">${sarasas.sort(rikiuoti).map(u => kortele(u, kaip)).join("")}</div>
  </section>`;
}

/* ---------- vaizdai ---------- */
function dienuMygtukai() {
  let h = "";
  for (let i = -1; i < S.dienos; i++) {
    const d = pridetiDienas(TODAY, i);
    const dt = new Date(d + "T12:00:00");
    const kiek = Duomenys.uzduotys.filter(u =>
      yraDarbas(u) && u.data === d && u.busena !== "atlikta" &&
      (Seansas.adminas() || atsak(u).includes(S.role))).length;
    const l = laisva(d);
    const zyme = kiek ? kiek + " d." : (l && l.svente ? esc(l.pavadinimas.split(" ")[0]) : "&nbsp;");
    h += `<button class="day${d === TODAY ? " today" : ""}${l ? " off" : ""}" data-diena="${d}"
            aria-selected="${d === S.diena}" title="${l ? esc(l.pavadinimas) : ""}">
            <span>${SAVAITE[dt.getDay()]}</span><b>${dt.getDate()}</b>
            <em>${zyme}</em>
          </button>`;
  }
  return h;
}

function dienuJuosta() {
  return `
    <div class="strip">
      <button class="arrow" data-slinkti="-1" aria-label="Ankstesnės dienos">‹</button>
      <div class="daystrip" id="juosta">${dienuMygtukai()}</div>
      <button class="arrow" data-slinkti="1" aria-label="Vėlesnės dienos">›</button>
    </div>`;
}

/* juostos slinktis: atmenama padėtis, o pasirinkta diena visada matoma */
function tvarkytiJuosta(sokti) {
  const j = document.getElementById("juosta");
  if (!j) return;
  j.scrollLeft = S.slinktis;
  if (sokti) {
    const akt = j.querySelector('[aria-selected="true"]');
    if (akt) akt.scrollIntoView({ inline: "center", block: "nearest", behavior: "auto" });
  }
  j.onscroll = () => {
    S.slinktis = j.scrollLeft;
    // priartėjus prie pabaigos juosta pratęsiama — slinkti galima kiek nori
    if (j.scrollLeft + j.clientWidth > j.scrollWidth - 300 && S.dienos < 400) {
      S.dienos += 30;
      const pad = j.scrollLeft;
      j.innerHTML = dienuMygtukai();
      j.scrollLeft = pad;
    }
  };
}

function koordinatoriausVaizdas() {
  const visi = Duomenys.uzduotys.filter(u => yraDarbas(u) && u.data === S.diena);
  const matomi = visi.filter(u =>
    (!S.filtras || atsak(u).includes(S.filtras)) &&
    (S.rodytiAtliktus || u.busena !== "atlikta"));

  const bePriskyrimo = matomi.filter(u => !atsak(u).length);
  const priskirti    = matomi.filter(u => atsak(u).length);
  const vel = Duomenys.uzduotys.filter(u => yraDarbas(u) && veluoja(u) && u.data !== S.diena);

  const sarasas = ZMONES.map(p =>
    `<option value="${p.id}"${S.filtras === p.id ? " selected" : ""}>${esc(p.vardas)}</option>`).join("");

  return `
    ${dienuJuosta()}
    <div class="bar">
      <h2>${ilgaData(S.diena)}
        ${laisva(S.diena)
          ? `<span class="laisva">${esc(laisva(S.diena).svente
              ? laisva(S.diena).pavadinimas
              : "laisva diena")}</span>` : ""}
      </h2>
      <span class="sp"></span>
      <select class="inp slim" id="f-atsakingas"><option value="">Visi darbuotojai</option>${sarasas}</select>
      <button class="btn ghost" id="f-atlikti">${S.rodytiAtliktus ? "Slėpti atliktus" : "Rodyti atliktus"}</button>
      <button class="btn ghost budejimo-mygtukas" id="naujas-budejimas">+ Budėjimas</button>
    </div>
    ${vel.length ? `<div class="install on" style="background:rgba(248,81,73,.12);border-color:var(--bad)">
        <span>⚠</span><span class="sp"><b>${vel.length}</b> neatlikti darbai iš praėjusių dienų</span>
      </div>` : ""}
    ${grupe("Nepriskirta", bePriskyrimo, "koordinatorius", true)}
    ${grupe("Priskirti darbai", priskirti, "koordinatorius")}
    ${budejimuKortele(S.diena)}
    ${!matomi.length ? `<div class="empty" style="padding:26px 20px"><div class="big">✓</div>Šią dieną darbų nėra</div>` : ""}
  `;
}

function darbuotojoVaizdas() {
  const mano = Duomenys.uzduotys.filter(u => yraDarbas(u) && atsak(u).includes(S.role));
  const dienos   = mano.filter(u => u.data === S.diena &&
                     (S.rodytiAtliktus || u.busena !== "atlikta"));
  const pavėlavę = mano.filter(u => veluoja(u) && u.data !== S.diena);

  return `
    ${dienuJuosta()}
    <div class="bar">
      <h2>${ilgaData(S.diena)}
        ${laisva(S.diena)
          ? `<span class="laisva">${esc(laisva(S.diena).svente
              ? laisva(S.diena).pavadinimas : "laisva diena")}</span>` : ""}
      </h2>
      <span class="sp"></span>
      <button class="btn ghost" id="f-atlikti">${S.rodytiAtliktus ? "Slėpti atliktus" : "Rodyti atliktus"}</button>
    </div>
    ${pavėlavę.length ? `<div class="install on" style="background:rgba(248,81,73,.12);border-color:var(--bad)">
        <span>⚠</span><span class="sp">Turi <b>${pavėlavę.length}</b> neatliktus darbus iš praėjusių dienų</span>
      </div>
      ${grupe("Pavėluoti", pavėlavę, "darbuotojas", true)}` : ""}
    ${grupe(S.diena === TODAY ? "Šiandien" : "Tą dieną", dienos, "darbuotojas")}
    ${budejimuKortele(S.diena)}
    ${!dienos.length ? `<div class="empty"><div class="big">✓</div>Šią dieną tau priskirtų darbų nėra</div>` : ""}
  `;
}

function piesti() {
  const admin = Seansas.adminas();
  if (S.vaizdas === "naudotojai" && admin) { piestiNaudotojus(); return; }
  if (S.vaizdas === "ataskaita" && admin) { piestiAtaskaita(); return; }
  $("#turinys").innerHTML = admin ? koordinatoriausVaizdas() : darbuotojoVaizdas();
  $("#fab").style.display = admin ? "grid" : "none";
  $("#naudotojai-mygtukas").style.display = admin ? "grid" : "none";
  $("#ataskaitos-mygtukas").style.display = admin ? "grid" : "none";
  Pranesimai.busena().then(b => {
    const m = $("#pranesimu-mygtukas");
    if (!m) return;
    m.style.display = b === "negalima" ? "none" : "grid";
    m.innerHTML = b === "ijungta" ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>` : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/><path d="M3 3l18 18"/></svg>`;
    m.classList.toggle("ijungta", b === "ijungta");
    m.title = b === "ijungta" ? "Pranešimai įjungti" : "Įjungti pranešimus į telefoną";
    m.dataset.busena = b;
  });
  tvarkytiJuosta(false);
}

/* ---------- darbuotojų paskyros (tik administratoriui) ---------- */
async function piestiNaudotojus() {
  $("#fab").style.display = "none";
  const sar = await Naudotojai.sarasas();
  let supranesimais = new Set();
  if (LIVE) {
    const { data } = await Duomenys.sb.from("pranesimu_prenumeratos").select("darbuotojas");
    (data || []).forEach(p => supranesimais.add(p.darbuotojas));
  }
  $("#turinys").innerHTML = `
    <div class="bar">
      <h2>Darbuotojų paskyros</h2>
      <span class="sp"></span>
      <button class="btn ghost" data-vaizdas="darbai">← Atgal į darbus</button>
      <button class="btn ghost" id="bandomasis">Bandomasis pranešimas</button>
      <button class="btn" id="n-paskyra">+ Nauja paskyra</button>
    </div>
    <p class="place" style="margin-bottom:14px">
      Prisijungimo vardas sudaromas iš vardo ir pavardės: <b>vardas.pavarde</b>.
      Slaptažodį sukuria ir keičia tik administratorius — darbuotojas pats jo pakeisti negali.
    </p>
    <div class="cards">
      ${sar.map(n => `
        <article class="card${n.aktyvus ? "" : " dim"}">
          <div class="chead">
            <span class="av" style="width:34px;height:34px;font-size:12px">${inicialai(
              n.darbuotojas && zmogus(n.darbuotojas) ? zmogus(n.darbuotojas).vardas : "A A")}</span>
            <div style="flex:1">
              <div class="ctitle">${esc(n.vardas)}</div>
              <p class="place">
                ${n.darbuotojas && zmogus(n.darbuotojas) ? esc(zmogus(n.darbuotojas).vardas) : "—"} ·
                ${n.role === "administratorius" ? "administratorius" : "darbuotojas"}
                ${n.aktyvus ? "" : " · <b style='color:var(--bad)'>išjungta</b>"}
                · ${supranesimais.has(n.darbuotojas)
                    ? `<b style="color:var(--ok)">pranešimai įjungti</b>`
                    : `<b style="color:var(--warn)">pranešimai neįjungti</b>`}
              </p>
            </div>
          </div>
          <div class="cfoot">
            <span class="sp"></span>
            <button class="act" data-nveiksmas="slaptazodis" data-n="${esc(n.vardas)}">Keisti slaptažodį</button>
            <button class="act" data-nveiksmas="perjungti" data-n="${esc(n.vardas)}">
              ${n.aktyvus ? "Išjungti" : "Įjungti"}
            </button>
            <button class="act del" data-nveiksmas="trinti" data-n="${esc(n.vardas)}">Ištrinti</button>
          </div>
        </article>`).join("")}
    </div>`;
  window.__naudotojai = sar;
}

/* ---------- pranešimai ---------- */
function toast(txt) {
  if (!txt) return;
  const esami = $("#toasts").children;
  while (esami.length >= 3) esami[0].remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<b>Atnaujinta.</b> ${esc(txt)}`;
  $("#toasts").appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

/* =======================================================================
   ĮVYKIAI
   ===================================================================== */
document.addEventListener("click", async e => {
  const _b = e.target.closest("button");
  const _id = _b ? _b.id : (e.target.id || "");
  const d = e.target.closest("[data-diena]");
  if (d) { S.diena = d.dataset.diena; piesti(); return; }

  const sl = e.target.closest("[data-slinkti]");
  if (sl) {
    const j = document.getElementById("juosta");
    if (j) j.scrollBy({ left: Number(sl.dataset.slinkti) * 260, behavior: "smooth" });
    return;
  }

  const v = e.target.closest("[data-veiksmas]");
  if (v && v.tagName === "BUTTON") {
    const id = v.dataset.id;
    if (v.dataset.veiksmas === "priskirti") { atidarytiPriskyrima(id); return; }
    const u = Duomenys.uzduotys.find(x => x.id === id);
    if (v.dataset.veiksmas === "redaguoti") { atidarytiForma(id); return; }
    if (v.dataset.veiksmas === "perkelti") { atidarytiPerkelima(id); return; }
    if (v.dataset.veiksmas === "trinti")   { atidarytiTrynima(id); return; }
    if (v.dataset.veiksmas === "pradeti")
      await Duomenys.irasyti(id, { busena: "vykdoma" }, `${u.uzduotis} — pradėta`);
    if (v.dataset.veiksmas === "atlikti")  await Duomenys.pazymeti(id, true);
    if (v.dataset.veiksmas === "atzymeti") await Duomenys.pazymeti(id, false);
    piesti(); return;
  }

  if (_id === "f-atlikti") { S.rodytiAtliktus = !S.rodytiAtliktus; piesti(); return; }
  if (_id === "tema") { temaKeisti(); return; }
  if (_id === "fab") { atidarytiForma(null); return; }
  if (_id === "naujas-budejimas") { atidarytiBudejima(null); return; }
  if (_id === "bud-atsaukti" || _id === "ovl-bud") { $("#ovl-bud").classList.remove("on"); return; }
  if (_id === "bud-irasyti") { await issaugotiBudejima(); return; }

  const bv = e.target.closest("[data-bveiksmas]");
  if (bv) {
    if (bv.dataset.bveiksmas === "redaguoti") atidarytiBudejima(bv.dataset.id);
    if (bv.dataset.bveiksmas === "trinti") { atidarytiTrynima(bv.dataset.id); }
    return;
  }
  if (_id === "atsaukti" || _id === "ovl") { $("#ovl").classList.remove("on"); return; }
  if (_id === "pr-atsaukti" || _id === "ovl-pr") { $("#ovl-pr").classList.remove("on"); return; }
  if (_id === "pr-irasyti") { await issaugotiPriskyrima(); return; }
  if (_id === "pk-atsaukti" || _id === "ovl-pk") { $("#ovl-pk").classList.remove("on"); return; }
  const pk = e.target.closest("[data-pk]");
  if (pk) {
    $("#pk-data").value = pk.dataset.pk;
    const l = laisva(pk.dataset.pk);
    $("#pk-ispejimas").innerHTML = l
      ? `Dėmesio: ${esc(l.svente ? l.pavadinimas + " — valstybės šventė" : "sekmadienis arba pirmadienis, komandos laisva diena")}`
      : "";
    return;
  }
  if (_id === "pk-irasyti") { await issaugotiPerkelima(); return; }
  if (_id === "tr-atsaukti" || _id === "ovl-tr") { $("#ovl-tr").classList.remove("on"); return; }
  if (_id === "tr-trinti") {
    await Duomenys.salinti(trinama);
    $("#ovl-tr").classList.remove("on");
    piesti(); return;
  }
});

document.addEventListener("change", async e => {
  const _id = e.target.id || "";
  if (e.target.matches('.pchk input')) { e.target.closest('.pchk').classList.toggle('on', e.target.checked); }
  if (_id === "pk-data") {
    const l = laisva(e.target.value);
    $("#pk-ispejimas").innerHTML = l
      ? `Dėmesio: ${esc(l.svente ? l.pavadinimas + " — valstybės šventė" : "sekmadienis arba pirmadienis, komandos laisva diena")}`
      : "";
    return;
  }
  if (_id === "n-data") {
    const l = laisva(e.target.value);
    $("#n-ispejimas").innerHTML = l
      ? `Dėmesio: ${esc(l.svente ? l.pavadinimas + " — valstybės šventė" : "sekmadienis arba pirmadienis, komandos laisva diena")}`
      : "";
    return;
  }
  if (_id === "f-atsakingas") { S.filtras = e.target.value; piesti(); return; }

  const v = e.target.closest("[data-veiksmas]");
  if (v && v.tagName === "SELECT") {
    const id = v.dataset.id;
    const u = Duomenys.uzduotys.find(x => x.id === id);
    if (v.dataset.veiksmas === "busena") {
      await Duomenys.irasyti(id, {
        busena: v.value,
        atlikta_data: v.value === "atlikta" ? TODAY : null
      }, `${u.uzduotis} — ${BUSENOS[v.value].toLowerCase()}`);
      if (v.value === "nukelta" && atsak(u).length)
        Pranesimai.siusti(id, "atsaukta");
    }
    piesti();
  }
});

/* ---------- kelių atsakingų priskyrimas ---------- */
let priskiriama = null;

function zmoniuVarneles(pazymeti, vardas) {
  return `<div class="people">` + ZMONES.map(p => `
    <label class="pchk${pazymeti.includes(p.id) ? " on" : ""}">
      <input type="checkbox" name="${vardas}" value="${p.id}"${pazymeti.includes(p.id) ? " checked" : ""}>
      <span class="av">${inicialai(p.vardas)}</span>
      <span class="pv">${esc(p.vardas)}</span>
    </label>`).join("") + `</div>`;
}

function atidarytiPriskyrima(id) {
  priskiriama = id;
  const u = Duomenys.uzduotys.find(x => x.id === id);
  $("#pr-uzduotis").textContent = u.uzduotis;
  $("#pr-sarasas").innerHTML = zmoniuVarneles(atsak(u), "pr");
  $("#ovl-pr").classList.add("on");
}

async function issaugotiPriskyrima() {
  const u = Duomenys.uzduotys.find(x => x.id === priskiriama);
  const kas = [...document.querySelectorAll('#pr-sarasas input:checked')].map(i => i.value);
  const nauji = kas.filter(x => !atsak(u).includes(x));
  await Duomenys.irasyti(priskiriama, {
    atsakingi: kas,
    busena: kas.length && u.busena === "nauja" ? "priskirta" : (!kas.length && u.busena === "priskirta" ? "nauja" : u.busena)
  }, `${u.uzduotis} — ${kas.length ? "priskirta: " + kas.map(pavarde).join(", ") : "atsakingi pašalinti"}`);
  if (nauji.length) Pranesimai.siusti(priskiriama, "priskirta", nauji);
  $("#ovl-pr").classList.remove("on");
  piesti();
}

/* ---------- perkėlimas į kitą dieną ---------- */
let perkeliama = null;
/* artimiausia diena, kuri nėra laisvadienis ar šventė */
function kitaDarboDiena(nuo) {
  let d = pridetiDienas(nuo, 1);
  for (let i = 0; i < 30 && laisva(d); i++) d = pridetiDienas(d, 1);
  return d;
}

function atidarytiPerkelima(id) {
  perkeliama = id;
  const u = Duomenys.uzduotys.find(x => x.id === id);
  $("#pk-uzduotis").textContent = u.uzduotis;
  $("#pk-data").value = u.data || "";
  $("#pk-laikas").value = u.laikas ? String(u.laikas).slice(0, 5) : "";
  $("#pk-ispejimas").innerHTML = "";
  $("#pk-greiti").innerHTML = `
    <button type="button" class="act" data-pk="${pridetiDienas(u.data || TODAY, 1)}">Rytoj</button>
    <button type="button" class="act" data-pk="${kitaDarboDiena(u.data || TODAY)}">Kitą darbo dieną</button>
    <button type="button" class="act" data-pk="${pridetiDienas(u.data || TODAY, 7)}">Po savaitės</button>`;
  $("#ovl-pk").classList.add("on");
}
async function issaugotiPerkelima() {
  const u = Duomenys.uzduotys.find(x => x.id === perkeliama);
  const nd = $("#pk-data").value, nl = $("#pk-laikas").value || null;
  if (!nd) { $("#pk-ispejimas").innerHTML = "Data privaloma"; return; }
  await Duomenys.irasyti(perkeliama, { data: nd, laikas: nl },
    `${u.uzduotis} — perkelta į ${ilgaData(nd)}${nl ? ", " + nl : ""}`);
  if (atsak(u).length) Pranesimai.siusti(perkeliama, "laikas");
  $("#ovl-pk").classList.remove("on");
  piesti();
}

/* ---------- trynimas ---------- */
let trinama = null;
function atidarytiTrynima(id) {
  trinama = id;
  const u = Duomenys.uzduotys.find(x => x.id === id);
  $("#tr-uzduotis").textContent = u.uzduotis;
  $("#ovl-tr").classList.add("on");
}

/* ---------- budėjimo forma ---------- */
let redaguojamasBudejimas = null;

function atidarytiBudejima(id) {
  const u = id ? Duomenys.uzduotys.find(x => x.id === id) : null;
  redaguojamasBudejimas = u ? u.id : null;
  $("#bud-antraste").textContent = u ? "Redaguoti budėjimą" : "Naujas budėjimas";
  $("#bud-data").value = u ? u.data : S.diena;
  $("#bud-laikas").value = u && u.laikas ? String(u.laikas).slice(0, 5) : "";
  $("#bud-renginys").value = u ? u.uzduotis : "";
  $("#bud-ispejimas").innerHTML = "";
  $("#bud-kas").innerHTML = zmoniuVarneles(u ? atsak(u) : [], "bud");
  $("#ovl-bud").classList.add("on");
  setTimeout(() => $("#bud-renginys").focus(), 50);
}

async function issaugotiBudejima() {
  const data = $("#bud-data").value;
  const renginys = $("#bud-renginys").value.trim();
  if (!data || !renginys) {
    $("#bud-ispejimas").innerHTML = "Reikia datos ir renginio pavadinimo";
    return;
  }
  const kas = [...document.querySelectorAll('#bud-kas input:checked')].map(i => i.value);
  const laikas = $("#bud-laikas").value || null;

  if (redaguojamasBudejimas) {
    const senas = Duomenys.uzduotys.find(x => x.id === redaguojamasBudejimas);
    const nauji = kas.filter(x => !atsak(senas).includes(x));
    await Duomenys.irasyti(redaguojamasBudejimas,
      { data, laikas, uzduotis: renginys, atsakingi: kas },
      `Budėjimas — ${renginys}`);
    if (nauji.length) Pranesimai.siusti(redaguojamasBudejimas, "priskirta", nauji);
  } else {
    const t = {
      id: "b" + Date.now(), tipas: "budejimas",
      data, laikas, vieta: "", renginys: "", uzduotis: renginys,
      pastaba: "", budejimas: "", atsakingi: kas,
      busena: kas.length ? "priskirta" : "nauja", atlikta_data: null
    };
    await Duomenys.prideti(t);
    if (kas.length) Pranesimai.siusti(t.id, "priskirta", kas);
  }
  redaguojamasBudejimas = null;
  $("#ovl-bud").classList.remove("on");
  piesti();
}

/* ---------- darbo forma: naujas arba redagavimas ---------- */
let redaguojamas = null;

function atidarytiForma(id) {
  const u = id ? Duomenys.uzduotys.find(x => x.id === id) : null;
  redaguojamas = u ? u.id : null;
  $("#formos-antraste").textContent = u ? "Redaguoti darbą" : "Naujas darbas";
  $("#n-irasyti").textContent = u ? "Išsaugoti" : "Įrašyti";
  $("#n-data").value = u ? (u.data || "") : S.diena;
  $("#n-uzduotis").value = u ? u.uzduotis : "";
  $("#n-vieta").value = u ? (u.vieta || "") : "";
  $("#n-laikas").value = u && u.laikas ? String(u.laikas).slice(0, 5) : "";
  $("#n-ispejimas").innerHTML = "";
  $("#n-atsakingas").innerHTML = zmoniuVarneles(u ? atsak(u) : [], "n");
  $("#ovl").classList.add("on");
  setTimeout(() => $("#n-uzduotis").focus(), 50);
}

document.addEventListener("submit", async e => {
  e.preventDefault();
  if (e.target.id !== "forma") return;
  if (!$("#n-data").value) {
    $("#n-ispejimas").innerHTML = "Data privaloma — darbas be datos neįvedamas";
    return;
  }
  const t = {
    id: redaguojamas || ("u" + Date.now()),
    data: $("#n-data").value,
    laikas: $("#n-laikas").value || null,
    vieta: $("#n-vieta").value.trim(),
    renginys: redaguojamas ? (Duomenys.uzduotys.find(x => x.id === redaguojamas) || {}).renginys || "" : "",
    uzduotis: $("#n-uzduotis").value.trim(),
    pastaba: "",
    budejimas: "",
    atsakingi: [...document.querySelectorAll('#n-atsakingas input:checked')].map(i => i.value),
    busena: document.querySelector('#n-atsakingas input:checked') ? "priskirta" : "nauja",
    atlikta_data: null
  };
  if (!t.uzduotis) {
    $("#n-ispejimas").innerHTML = "Įrašyk, ką reikia padaryti";
    return;
  }

  if (redaguojamas) {
    const senas = Duomenys.uzduotys.find(x => x.id === redaguojamas);
    const nauji = t.atsakingi.filter(x => !atsak(senas).includes(x));
    const laikasPakito = (senas.data !== t.data) ||
      (String(senas.laikas || "").slice(0, 5) !== (t.laikas || ""));
    await Duomenys.irasyti(redaguojamas, {
      data: t.data, laikas: t.laikas, vieta: t.vieta, renginys: t.renginys,
      uzduotis: t.uzduotis, atsakingi: t.atsakingi,
      busena: t.atsakingi.length && senas.busena === "nauja" ? "priskirta"
            : (!t.atsakingi.length && senas.busena === "priskirta" ? "nauja" : senas.busena)
    }, `${t.uzduotis} — pakeista`);
    if (nauji.length) Pranesimai.siusti(redaguojamas, "priskirta", nauji);
    else if (laikasPakito && t.atsakingi.length)
      Pranesimai.siusti(redaguojamas, "laikas");
  } else {
    await Duomenys.prideti(t);
    if (t.atsakingi.length) Pranesimai.siusti(t.id, "naujas");
  }

  redaguojamas = null;
  $("#ovl").classList.remove("on");
  piesti();
});

/* ---------- diegimas į telefoną ---------- */
let diegimas = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); diegimas = e;
  $("#install").classList.add("on");
});
document.addEventListener("click", async e => {
  const _b = e.target.closest("button");
  const _id = _b ? _b.id : (e.target.id || "");
  if (_id === "install-btn" && diegimas) {
    diegimas.prompt(); diegimas = null; $("#install").classList.remove("on");
  }
  if (_id === "install-x") $("#install").classList.remove("on");
});

/* ---------- pranešimai į telefoną ---------- */
const Pranesimai = {
  raktas() {
    const b = (CFG.vapidPublic || "").replace(/-/g, "+").replace(/_/g, "/");
    const pad = "=".repeat((4 - b.length % 4) % 4);
    const raw = atob(b + pad);
    return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
  },

  galima() {
    return LIVE && "serviceWorker" in navigator && "PushManager" in window && CFG.vapidPublic;
  },

  async busena() {
    if (!this.galima()) return "negalima";
    if (Notification.permission === "denied") return "uzdrausta";
    try {
      const reg = await navigator.serviceWorker.ready;
      const s = await reg.pushManager.getSubscription();
      return s ? "ijungta" : "isjungta";
    } catch (e) { return "isjungta"; }
  },

  async ijungti() {
    if (!this.galima()) { pagalbosLangas("nepalaiko"); return; }
    if (Notification.permission === "denied") { pagalbosLangas("uzdrausta"); return; }
    let leidimas;
    try { leidimas = await Notification.requestPermission(); }
    catch (e) { pagalbosLangas("uzdrausta"); return; }
    if (leidimas !== "granted") { pagalbosLangas("uzdrausta"); return; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: this.raktas()
    });
    const j = sub.toJSON();
    const { data: { user } } = await Duomenys.sb.auth.getUser();
    const { error } = await Duomenys.sb.from("pranesimu_prenumeratos").upsert({
      darbuotojas: Seansas.as.darbuotojas,
      naudotojas: user.id,
      endpoint: j.endpoint,
      p256dh: j.keys.p256dh,
      auth: j.keys.auth
    }, { onConflict: "endpoint" });
    toast(error ? "Nepavyko įjungti: " + error.message : "Pranešimai įjungti");
    piesti();
  },

  async isjungti() {
    const reg = await navigator.serviceWorker.ready;
    const s = await reg.pushManager.getSubscription();
    if (s) {
      await Duomenys.sb.from("pranesimu_prenumeratos").delete().eq("endpoint", s.endpoint);
      await s.unsubscribe();
    }
    toast("Pranešimai išjungti");
    piesti();
  },

  /* siunčiama tik tada, kai tai tikrai svarbu */
  async siusti(uzduotis_id, priezastis, kam) {
    if (!LIVE || !Seansas.adminas()) return;
    try {
      const { data, error } = await Duomenys.sb.functions.invoke("pranesimai", {
        body: { uzduotis_id, priezastis, kam: kam || null }
      });
      if (error) {
        if (error.context && error.context.status === 401)
          toast("Sesija pasibaigė — prisijunk iš naujo, kad veiktų pranešimai");
        return;
      }
      if (data && data.issiusta) {
        toast(`Pranešimas išsiųstas (${data.issiusta})`);
      } else if (data && data.beprenumeratos && data.beprenumeratos.length) {
        toast("Pranešimų negaus: " + data.beprenumeratos.join(", ") +
              " — jie dar neįjungę pranešimų telefone");
      }
    } catch (e) {}
  },

  /* bandomasis pranešimas sau */
  async bandymas() {
    const { data, error } = await Duomenys.sb.functions.invoke("pranesimai", {
      body: { testas: true }
    });
    toast(error ? "Nepavyko: " + error.message
                : (data && data.issiusta ? `Bandomasis pranešimas išsiųstas (${data.issiusta})`
                                         : "Šiame įrenginyje pranešimai neįjungti"));
  },

  skubu(data) {
    return data === TODAY || data === pridetiDienas(TODAY, 1);
  }
};

/* ---------- pagalba, kai pranešimų įjungti nepavyksta ---------- */
function pagalbosLangas(kodas) {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const idiegta = window.matchMedia("(display-mode: standalone)").matches ||
                  window.navigator.standalone === true;

  let turinys;
  if (kodas === "nepalaiko" && ios && !idiegta) {
    turinys = `
      <p>„iPhone“ pranešimus leidžia tik tada, kai programėlė įdiegta į pagrindinį ekraną.</p>
      <ol>
        <li>Atidaryk šį adresą per <b>Safari</b> (ne Chrome).</li>
        <li>Apačioje paspausk dalijimosi mygtuką.</li>
        <li>Pasirink <b>„Į pagrindinį ekraną“</b>.</li>
        <li>Atidaryk programėlę nuo ikonos ir vėl paspausk varpelį.</li>
      </ol>`;
  } else if (kodas === "nepalaiko") {
    turinys = `
      <p>Ši naršyklė pranešimų nepalaiko arba programėlė atidaryta ne per ją.</p>
      <ol>
        <li>Atidaryk adresą per <b>Chrome</b> arba <b>Samsung Internet</b>.</li>
        <li>Meniu (trys taškeliai) → <b>„Įdiegti programėlę“</b> arba „Pridėti prie pagrindinio ekrano“.</li>
        <li>Atidaryk nuo ikonos ir paspausk varpelį.</li>
      </ol>`;
  } else {
    turinys = `
      <p>Pranešimai šiam adresui uždrausti. Telefone reikia juos leisti rankomis —
         dažniausiai užtenka pirmo žingsnio.</p>
      <p><b>Chrome (Samsung, Xiaomi ir kt.)</b></p>
      <ol>
        <li>Meniu (trys taškeliai) → <b>Nustatymai</b> → <b>Svetainių nustatymai</b> → <b>Pranešimai</b>.</li>
        <li>Sąraše susirask <b>sauliuslisauskas.github.io</b> ir pasirink <b>Leisti</b>.</li>
      </ol>
      <p><b>Samsung Internet</b></p>
      <ol>
        <li>Meniu → <b>Nustatymai</b> → <b>Svetainės ir atsisiuntimai</b> → <b>Pranešimai</b> → leisti šiam adresui.</li>
      </ol>
      <p><b>Jei vis tiek neateina</b></p>
      <ol>
        <li>Telefono <b>Nustatymai</b> → <b>Programos</b> → „MKC darbai“ arba „Chrome“ → <b>Pranešimai</b> → įjungti.</li>
        <li>Samsung: <b>Nustatymai</b> → <b>Baterija</b> → <b>Foninio naudojimo apribojimai</b> →
            patikrinti, kad programėlės nebūtų tarp „miegančių“.</li>
      </ol>`;
  }

  $("#pagalbos-turinys").innerHTML = turinys;
  $("#ovl-pagalba").classList.add("on");
}

/* ---------- prisijungimo ekranas ---------- */
function rodytiPrisijungima(klaida) {
  $("#programa").style.display = "none";
  $("#prisijungimas").style.display = "flex";
  $("#pj-klaida").textContent = klaida || "";
  $("#pj-demo").style.display = LIVE ? "none" : "block";
}

async function bandytiPrisijungti() {
  const v = $("#pj-vardas").value.trim();
  const sl = $("#pj-slaptazodis").value;
  if (!v || !sl) { $("#pj-klaida").textContent = "Įvesk prisijungimo vardą ir slaptažodį"; return; }
  $("#pj-mygtukas").disabled = true;
  const klaida = await Seansas.prisijungti(v, sl);
  $("#pj-mygtukas").disabled = false;
  if (klaida) { $("#pj-klaida").textContent = klaida; return; }
  await paleistiPrograma();
}

async function paleistiPrograma() {
  await Duomenys.pradetiLive();
  $("#prisijungimas").style.display = "none";
  $("#programa").style.display = "block";
  S.role = Seansas.adminas() ? "koordinatorius" : Seansas.as.darbuotojas;
  S.vaizdas = "darbai";
  const z = Seansas.as.darbuotojas && zmogus(Seansas.as.darbuotojas);
  $("#kas-prisijunges").innerHTML =
    `<span class="av">${inicialai(z ? z.vardas : "A A")}</span>
     <span class="pj-vardas">${esc(z ? z.vardas : Seansas.as.vardas)}</span>
     <span class="pj-role">${Seansas.adminas() ? "administratorius" : "darbuotojas"}</span>`;
  piesti();
}

document.addEventListener("click", async e => {
  const _b = e.target.closest("button");
  const _id = _b ? _b.id : (e.target.id || "");
  if (_id === "pj-mygtukas") { await bandytiPrisijungti(); return; }
  if (_id === "atsijungti") { await Seansas.atsijungti(); location.reload(); return; }
  if (_id === "naudotojai-mygtukas") { S.vaizdas = "naudotojai"; piesti(); return; }
  if (_id === "ataskaitos-mygtukas") { S.vaizdas = "ataskaita"; piesti(); return; }
  if (_id === "pranesimu-mygtukas") {
    if (_b && _b.dataset.busena === "ijungta") await Pranesimai.isjungti();
    else await Pranesimai.ijungti();
    return;
  }

  const vz = e.target.closest("[data-vaizdas]");
  if (vz) { S.vaizdas = vz.dataset.vaizdas; piesti(); return; }

  const nv = e.target.closest("[data-nveiksmas]");
  if (nv) {
    const n = (window.__naudotojai || []).find(x => x.vardas === nv.dataset.n);
    if (!n) return;
    if (nv.dataset.nveiksmas === "slaptazodis") {
      naudotojasRedaguojamas = n;
      $("#sl-vardas").textContent = n.vardas;
      $("#sl-slaptazodis").value = sugalvotiSlaptazodi();
      $("#sl-klaida").textContent = "";
      $("#ovl-sl").classList.add("on");
    }
    if (nv.dataset.nveiksmas === "perjungti") {
      await Naudotojai.perjungti(n);
      piesti();
    }
    if (nv.dataset.nveiksmas === "trinti") {
      naudotojasRedaguojamas = n;
      const neatlikti = n.darbuotojas
        ? Duomenys.uzduotys.filter(u => atsak(u).includes(n.darbuotojas) && u.busena !== "atlikta")
        : [];
      $("#nt-vardas").textContent = n.vardas;
      $("#nt-kliutis").innerHTML = neatlikti.length
        ? `Šiam darbuotojui priskirti <b>${neatlikti.length}</b> neatlikti darbai.
           Pirma perskirk juos kitam — kitaip liktų be šeimininko.`
        : "";
      $("#nt-trinti").style.display = neatlikti.length ? "none" : "inline-flex";
      $("#ovl-nt").classList.add("on");
    }
  }
});

document.addEventListener("keydown", e => {
  if (e.key === "Enter" && $("#prisijungimas").style.display !== "none") bandytiPrisijungti();
});

/* ---------- naujos paskyros ir slaptažodžio langai ---------- */
let naudotojasRedaguojamas = null;

document.addEventListener("click", async e => {
  const _b = e.target.closest("button");
  const _id = _b ? _b.id : (e.target.id || "");
  if (_id === "bandomasis") { await Pranesimai.bandymas(); return; }
  if (_id === "pagalba-gerai" || _id === "ovl-pagalba") { $("#ovl-pagalba").classList.remove("on"); return; }
  if (_id === "pagalba-pranesimai") { pagalbosLangas("uzdrausta"); return; }
  if (_id === "n-paskyra") {
    $("#np-vardas").value = "";
    $("#np-slaptazodis").value = sugalvotiSlaptazodi();
    $("#np-klaida").textContent = "";
    $("#np-prisijungimas").textContent = "—";
    $("#ovl-np").classList.add("on");
    return;
  }
  if (_id === "np-atsaukti" || _id === "ovl-np") { $("#ovl-np").classList.remove("on"); return; }
  if (_id === "sl-atsaukti" || _id === "ovl-sl") { $("#ovl-sl").classList.remove("on"); return; }
  if (_id === "nt-atsaukti" || _id === "ovl-nt") { $("#ovl-nt").classList.remove("on"); return; }
  if (_id === "nt-trinti") {
    const r = await Naudotojai.istrinti(naudotojasRedaguojamas);
    $("#ovl-nt").classList.remove("on");
    if (r && r.klaida) toast("Nepavyko ištrinti: " + r.klaida);
    else toast(`Paskyra ${naudotojasRedaguojamas.vardas} ištrinta`);
    piesti();
    return;
  }
  if (_id === "np-generuoti") { $("#np-slaptazodis").value = sugalvotiSlaptazodi(); return; }
  if (_id === "sl-generuoti") { $("#sl-slaptazodis").value = sugalvotiSlaptazodi(); return; }

  if (_id === "np-irasyti") {
    const pilnas = $("#np-vardas").value.trim();
    const sl = $("#np-slaptazodis").value.trim();
    if (!pilnas || sl.length < 6) {
      $("#np-klaida").textContent = "Reikia vardo, pavardės ir bent 6 ženklų slaptažodžio"; return;
    }
    const r = await Naudotojai.sukurti({
      pilnasVardas: pilnas,
      role: $("#np-role").value,
      slaptazodis: sl
    });
    if (r && r.klaida) { $("#np-klaida").textContent = r.klaida; return; }
    $("#ovl-np").classList.remove("on");
    toast(`Sukurta paskyra ${prisijungimoVardas(pilnas)}`);
    piesti();
    return;
  }

  if (_id === "sl-irasyti") {
    const sl = $("#sl-slaptazodis").value.trim();
    if (sl.length < 6) { $("#sl-klaida").textContent = "Bent 6 ženklai"; return; }
    const r = await Naudotojai.keistiSlaptazodi(naudotojasRedaguojamas, sl);
    if (r && r.klaida) { $("#sl-klaida").textContent = r.klaida; return; }
    $("#ovl-sl").classList.remove("on");
    toast(`Naujas slaptažodis naudotojui ${naudotojasRedaguojamas.vardas}`);
    return;
  }
});

document.addEventListener("input", e => {
  const _id = e.target.id || "";
  if (_id === "np-vardas")
    $("#np-prisijungimas").textContent = e.target.value.trim()
      ? prisijungimoVardas(e.target.value) : "—";
});

/* pasikeitus dienai (programėlė lieka atverta per naktį) — uždaryti vakarykščius budėjimus */
let paskutineDienosPatikra = TODAY;
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || !Seansas.as) return;
  const d = iso(new Date());
  if (d === paskutineDienosPatikra) return;
  paskutineDienosPatikra = d;
  const n = await Duomenys.uzdarytiBudejimus();
  if (LIVE && n) await Duomenys.perkrauti();
  piesti();
});

/* ---------- paleidimas ---------- */
(async function start() {
  temaPradzia();
  const l = $("#live");
  l.innerHTML = LIVE
    ? `<span class="dot" title="Realus laikas"></span><span class="live-txt">Realus laikas</span>`
    : `<span class="dot demo" title="Demonstracinis režimas"></span><span class="live-txt">Demonstracinis režimas</span>`;
  await Duomenys.start(z => { if (Seansas.as) { piesti(); toast(z); } });
  const yra = await Seansas.atkurti();
  if (yra) await paleistiPrograma(); else rodytiPrisijungima();

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
})();

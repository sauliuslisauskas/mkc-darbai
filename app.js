/* =======================================================================
   MKC DARBAI — ūkio ir renginių darbų programėlė
   Duomenys — bendroje Supabase duomenų bazėje; pakeitimai pasiekia
   visus telefonus realiu laiku. Veikimui reikia config.js su Supabase
   adresu ir raktu.
   ===================================================================== */

const CFG = window.MKC_CONFIG || {};
const SUKONFIGURUOTA = Boolean(CFG.url && CFG.anonKey);

const BUSENOS = {
  nauja:     "Nauja",
  priskirta: "Priskirta",
  vykdoma:   "Vykdoma",
  atlikta:   "Atlikta",
  nukelta:   "Nukelta"
};

/* Darbuotojai imami iš duomenų bazės — jie atsiranda kuriant paskyras. */
let ZMONES = [];

/* Administracijos skirtos nedarbo dienos: { "2027-01-04": { priezastis, sukure } } */
let NEDARBO = {};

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
/* antraštės data: „Šiandien: gruodžio 22 d., antradienis“ */
function antrasteData(isoStr) {
  const pries = isoStr === TODAY ? "Šiandien: "
    : isoStr === pridetiDienas(TODAY, 1) ? "Rytoj: "
    : isoStr === pridetiDienas(TODAY, -1) ? "Vakar: " : "";
  return pries + ilgaData(isoStr);
}

/* administracijos skirtos nedarbo dienos pranešimas */
function nedarboJuosta(diena) {
  const n = NEDARBO[diena];
  if (!n) return "";
  return `<div class="nedarbo-pranesimas">
    <span class="np-zenklas">★</span>
    <div>
      <b>Marijampolės kultūros centro administracijos sprendimu
      darbuotojams skiriama nedarbo diena</b>
      ${n.priezastis ? `<div class="np-priezastis">${esc(n.priezastis)}</div>` : ""}
    </div>
  </div>`;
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
  if (NEDARBO[isoStr])
    return { svente: false, administracija: true, pavadinimas: "nedarbo diena" };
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

/* =======================================================================
   DUOMENŲ SLUOKSNIS
   ===================================================================== */
const Duomenys = {
  uzduotys: [],
  sb: null,

  async start(onChange) {
    this.onChange = onChange;
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    this.sb = createClient(CFG.url, CFG.anonKey);
    // duomenys kraunami tik prisijungus — be prisijungimo teisės jų neduoda
  },

  /* iškviečiama po sėkmingo prisijungimo */
  async pradetiLive() {
    if (this.gyvai) return;
    this.gyvai = true;
    await this.darbuotojai();
    await this.nedarboDienos();
    await this.uzdarytiBudejimus();
    await this.perkrauti();
    this.sb.channel("uzduotys-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "uzduotys" }, p => {
        this.pritaikyti(p);
        this.onChange(this.zinute(p));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "nedarbo_dienos" }, async () => {
        await this.nedarboDienos();
        piesti();
      })
      .subscribe();
  },

  /* darbuotojų sąrašas = paskyrų savininkai */
  async nedarboDienos() {
    const { data } = await this.sb.from("nedarbo_dienos").select("data, priezastis, sukure");
    if (!data) return;
    NEDARBO = {};
    data.forEach(d => { NEDARBO[d.data] = { priezastis: d.priezastis, sukure: d.sukure }; });
  },

  async skelbtiNedarbo(diena, priezastis) {
    const { error } = await this.sb.from("nedarbo_dienos")
      .insert({ data: diena, priezastis: priezastis || null, sukure: Seansas.as ? Seansas.as.vardas : null });
    if (error) { toast("Nepavyko: " + error.message); return false; }
    await this.nedarboDienos();
    return true;
  },

  async atsauktiNedarbo(diena) {
    const { error } = await this.sb.from("nedarbo_dienos").delete().eq("data", diena);
    if (error) { toast("Nepavyko: " + error.message); return false; }
    await this.nedarboDienos();
    return true;
  },

  async darbuotojai() {
    const { data } = await this.sb.from("darbuotojai")
      .select("id, vardas, aktyvus").order("vardas");
    if (data) ZMONES = data.filter(d => d.aktyvus !== false)
      .map(d => ({ id: d.id, vardas: d.vardas }));
  },

  /* pasibaigusios dienos budėjimai automatiškai tampa įvykdyti */
  async uzdarytiBudejimus() {
    const { data, error } = await this.sb.rpc("uzdaryti_budejimus");
    return error ? 0 : (data || 0);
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
    await this.sb.from("uzduotys").update(patch).eq("id", id);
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
    const { error } = await this.sb.rpc("pazymeti", { p_id: id, p_atlikta: atlikta });
    if (error) { toast("Nepavyko pažymėti: " + error.message); await this.perkrauti(); }
  },

  async salinti(id) {
    const u = this.uzduotys.find(x => x.id === id);
    this.uzduotys = this.uzduotys.filter(x => x.id !== id);
    await this.sb.from("uzduotys").delete().eq("id", id);
  },

  async prideti(t) {
    this.uzduotys.push(t);
    await this.sb.from("uzduotys").insert(t);
  },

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
  dienuAtgal: null,                // kiek dienų atgal juostoje
  visasMenuo: false,               // administratoriaus perjungiklis: visos mėnesio dienos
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

  const visiIvykdyti = diena < TODAY;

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
          ${irasai.map(u => eilute(u.laikas, u.uzduotis, atsak(u), u.id, u.busena === "atlikta" || u.data < TODAY)).join("")}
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
/* nuo kada pradedama juosta: visiems — viena praėjusi diena;
   administratorius mygtuku gali atverti visas mėnesio dienas */
function juostosPradzia() {
  if (!Seansas.adminas() || !S.visasMenuo) return -1;
  if (S.dienuAtgal !== null) return S.dienuAtgal;
  const dt = new Date(TODAY + "T12:00:00");
  S.dienuAtgal = Math.min(-1, -(dt.getDate() - 1));
  return S.dienuAtgal;
}

function dienuMygtukai() {
  let h = "";
  for (let i = juostosPradzia(); i < S.dienos; i++) {
    const d = pridetiDienas(TODAY, i);
    const dt = new Date(d + "T12:00:00");
    const menPradzia = dt.getDate() === 1;
    const kiek = Duomenys.uzduotys.filter(u =>
      yraDarbas(u) && u.data === d && u.busena !== "atlikta" &&
      (Seansas.adminas() || atsak(u).includes(S.role))).length;
    const l = laisva(d);
    const zyme = kiek ? kiek + " d." : (l && l.svente ? esc(l.pavadinimas.split(" ")[0]) : "&nbsp;");
    const menPav = MEN[dt.getMonth()].slice(0, 3).replace(/^./, c => c.toUpperCase());
    h += `<button class="day${d === TODAY ? " today" : ""}${l ? " off" : ""}${
            l && l.administracija ? " adm" : ""}${
            menPradzia ? " men-pradzia" : ""}${d < TODAY ? " praeita" : ""}" data-diena="${d}"
            ${menPradzia ? `data-menpav="${menPav}"` : ""}
            aria-selected="${d === S.diena}" title="${l ? esc(l.pavadinimas) : ""}">
            <span>${SAVAITE[dt.getDay()]}</span><b>${dt.getDate()}</b>
            <em>${zyme}</em>
          </button>`;
  }
  return h;
}

function dienuJuosta() {
  const jungiklis = Seansas.adminas()
    ? `<button class="arrow menuo${S.visasMenuo ? " on" : ""}" id="men-jungiklis"
         title="${S.visasMenuo ? "Rodyti nuo šiandien" : "Rodyti visas mėnesio dienas"}"
         aria-pressed="${S.visasMenuo}">MĖN</button>`
    : "";
  return `
    <div class="strip">
      ${jungiklis}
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
    // administratorius gali slinkti ir atgal — į praėjusius mėnesius
    if (Seansas.adminas() && S.visasMenuo && j.scrollLeft < 300 && S.dienuAtgal > -400) {
      const plotisPries = j.scrollWidth;
      S.dienuAtgal -= 30;
      const pad = j.scrollLeft;
      j.innerHTML = dienuMygtukai();
      j.scrollLeft = pad + (j.scrollWidth - plotisPries);
      S.slinktis = j.scrollLeft;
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
      <h2>${antrasteData(S.diena)}
        ${laisva(S.diena)
          ? `<span class="laisva${laisva(S.diena).administracija ? " adm" : ""}">${
              esc(laisva(S.diena).svente || laisva(S.diena).administracija
                ? laisva(S.diena).pavadinimas
                : "laisva diena")}</span>` : ""}
      </h2>
      <span class="sp"></span>
      <select class="inp slim" id="f-atsakingas"><option value="">Visi darbuotojai</option>${sarasas}</select>
      <button class="btn ghost" id="f-atlikti">${S.rodytiAtliktus ? "Slėpti atliktus" : "Rodyti atliktus"}</button>
      <button class="btn ghost budejimo-mygtukas" id="naujas-budejimas">+ Budėjimas</button>
      <button class="btn ghost nedarbo-mygtukas" id="nedarbo-diena">${
        NEDARBO[S.diena] ? "Atšaukti nedarbo dieną" : "Skelbti nedarbo dieną"}</button>
    </div>
    ${nedarboJuosta(S.diena)}
    <div class="orai" id="orai-vieta"></div>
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
      <h2>${antrasteData(S.diena)}
        ${laisva(S.diena)
          ? `<span class="laisva${laisva(S.diena).administracija ? " adm" : ""}">${
              esc(laisva(S.diena).svente || laisva(S.diena).administracija
                ? laisva(S.diena).pavadinimas
                : "laisva diena")}</span>` : ""}
      </h2>
      <span class="sp"></span>
      <button class="btn ghost" id="f-atlikti">${S.rodytiAtliktus ? "Slėpti atliktus" : "Rodyti atliktus"}</button>
    </div>
    ${nedarboJuosta(S.diena)}
    <div class="orai" id="orai-vieta"></div>
    ${pavėlavę.length ? `<div class="install on" style="background:rgba(248,81,73,.12);border-color:var(--bad)">
        <span>⚠</span><span class="sp">Turi <b>${pavėlavę.length}</b> neatliktus darbus iš praėjusių dienų</span>
      </div>
      ${grupe("Pavėluoti", pavėlavę, "darbuotojas", true)}` : ""}
    ${grupe(S.diena === TODAY ? "Šiandien" : "Tą dieną", dienos, "darbuotojas")}
    ${budejimuKortele(S.diena)}
    ${!dienos.length ? `<div class="empty"><div class="big">✓</div>Šią dieną tau priskirtų darbų nėra</div>` : ""}
  `;
}

function piesti(sokti) {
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
  tvarkytiJuosta(!!sokti);
  Orai.perpiesti();
}

/* ---------- darbuotojų paskyros (tik administratoriui) ---------- */
async function piestiNaudotojus() {
  $("#fab").style.display = "none";
  const sar = await Naudotojai.sarasas();
  const supranesimais = new Set();
  {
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
   SAULĖ — tekėjimas, laida ir dienos ilgumas (skaičiuojama vietoje)
   ===================================================================== */
function saulesLaikai(isoStr, lat, lon) {
  const R = Math.PI / 180;
  const d = new Date(isoStr + "T12:00:00Z");
  const JD = d.getTime() / 86400000 + 2440587.5;
  const n = Math.round(JD - 2451545.0 + 0.0008);
  const Jz = n + 0.0009 - lon / 360;                     // vidurdienio artinys (rytų ilguma teigiama)
  const M = (357.5291 + 0.98560028 * Jz) % 360;
  const C = 1.9148 * Math.sin(M * R) + 0.02 * Math.sin(2 * M * R) + 0.0003 * Math.sin(3 * M * R);
  const L = (M + C + 180 + 102.9372) % 360;
  const Jtr = 2451545.0 + Jz + 0.0053 * Math.sin(M * R) - 0.0069 * Math.sin(2 * L * R);
  const dek = Math.asin(Math.sin(L * R) * Math.sin(23.4397 * R));
  const cosw = (Math.sin(-0.833 * R) - Math.sin(lat * R) * Math.sin(dek))
             / (Math.cos(lat * R) * Math.cos(dek));
  if (cosw > 1 || cosw < -1) return null;                // poliarinė diena ar naktis
  const w = Math.acos(cosw) / R;
  const kada = J => new Date((J - 2440587.5) * 86400000);
  const teka = kada(Jtr - w / 360), leidziasi = kada(Jtr + w / 360);
  return { teka, leidziasi, trukme: Math.round((leidziasi - teka) / 60000) };
}

/* =======================================================================
   ORAI — pirmiausia Lietuvos hidrometeorologijos tarnyba (api.meteo.lt),
   nepavykus — Open-Meteo. Pagal numatymą Marijampolė; darbuotojas gali
   perjungti į savo buvimo vietą.
   ===================================================================== */
const MKC_VIETA = { lat: 54.5591, lon: 23.3543, pav: "Marijampolė" };

const Orai = {
  talpykla: {},        // paruošta prognozė pagal vietą
  dabarTalpykla: {},   // paskutiniai stoties matavimai
  vietos: null,        // meteo.lt vietovių sąrašas
  stotys: null,        // meteo.lt stočių sąrašas

  /* ---------- vieta ---------- */
  pasirinkimas() {
    try {
      const s = JSON.parse(localStorage.getItem("mkc-orai") || "null");
      if (s && s.rezimas) return s;
    } catch (e) {}
    return { rezimas: "mkc" };
  },
  irasyti(s) { try { localStorage.setItem("mkc-orai", JSON.stringify(s)); } catch (e) {} },

  async vieta() {
    const p = this.pasirinkimas();
    if (p.rezimas !== "geo") return MKC_VIETA;
    const k = await new Promise(ok => {
      if (!navigator.geolocation) return ok(null);
      navigator.geolocation.getCurrentPosition(
        poz => ok({ lat: +poz.coords.latitude.toFixed(3), lon: +poz.coords.longitude.toFixed(3) }),
        () => ok(null),
        { timeout: 8000, maximumAge: 1800000 });
    });
    if (k) { this.irasyti({ rezimas: "geo", ...k }); return { ...k, sava: true }; }
    if (p.lat) return { lat: p.lat, lon: p.lon, sava: true };
    return MKC_VIETA;
  },

  /* ---------- bendras pavidalas ---------- */
  /* { saltinis, vieta, dienos: { "2026-12-22": { min, max, krit, vejas, kodas,
       valandos: { "18": { t, kodas } } } } } */

  async prognoze(v) {
    const raktas = `${v.lat},${v.lon}`;
    const t = this.talpykla[raktas];
    if (t && Date.now() - t.laikas < 540000) return t.p;   // 9 min.
    let p = null;
    try { p = await this.meteoLt(v); } catch (e) { p = null; }
    if (!p) p = await this.openMeteo(v);
    this.talpykla[raktas] = { laikas: Date.now(), p };
    return p;
  },

  /* ---------- Lietuvos hidrometeorologijos tarnyba ---------- */
  async meteoVietos() {
    if (this.vietos) return this.vietos;
    const r = await fetch("https://api.meteo.lt/v1/places");
    if (!r.ok) throw new Error("meteo.lt vietovės");
    this.vietos = await r.json();
    return this.vietos;
  },

  artimiausia(v, sarasas) {
    let geriausia = null, maz = Infinity;
    for (const p of sarasas) {
      const c = p.coordinates || {};
      if (typeof c.latitude !== "number") continue;
      const dx = c.latitude - v.lat, dy = (c.longitude - v.lon) * 0.58;
      const a = dx * dx + dy * dy;
      if (a < maz) { maz = a; geriausia = p; }
    }
    return geriausia;
  },

  async meteoLt(v) {
    const sarasas = await this.meteoVietos();
    const p = (!v.sava && sarasas.find(x => x.code === "marijampole"))
      || this.artimiausia(v, sarasas);
    if (!p) throw new Error("nėra vietovės");
    const r = await fetch(`https://api.meteo.lt/v1/places/${p.code}/forecasts/long-term`);
    if (!r.ok) throw new Error("meteo.lt prognozė");
    const d = await r.json();
    const dienos = {};
    for (const t of (d.forecastTimestamps || [])) {
      const laikas = new Date(String(t.forecastTimeUtc).replace(" ", "T") + "Z");
      const diena = iso(laikas);
      const val = pad(laikas.getHours());
      const x = dienos[diena] || (dienos[diena] = {
        min: Infinity, max: -Infinity, krit: 0, vejas: 0, gusis: 0, kodas: null, valandos: {}
      });
      const temp = t.airTemperature;
      if (typeof temp === "number") { x.min = Math.min(x.min, temp); x.max = Math.max(x.max, temp); }
      if (typeof t.totalPrecipitation === "number") x.krit += t.totalPrecipitation;
      if (typeof t.windSpeed === "number") x.vejas = Math.max(x.vejas, t.windSpeed);
      if (typeof t.windGust === "number") x.gusis = Math.max(x.gusis, t.windGust);
      x.valandos[val] = {
        t: temp, kodas: t.conditionCode,
        juntama: t.feelsLikeTemperature,
        krit: t.totalPrecipitation
      };
      // dienos ženklas imamas pagal vidurdienį
      const h = laikas.getHours();
      if (h >= 12 && h <= 14) { x.kodas = t.conditionCode; x.vidurdienis = true; }
      else if (!x.vidurdienis && x.kodas === null) x.kodas = t.conditionCode;
    }
    for (const k in dienos) if (dienos[k].min === Infinity) delete dienos[k];
    if (!Object.keys(dienos).length) throw new Error("tuščia prognozė");
    return { saltinis: "Meteo.lt", vieta: p.name, dienos };
  },

  /* dabartiniai matavimai iš artimiausios meteorologijos stoties */
  async dabartiniai(v) {
    const raktas = `${v.lat},${v.lon}`;
    const t = this.dabarTalpykla[raktas];
    if (t && Date.now() - t.laikas < 300000) return t.o;   // 5 min.
    try {
      if (!this.stotys) {
        const r = await fetch("https://api.meteo.lt/v1/stations");
        if (!r.ok) return null;
        this.stotys = await r.json();
      }
      const st = this.artimiausia(v, this.stotys);
      if (!st) return null;
      const r2 = await fetch(`https://api.meteo.lt/v1/stations/${st.code}/observations/latest`);
      if (!r2.ok) return null;
      const d = await r2.json();
      const tinka = (d.observations || []).filter(o => typeof o.airTemperature === "number");
      const o = tinka[tinka.length - 1];
      if (!o) return null;
      const res = {
        t: o.airTemperature,
        kodas: o.conditionCode,
        juntama: typeof o.feelsLikeTemperature === "number" ? o.feelsLikeTemperature : null,
        gusis: typeof o.windGust === "number" ? o.windGust : null,
        vejas: typeof o.windSpeed === "number" ? o.windSpeed : null,
        laikas: new Date(String(o.observationTimeUtc).replace(" ", "T") + "Z"),
        stotis: st.name
      };
      this.dabarTalpykla[raktas] = { laikas: Date.now(), o: res };
      return res;
    } catch (e) { return null; }
  },

  /* ---------- atsarginis šaltinis ---------- */
  async openMeteo(v) {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${v.lat}&longitude=${v.lon}`
      + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,`
      + `wind_speed_10m_max,wind_gusts_10m_max`
      + `&hourly=temperature_2m,weather_code,apparent_temperature,precipitation`
      + `&timezone=Europe%2FVilnius&forecast_days=10`;
    const r = await fetch(u);
    if (!r.ok) throw new Error("open-meteo");
    const d = await r.json();
    const dienos = {};
    (d.daily.time || []).forEach((diena, i) => {
      dienos[diena] = {
        min: d.daily.temperature_2m_min[i],
        max: d.daily.temperature_2m_max[i],
        krit: d.daily.precipitation_sum[i] || 0,
        vejas: (d.daily.wind_speed_10m_max[i] || 0) / 3.6,
        gusis: ((d.daily.wind_gusts_10m_max || [])[i] || 0) / 3.6,
        kodas: "wmo" + d.daily.weather_code[i],
        valandos: {}
      };
    });
    (d.hourly && d.hourly.time || []).forEach((t, i) => {
      const [diena, hhmm] = t.split("T");
      if (dienos[diena])
        dienos[diena].valandos[hhmm.slice(0, 2)] = {
          t: d.hourly.temperature_2m[i],
          kodas: "wmo" + d.hourly.weather_code[i],
          juntama: (d.hourly.apparent_temperature || [])[i],
          krit: (d.hourly.precipitation || [])[i]
        };
    });
    return { saltinis: "Open-Meteo", vieta: v.sava ? "mano vieta" : MKC_VIETA.pav, dienos };
  },

  /* ---------- ženklai ---------- */
  ZENKLAI: {
    "clear": ["☀️", "giedra"],
    "isolated-clouds": ["🌤️", "mažai debesuota"],
    "scattered-clouds": ["⛅", "debesuota su pragiedruliais"],
    "overcast": ["☁️", "debesuota"],
    "light-rain": ["🌦️", "nedidelis lietus"],
    "moderate-rain": ["🌧️", "lietus"],
    "heavy-rain": ["🌧️", "smarkus lietus"],
    "sleet": ["🌨️", "šlapdriba"],
    "light-sleet": ["🌨️", "nedidelė šlapdriba"],
    "moderate-sleet": ["🌨️", "šlapdriba"],
    "heavy-sleet": ["🌨️", "smarki šlapdriba"],
    "freezing-rain": ["🌧️", "šąlantis lietus"],
    "hail": ["🌨️", "kruša"],
    "thunderstorm": ["⛈️", "perkūnija"],
    "light-snow": ["🌨️", "nedidelis sniegas"],
    "moderate-snow": ["🌨️", "sniegas"],
    "heavy-snow": ["❄️", "smarkus sniegas"],
    "fog": ["🌫️", "rūkas"],
    "na": ["🌡️", ""],
    "wmo0": ["☀️", "giedra"], "wmo1": ["🌤️", "mažai debesuota"],
    "wmo2": ["⛅", "debesuota su pragiedruliais"], "wmo3": ["☁️", "debesuota"],
    "wmo45": ["🌫️", "rūkas"], "wmo48": ["🌫️", "šerkšnojantis rūkas"],
    "wmo51": ["🌦️", "silpna dulksna"], "wmo53": ["🌦️", "dulksna"], "wmo55": ["🌦️", "tiršta dulksna"],
    "wmo56": ["🌧️", "šąlanti dulksna"], "wmo57": ["🌧️", "šąlanti dulksna"],
    "wmo61": ["🌦️", "nedidelis lietus"], "wmo63": ["🌧️", "lietus"], "wmo65": ["🌧️", "smarkus lietus"],
    "wmo66": ["🌧️", "šąlantis lietus"], "wmo67": ["🌧️", "šąlantis lietus"],
    "wmo71": ["🌨️", "nedidelis sniegas"], "wmo73": ["🌨️", "sniegas"], "wmo75": ["❄️", "smarkus sniegas"],
    "wmo77": ["🌨️", "sniego kruopos"], "wmo80": ["🌦️", "trumpas lietus"],
    "wmo81": ["🌧️", "liūtis"], "wmo82": ["🌧️", "smarki liūtis"],
    "wmo85": ["🌨️", "sniego šuoras"], "wmo86": ["🌨️", "smarkus sniego šuoras"],
    "wmo95": ["⛈️", "perkūnija"], "wmo96": ["⛈️", "perkūnija su kruša"], "wmo99": ["⛈️", "perkūnija su kruša"]
  },
  zenklas(k) { return this.ZENKLAI[k] || ["🌡️", ""]; },

  /* laukelio spalva pagal temperatūrą:
     20 ir daugiau — raudona, nuo 1 iki 19 — žalia, 0 ir žemiau — mėlyna;
     šiluma ryškina raudoną ir žalią, šaltis — mėlyną */
  spalva(t) {
    if (!isFinite(t)) return null;
    if (t >= 20) { const k = Math.min(1, (t - 20) / 15); return `hsl(2 ${72 + 18 * k}% ${40 - 10 * k}%)`; }
    if (t >= 1)  { const k = Math.min(1, (t - 1) / 18);  return `hsl(145 ${44 + 30 * k}% ${36 - 10 * k}%)`; }
    const k = Math.min(1, (0 - t) / 20);                 return `hsl(211 ${50 + 32 * k}% ${41 - 13 * k}%)`;
  },

  sk(x, po) { return (Math.round(x * (po ? 10 : 1)) / (po ? 10 : 1)).toFixed(po ? 1 : 0).replace(".", ","); },
  temp(x) { const n = Math.round(x); return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n) + "°"; },

  /* artimiausių valandų krituliai iš valandinės prognozės */
  artimiausiKrituliai(d, nuo) {
    const vals = Object.keys(d.valandos).sort().filter(v => Number(v) >= nuo);
    let pr = null, pb = null; const kodai = [];
    for (const v of vals) {
      const h = d.valandos[v];
      const kiek = typeof h.krit === "number" ? h.krit : 0;
      if (kiek > 0.1) { if (pr === null) pr = Number(v); pb = Number(v); kodai.push(h.kodas || ""); }
      else if (pr !== null) break;
    }
    if (pr === null) return null;
    const t = kodai.join(" ");
    const tipas = /snow|wmo71|wmo73|wmo75|wmo77|wmo85|wmo86/.test(t) ? "sniegas"
      : /sleet/.test(t) ? "šlapdriba" : "lietus";
    const dabar = Number(nuo);
    return pr <= dabar
      ? `${tipas} iki ${pad(pb + 1)} val.`
      : `${pad(pr)}–${pad(pb + 1)} val. ${tipas}`;
  },

  hhmm(d) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; },

  /* ---------- piešimas ---------- */
  perpiesti() {
    if (!document.getElementById("orai-vieta")) return;
    this.atnaujinti(S.diena);
  },

  async atnaujinti(diena) {
    const vieta = document.getElementById("orai-vieta");
    if (!vieta) return;
    this.paleistiLaikmati();
    try {
      const v = await this.vieta();
      const p = await this.prognoze(v);
      const d = p.dienos[diena];
      if (!d) { vieta.innerHTML = ""; vieta.style.background = ""; return; }

      const siandien = diena === iso(new Date());
      let dabar = null;
      if (siandien) {
        dabar = await this.dabartiniai(v);
        if (!dabar) {
          // nėra matavimų — imama šios valandos prognozė
          const h = d.valandos[pad(new Date().getHours())];
          if (h && typeof h.t === "number")
            dabar = { t: h.t, kodas: h.kodas, vejas: null, laikas: new Date() };
        }
      }

      const [z, ap] = this.zenklas(dabar && dabar.kodas ? dabar.kodas : d.kodas);
      const tSpalvai = dabar ? dabar.t : d.max;
      vieta.style.background = this.spalva(tSpalvai) || "";

      const vejas = dabar && dabar.vejas !== null ? dabar.vejas : d.vejas;
      const gusis = dabar && dabar.gusis ? dabar.gusis : d.gusis;
      const juntama = dabar && typeof dabar.juntama === "number"
        ? dabar.juntama
        : (siandien && d.valandos[pad(new Date().getHours())]
            ? d.valandos[pad(new Date().getHours())].juntama : null);
      const kada = dabar && dabar.laikas ? this.hhmm(dabar.laikas) : "";
      const krit = siandien ? this.artimiausiKrituliai(d, new Date().getHours()) : null;
      const sl = saulesLaikai(diena, v.lat, v.lon);

      vieta.innerHTML = `
        <span class="o-zenklas">${z}</span>
        ${dabar
          ? `<span class="o-t">${this.temp(dabar.t)}</span><span class="o-dabar">dabar</span>`
          : `<span class="o-t">${this.temp(d.min)} … ${this.temp(d.max)}</span>`}
        <span class="o-ap">${ap}</span>
        ${typeof juntama === "number" && Math.abs(juntama - (dabar ? dabar.t : d.max)) >= 1
          ? `<span class="o-val">juntama ${this.temp(juntama)}</span>` : ""}
        ${dabar ? `<span class="o-val">parą ${this.temp(d.min)} … ${this.temp(d.max)}</span>` : ""}
        ${krit ? `<span class="o-val o-krit">${esc(krit)}</span>` : ""}
        <span class="o-smulk">vėjas ${this.sk(vejas)} m/s${
          gusis && gusis > vejas + 1
            ? `, <span class="${gusis >= 14 ? "o-stiprus" : ""}">gūsiai ${this.sk(gusis)} m/s</span>`
            : ""}${!siandien && d.krit > 0.05 ? `, krituliai ${this.sk(d.krit, 1)} mm` : ""}</span>
        ${sl ? `<span class="o-saule">☀ ${this.hhmm(sl.teka)} – ${this.hhmm(sl.leidziasi)} ·
          diena ${Math.floor(sl.trukme / 60)} val. ${sl.trukme % 60} min.</span>` : ""}
        <span class="o-smulk">${p.saltinis}${kada ? " " + kada : ""}</span>
        <button class="o-mygtukas" id="orai-geo" title="Perjungti tarp Marijampolės ir savo buvimo vietos">
          📍 ${esc(p.vieta)}
        </button>`;
    } catch (e) {
      vieta.innerHTML = "";
      vieta.style.background = "";
    }
  },

  /* orai patys atsinaujina kas 10 min., taip pat grįžus į programėlę */
  paleistiLaikmati() {
    if (this.laikmatis) return;
    this.laikmatis = setInterval(() => this.perpiesti(), 600000);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") this.perpiesti();
    });
  }
};

/* =======================================================================
   ĮVYKIAI
   ===================================================================== */
document.addEventListener("click", async e => {
  const _b = e.target.closest("button");
  const _id = _b ? _b.id : (e.target.id || "");
  const d = e.target.closest("[data-diena]");
  if (d) { S.diena = d.dataset.diena; piesti(); return; }

  if (_id === "orai-geo") {
    const p = Orai.pasirinkimas();
    Orai.irasyti(p.rezimas === "geo" ? { rezimas: "mkc" } : { rezimas: "geo" });
    Orai.perpiesti();
    return;
  }

  if (_id === "nedarbo-diena") {
    if (!Seansas.adminas()) return;
    const yra = !!NEDARBO[S.diena];
    const ok = yra ? await Duomenys.atsauktiNedarbo(S.diena)
                   : await Duomenys.skelbtiNedarbo(S.diena);
    if (ok) { toast(yra ? "Nedarbo diena atšaukta" : "Paskelbta nedarbo diena"); piesti(); }
    return;
  }

  if (_id === "men-jungiklis") {
    S.visasMenuo = !S.visasMenuo;
    S.dienuAtgal = null;
    S.slinktis = 0;
    // įjungus — juosta atveriama nuo mėnesio pradžios; išjungus — grįžtama prie šiandienos
    piesti(!S.visasMenuo);
    return;
  }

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
    return "serviceWorker" in navigator && "PushManager" in window && CFG.vapidPublic;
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
    if (!Seansas.adminas()) return;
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
  S.visasMenuo = false;  // juosta pradedama kaip darbuotojams — nuo šiandien
  S.dienuAtgal = null;
  S.slinktis = 0;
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
  if (n) await Duomenys.perkrauti();
  piesti();
});

/* ---------- paleidimas ---------- */
(async function start() {
  temaPradzia();
  // kalėdinė kepurėlė ant ženklo — gruodį ir iki sausio 7 d.; vėliau įprastas ženklas
  try {
    const d = new Date(), m = d.getMonth() + 1;
    if (!(m === 12 || (m === 1 && d.getDate() <= 7)))
      document.querySelectorAll("img.mark").forEach(i => { i.src = "zenklas-be-kepures.svg"; });
  } catch (e) {}
  $("#live").innerHTML =
    `<span class="dot" title="Realus laikas"></span><span class="live-txt">Realus laikas</span>`;
  if (!SUKONFIGURUOTA) {
    rodytiPrisijungima("Programėlė nesukonfigūruota — nėra duomenų bazės adreso");
    return;
  }
  await Duomenys.start(z => { if (Seansas.as) { piesti(); toast(z); } });
  const yra = await Seansas.atkurti();
  if (yra) await paleistiPrograma(); else rodytiPrisijungima();

  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
})();

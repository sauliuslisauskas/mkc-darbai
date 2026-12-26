/* =======================================================================
   MKC DARBAI — mėnesio ataskaita (tik administratoriui)
   Duomenys imami iš duomenų bazės: darbai, budėjimai ir pakeitimų istorija.
   ===================================================================== */

const MEN_V = ["sausis","vasaris","kovas","balandis","gegužė","birželis",
               "liepa","rugpjūtis","rugsėjis","spalis","lapkritis","gruodis"];

const Ataskaita = {
  menuo: null,          // "YYYY-MM"
  duomenys: null,

  siandienosMenuo() { return TODAY.slice(0, 7); },

  ribos(m) {
    const [y, mm] = m.split("-").map(Number);
    const pirma = `${y}-${pad(mm)}-01`;
    const dienu = new Date(y, mm, 0).getDate();
    return { pirma, paskutine: `${y}-${pad(mm)}-${pad(dienu)}`, dienu, y, mm };
  },

  async krauti(m) {
    this.menuo = m || this.menuo || this.siandienosMenuo();
    const { pirma, paskutine } = this.ribos(this.menuo);

    const { data: u } = await Duomenys.sb.from("uzduotys").select("*")
      .gte("data", pirma).lte("data", paskutine);
    const ids = (u || []).map(x => x.id);
    let ist = [];
    if (ids.length) {
      const { data: h } = await Duomenys.sb.from("istorija")
        .select("uzduotis_id, laukas, sena, nauja, laikas")
        .in("uzduotis_id", ids);
      ist = h || [];
    }
    this.duomenys = { uzduotys: u || [], istorija: ist };
  },

  /* ---------- skaičiavimai ---------- */
  rodikliai() {
    const { uzduotys, istorija } = this.duomenys;
    const darbai = uzduotys.filter(yraDarbas);
    const budejimai = uzduotys.filter(yraBudejimas);

    const atlikti = darbai.filter(u => u.busena === "atlikta");
    const nukelti = darbai.filter(u => u.busena === "nukelta");
    const liko = darbai.filter(u => u.busena !== "atlikta" && u.busena !== "nukelta");

    const pavelave = atlikti.filter(u => u.atlikta_data && u.atlikta_data > u.data);
    const velavimoDienos = pavelave.map(u =>
      Math.round((new Date(u.atlikta_data) - new Date(u.data)) / 86400000));
    const vidVelavimas = velavimoDienos.length
      ? (velavimoDienos.reduce((a, b) => a + b, 0) / velavimoDienos.length) : 0;

    const perkelimai = istorija.filter(h => h.laukas === "data");
    const perkelimaiPagalDarba = {};
    perkelimai.forEach(h => {
      perkelimaiPagalDarba[h.uzduotis_id] = (perkelimaiPagalDarba[h.uzduotis_id] || 0) + 1;
    });
    const daznaiKeliami = Object.entries(perkelimaiPagalDarba)
      .sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([id, k]) => ({ k, u: uzduotys.find(x => x.id === id) }))
      .filter(x => x.u);

    // pagal darbuotoją
    const zmones = {};
    const pridek = (id, laukas) => {
      if (!zmones[id]) zmones[id] = { priskirta: 0, atlikta: 0, pavelave: 0, budejimai: 0 };
      zmones[id][laukas]++;
    };
    darbai.forEach(u => atsak(u).forEach(z => {
      pridek(z, "priskirta");
      if (u.busena === "atlikta") pridek(z, "atlikta");
      if (u.busena === "atlikta" && u.atlikta_data && u.atlikta_data > u.data) pridek(z, "pavelave");
    }));
    budejimai.forEach(u => atsak(u).forEach(z => pridek(z, "budejimai")));

    // krūvis pagal dienas
    const { dienu, y, mm } = this.ribos(this.menuo);
    const dienos = [];
    for (let d = 1; d <= dienu; d++) {
      const data = `${y}-${pad(mm)}-${pad(d)}`;
      dienos.push({
        d, data,
        kiek: darbai.filter(u => u.data === data).length,
        laisva: !!laisva(data)
      });
    }

    return {
      viso: darbai.length, atlikta: atlikti.length, liko: liko.length,
      nukelta: nukelti.length,
      pavelave: pavelave.length,
      pavelaveProc: atlikti.length ? Math.round(pavelave.length * 100 / atlikti.length) : 0,
      vidVelavimas, perkelimai: perkelimai.length, daznaiKeliami,
      budejimai: budejimai.length,
      zmones, dienos,
      beAtsakingo: darbai.filter(u => !atsak(u).length).length
    };
  },

  /* ---------- CSV ---------- */
  csv() {
    const r = this.rodikliai();
    const eil = [["Darbuotojas", "Priskirta", "Atlikta", "Pavėluota", "Budėjimai"]];
    Object.entries(r.zmones).sort((a, b) => b[1].priskirta - a[1].priskirta)
      .forEach(([id, z]) => eil.push([
        (zmogus(id) || {}).vardas || id, z.priskirta, z.atlikta, z.pavelave, z.budejimai]));
    eil.push([]);
    eil.push(["Mėnuo", this.menuo]);
    eil.push(["Viso darbų", r.viso]); eil.push(["Atlikta", r.atlikta]);
    eil.push(["Neatlikta", r.liko]); eil.push(["Pavėluota", r.pavelave]);
    eil.push(["Vidutinis vėlavimas, d.", r.vidVelavimas.toFixed(1)]);
    eil.push(["Perkėlimai", r.perkelimai]); eil.push(["Budėjimai", r.budejimai]);
    const turinys = "﻿" + eil.map(x => x.join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([turinys], { type: "text/csv;charset=utf-8" }));
    a.download = `MKC darbai ${this.menuo}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
};

/* =======================================================================
   PIEŠINIAI
   ===================================================================== */
function plytele(pav, reiksme, paaisk, spalva) {
  return `
    <div class="plytele">
      <div class="pl-pav">${esc(pav)}</div>
      <div class="pl-sk" ${spalva ? `style="color:${spalva}"` : ""}>${reiksme}</div>
      ${paaisk ? `<div class="pl-pa">${esc(paaisk)}</div>` : ""}
    </div>`;
}

/* horizontalios juostos: priskirta ir atlikta pagal darbuotoją */
function juostosPagalZmones(zmones) {
  const eil = Object.entries(zmones)
    .filter(([, z]) => z.priskirta > 0)
    .sort((a, b) => b[1].priskirta - a[1].priskirta);
  if (!eil.length) return `<p class="place">Šį mėnesį darbų niekam nepriskirta.</p>`;

  const maks = Math.max(...eil.map(([, z]) => z.priskirta));
  const H = 34, W = 100;            // procentinė skalė
  return `
    <div class="legenda">
      <span><i class="sp sp1"></i>Priskirta</span>
      <span><i class="sp sp2"></i>Atlikta</span>
    </div>
    <div class="juostos">
      ${eil.map(([id, z]) => {
        const p1 = (z.priskirta / maks) * W;
        const p2 = (z.atlikta / maks) * W;
        return `
        <div class="juosta-eil">
          <div class="j-vardas">${esc(pavardeSuRaide(id))}</div>
          <div class="j-sritis">
            <svg viewBox="0 0 100 ${H}" preserveAspectRatio="none" class="j-svg" role="img"
                 aria-label="${esc(pavardeSuRaide(id))}: priskirta ${z.priskirta}, atlikta ${z.atlikta}">
              <rect x="0" y="3"  width="${p1}" height="12" rx="4" fill="var(--viz-1)"><title>Priskirta: ${z.priskirta}</title></rect>
              <rect x="0" y="19" width="${p2}" height="12" rx="4" fill="var(--viz-2)"><title>Atlikta: ${z.atlikta}</title></rect>
            </svg>
          </div>
          <div class="j-sk">${z.priskirta} / <b>${z.atlikta}</b>${
            z.pavelave ? ` <span class="j-vel" title="Pavėluota">${z.pavelave} pav.</span>` : ""}</div>
        </div>`;
      }).join("")}
    </div>`;
}

/* krūvis pagal mėnesio dienas */
function krūvioDiagrama(dienos) {
  const maks = Math.max(1, ...dienos.map(d => d.kiek));
  const PL = 15, TARPAS = 4, H = 120;
  const W = dienos.length * (PL + TARPAS);
  return `
    <svg viewBox="0 0 ${W} ${H + 26}" class="kruvis" role="img"
         aria-label="Darbų skaičius pagal mėnesio dienas">
      ${dienos.map((d, i) => {
        const h = d.kiek ? Math.max(4, (d.kiek / maks) * H) : 0;
        const x = i * (PL + TARPAS);
        return `
          ${d.kiek ? `<rect x="${x}" y="${H - h}" width="${PL}" height="${h}" rx="4"
             fill="${d.laisva ? "var(--viz-laisva)" : "var(--viz-1)"}"><title>${d.data}: ${d.kiek} darb.</title></rect>` : ""}
          ${d.kiek >= maks ? `<text x="${x + PL / 2}" y="${H - h - 5}" class="k-virs">${d.kiek}</text>` : ""}
          <text x="${x + PL / 2}" y="${H + 16}" class="k-asis">${d.d}</text>`;
      }).join("")}
    </svg>`;
}

/* =======================================================================
   VAIZDAS
   ===================================================================== */
async function piestiAtaskaita() {
  $("#fab").style.display = "none";
  $("#turinys").innerHTML = `<div class="empty">Skaičiuojama…</div>`;
  await Ataskaita.krauti(S.ataskaitosMenuo);
  S.ataskaitosMenuo = Ataskaita.menuo;

  const r = Ataskaita.rodikliai();
  const [y, mm] = Ataskaita.menuo.split("-").map(Number);
  const pav = `${MEN_V[mm - 1]} ${y}`;

  $("#turinys").innerHTML = `
    <div class="bar">
      <h2>Ataskaita — ${esc(pav)}</h2>
      <span class="sp"></span>
      <button class="btn ghost" data-men="-1">‹ Ankstesnis</button>
      <button class="btn ghost" data-men="1">Kitas ›</button>
      <button class="btn ghost" id="ats-csv">Atsisiųsti CSV</button>
      <button class="btn ghost" data-vaizdas="darbai">← Į darbus</button>
    </div>

    <div class="plyteles">
      ${plytele("Viso darbų", r.viso)}
      ${plytele("Atlikta", r.atlikta, r.viso ? Math.round(r.atlikta * 100 / r.viso) + " %" : "", "var(--viz-2)")}
      ${plytele("Neatlikta", r.liko, r.beAtsakingo ? r.beAtsakingo + " be atsakingo" : "")}
      ${plytele("Pavėluota", r.pavelave, r.atlikta ? r.pavelaveProc + " % atliktų" : "", r.pavelave ? "var(--bad)" : "")}
      ${plytele("Vid. vėlavimas", r.vidVelavimas ? r.vidVelavimas.toFixed(1) : "0", "dienos")}
      ${plytele("Perkėlimai", r.perkelimai, "kartai")}
      ${plytele("Budėjimai", r.budejimai)}
      ${plytele("Nukelta", r.nukelta)}
    </div>

    <section class="group">
      <div class="ghead">Darbai pagal darbuotoją</div>
      <article class="card">${juostosPagalZmones(r.zmones)}</article>
    </section>

    <section class="group">
      <div class="ghead">Krūvis pagal dienas</div>
      <article class="card">
        ${r.viso ? krūvioDiagrama(r.dienos) : `<p class="place">Šį mėnesį darbų nėra.</p>`}
        <p class="place" style="margin-top:8px">Raudonos juostos — darbai, numatyti laisvomis dienomis ar šventėmis.</p>
      </article>
    </section>

    ${r.daznaiKeliami.length ? `
    <section class="group">
      <div class="ghead">Dažniausiai keliami darbai</div>
      <article class="card">
        <div class="keliami">
          ${r.daznaiKeliami.map(x => `
            <div class="kel-eil">
              <span class="kel-sk">${x.k}×</span>
              <span class="kel-tekstas">${esc(x.u.uzduotis)}</span>
              <span class="place">${esc(x.u.data)}</span>
            </div>`).join("")}
        </div>
        <p class="place" style="margin-top:8px">
          Perkėlimų skaičius nepriklauso nuo žymėjimo drausmės — jis rodo, kur planas nuolat neatlaiko.
        </p>
      </article>
    </section>` : ""}

    <p class="place" style="margin:16px 2px">
      Pastaba: vienas darbas ataskaitoje sveria tiek pat, kiek bet kuris kitas —
      trukmė neskaičiuojama. „Pavėluota“ matuojama pagal pažymėjimo datą,
      tad priklauso nuo to, ar žmonės žymi tą pačią dieną.
    </p>

    <section class="group" id="kopiju-blokas">
      <div class="ghead">Atsarginės kopijos
        <span class="sp"></span>
        <button class="btn ghost" id="kopija-dabar">Sukurti kopiją dabar</button>
      </div>
      <div id="kopiju-sarasas"><p class="place">Kraunama…</p></div>
    </section>`;

  Kopijos.piesti();
}

/* ---------------------------------------------------------------------
   ATSARGINĖS KOPIJOS
   Kiekvieno mėnesio 1 d. naktį duomenų bazė pati pasidaro kopiją
   (funkcija sukurti_kopija), o čia ją galima parsisiųsti failu.
   ------------------------------------------------------------------- */
const Kopijos = {
  async sarasas() {
    const { data, error } = await Duomenys.sb
      .from("kopijos").select("id,menuo,sukurta,irasu").order("sukurta", { ascending: false });
    if (error) return null;
    return data || [];
  },

  async piesti() {
    const v = document.getElementById("kopiju-sarasas");
    if (!v) return;
    const sar = await this.sarasas();
    if (!sar) { v.innerHTML = `<p class="place">Kopijų parsisiųsti nepavyko.</p>`; return; }
    if (!sar.length) {
      v.innerHTML = `<p class="place">Kopijų dar nėra — pirmoji susikurs mėnesio 1 d. naktį.</p>`;
      return;
    }
    v.innerHTML = `<div class="cards">` + sar.map(k => {
      const d = new Date(k.sukurta);
      const kada = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      return `<article class="card">
        <div class="chead">
          <div style="flex:1">
            <div class="ctitle">${esc(k.menuo)}</div>
            <div class="cmeta">padaryta ${kada} · ${k.irasu} darbų</div>
          </div>
          <button class="act" data-kopija="${k.id}" data-menuo="${esc(k.menuo)}">Atsisiųsti</button>
        </div>
      </article>`;
    }).join("") + `</div>
    <p class="place" style="margin-top:10px">
      Kopijoje — visi darbai, budėjimai, darbuotojai ir pakeitimų istorija.
      Laikomos 24 naujausios kopijos.
    </p>`;
  },

  async atsisiusti(id, menuo) {
    const { data, error } = await Duomenys.sb
      .from("kopijos").select("duomenys").eq("id", id).single();
    if (error || !data) { toast("Nepavyko parsisiųsti kopijos"); return; }
    const tekstas = JSON.stringify(data.duomenys, null, 2);
    const url = URL.createObjectURL(new Blob([tekstas], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `mkc-darbai-kopija-${menuo}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },

  async sukurti() {
    const { error } = await Duomenys.sb.rpc("sukurti_kopija");
    if (error) { toast("Nepavyko: " + error.message); return; }
    toast("Kopija sukurta");
    this.piesti();
  }
};

/* mėnesio perjungimas ir CSV */
document.addEventListener("click", async e => {
  const m = e.target.closest("[data-men]");
  if (m && S.vaizdas === "ataskaita") {
    const poslinkis = Number(m.dataset.men);
    if (!Number.isFinite(poslinkis)) return;
    const [y, mm] = (S.ataskaitosMenuo || Ataskaita.siandienosMenuo()).split("-").map(Number);
    const d = new Date(y, mm - 1 + poslinkis, 1);
    S.ataskaitosMenuo = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    await piestiAtaskaita();
    return;
  }
  if (e.target.id === "ats-csv") { Ataskaita.csv(); return; }

  const kb = e.target.closest("button");
  if (kb && kb.id === "kopija-dabar") { await Kopijos.sukurti(); return; }
  const kop = e.target.closest("[data-kopija]");
  if (kop) { await Kopijos.atsisiusti(kop.dataset.kopija, kop.dataset.menuo); return; }
});

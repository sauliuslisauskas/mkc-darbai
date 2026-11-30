/* =======================================================================
   MKC DARBAI — prisijungimas ir naudotojų valdymas

   Prisijungimo vardas: vardas.pavarde (be lietuviškų raidžių)
   Slaptažodį sukuria ir keičia TIK administratorius.
   Darbuotojas savo slaptažodžio pasikeisti negali ir savęs užregistruoti
   negali — paskyras kuria administratorius.
   ===================================================================== */

const DOMENAS = "marijampoleskc.lt";          // prisijungimo vardas paverčiamas vardas.pavarde@domenas

/* lietuviškos raidės -> lotyniškos */
function belietuviu(t) {
  const m = { "ą":"a","č":"c","ę":"e","ė":"e","į":"i","š":"s","ų":"u","ū":"u","ž":"z" };
  return t.toLowerCase().replace(/[ąčęėįšųūž]/g, c => m[c]);
}
function prisijungimoVardas(pilnasVardas) {
  return belietuviu(pilnasVardas).trim().split(/\s+/).join(".");
}
const ikEl = v => v.includes("@") ? v : `${v}@${DOMENAS}`;

/* ---------------------------------------------------------------------
   Seansas
   ------------------------------------------------------------------- */
const Seansas = {
  as: null,            // { darbuotojas, role, vardas, el }

  async atkurti() {
    if (!LIVE) {
      try {
        const s = JSON.parse(localStorage.getItem("mkc-seansas") || "null");
        if (s) this.as = s;
      } catch (e) {}
      return this.as;
    }
    const { data } = await Duomenys.sb.auth.getSession();
    if (!data.session) return null;
    // vietinis raktas gali būti nebegaliojantis serveryje — patikrinama iš karto
    const { data: u, error } = await Duomenys.sb.auth.getUser();
    if (error || !u || !u.user) { await this.atsijungti(); return null; }
    return await this.profilis(u.user.id);
  },

  async profilis(uid) {
    const { data } = await Duomenys.sb.from("profiliai")
      .select("darbuotojas, role, vardas_prisijungimo, aktyvus").eq("id", uid).single();
    if (!data || data.aktyvus === false) { await this.atsijungti(); return null; }
    this.as = {
      darbuotojas: data.darbuotojas,
      role: data.role,
      vardas: data.vardas_prisijungimo
    };
    return this.as;
  },

  async prisijungti(vardas, slaptazodis) {
    if (!LIVE) {
      const n = DemoNaudotojai.rasti(vardas);
      if (!n) return "Tokio prisijungimo vardo nėra";
      if (n.slaptazodis !== slaptazodis) return "Neteisingas slaptažodis";
      if (!n.aktyvus) return "Paskyra išjungta — kreipkis į administratorių";
      this.as = { darbuotojas: n.darbuotojas, role: n.role, vardas: n.vardas };
      try { localStorage.setItem("mkc-seansas", JSON.stringify(this.as)); } catch (e) {}
      return null;
    }
    const { data, error } = await Duomenys.sb.auth.signInWithPassword({
      email: ikEl(vardas), password: slaptazodis
    });
    if (error) {
      const k = (error.message || "").toLowerCase();
      if (k.includes("not confirmed"))
        return "Paskyra dar nepatvirtinta — kreipkis į administratorių";
      if (k.includes("invalid login"))
        return "Neteisingas prisijungimo vardas arba slaptažodis";
      return "Nepavyko prisijungti: " + error.message;
    }
    const p = await this.profilis(data.user.id);
    return p ? null : "Paskyra neaktyvi — kreipkis į administratorių";
  },

  async atsijungti() {
    this.as = null;
    try { localStorage.removeItem("mkc-seansas"); } catch (e) {}
    // tik šis įrenginys — kitaip atsijungus telefone nutrūktų ir visų kitų seansai
    if (LIVE && Duomenys.sb) await Duomenys.sb.auth.signOut({ scope: "local" });
  },

  adminas() { return this.as && this.as.role === "administratorius"; }
};

/* ---------------------------------------------------------------------
   Demonstracinio režimo naudotojai (tik naršyklėje, tikrų slaptažodžių nėra)
   ------------------------------------------------------------------- */
const DemoNaudotojai = {
  visi() {
    try {
      const s = localStorage.getItem("mkc-naudotojai");
      if (s) return JSON.parse(s);
    } catch (e) {}
    const pr = [{
      vardas: "saulius.lisauskas", darbuotojas: null,
      role: "administratorius", slaptazodis: "admin", aktyvus: true
    }].concat(ZMONES.map(z => ({
      vardas: prisijungimoVardas(z.vardas),
      darbuotojas: z.id, role: "darbuotojas",
      slaptazodis: "demo", aktyvus: true
    })));
    this.irasyti(pr);
    return pr;
  },
  irasyti(sar) { try { localStorage.setItem("mkc-naudotojai", JSON.stringify(sar)); } catch (e) {} },
  rasti(v) { return this.visi().find(n => n.vardas === belietuviu(v).replace("@" + DOMENAS, "")); },
  keisti(v, laukai) {
    const sar = this.visi().map(n => n.vardas === v ? { ...n, ...laukai } : n);
    this.irasyti(sar);
  },
  prideti(n) { this.irasyti(this.visi().concat([n])); }
};

/* ---------------------------------------------------------------------
   Naudotojų valdymas (tik administratoriui)
   ------------------------------------------------------------------- */
const Naudotojai = {
  async sarasas() {
    if (!LIVE) return DemoNaudotojai.visi();
    const { data } = await Duomenys.sb.from("profiliai")
      .select("id, vardas_prisijungimo, darbuotojas, role, aktyvus")
      .order("vardas_prisijungimo");
    return (data || []).map(p => ({
      id: p.id, vardas: p.vardas_prisijungimo, darbuotojas: p.darbuotojas,
      role: p.role, aktyvus: p.aktyvus
    }));
  },

  /* serverio funkcija su administratoriaus teisėmis */
  async funkcija(veiksmas, duom) {
    const { data, error } = await Duomenys.sb.functions.invoke("naudotojai", {
      body: { veiksmas, ...duom }
    });
    if (!error) return data;
    // serverio paaiškinimas naudingesnis už bendrą „non-2xx“
    try {
      if (error.context && typeof error.context.json === "function") {
        const k = await error.context.json();
        if (k && k.klaida) return { klaida: k.klaida };
      }
    } catch (e) {}
    return { klaida: error.message };
  },

  async sukurti({ pilnasVardas, role, slaptazodis }) {
    const vardas = prisijungimoVardas(pilnasVardas);
    if (!LIVE) {
      if (DemoNaudotojai.rasti(vardas)) return { klaida: "Toks naudotojas jau yra" };
      DemoNaudotojai.prideti({ vardas, darbuotojas: vardas, role, slaptazodis, aktyvus: true });
      ZMONES.push({ id: vardas, vardas: pilnasVardas });
      return { vardas };
    }
    const r = await this.funkcija("sukurti", { vardas, pilnas_vardas: pilnasVardas, role, slaptazodis });
    if (!r || !r.klaida) await Duomenys.darbuotojai();
    return r;
  },

  async keistiSlaptazodi(n, slaptazodis) {
    if (!LIVE) { DemoNaudotojai.keisti(n.vardas, { slaptazodis }); return {}; }
    return await this.funkcija("keisti_slaptazodi", { id: n.id, slaptazodis });
  },

  async istrinti(n) {
    if (!LIVE) {
      DemoNaudotojai.irasyti(DemoNaudotojai.visi().filter(x => x.vardas !== n.vardas));
      return {};
    }
    const r = await this.funkcija("trinti", { id: n.id });
    if (!r || !r.klaida) await Duomenys.darbuotojai();
    return r;
  },

  async perjungti(n) {
    if (!LIVE) { DemoNaudotojai.keisti(n.vardas, { aktyvus: !n.aktyvus }); return {}; }
    const r = await this.funkcija("aktyvumas", { id: n.id, aktyvus: !n.aktyvus });
    if (!r || !r.klaida) await Duomenys.darbuotojai();
    return r;
  }
};

/* ---------------------------------------------------------------------
   Slaptažodžio generatorius (administratoriui patogumui)
   ------------------------------------------------------------------- */
function sugalvotiSlaptazodi() {
  const zodziai = ["scena","kulisai","prozektorius","uzdanga","pakyla","mikrofonas","kilimas","rampa"];
  const z = zodziai[Math.floor(Math.random() * zodziai.length)];
  return z + "-" + Math.floor(100 + Math.random() * 900);
}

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
    // tik šis įrenginys — kitaip atsijungus telefone nutrūktų ir visų kitų seansai
    if (Duomenys.sb) await Duomenys.sb.auth.signOut({ scope: "local" });
  },

  adminas() { return this.as && this.as.role === "administratorius"; }
};

/* ---------------------------------------------------------------------
   Naudotojų valdymas (tik administratoriui)
   ------------------------------------------------------------------- */
const Naudotojai = {
  async sarasas() {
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
    const r = await this.funkcija("sukurti", { vardas, pilnas_vardas: pilnasVardas, role, slaptazodis });
    if (!r || !r.klaida) await Duomenys.darbuotojai();
    return r;
  },

  async keistiSlaptazodi(n, slaptazodis) {
    return await this.funkcija("keisti_slaptazodi", { id: n.id, slaptazodis });
  },

  async istrinti(n) {
    const r = await this.funkcija("trinti", { id: n.id });
    if (!r || !r.klaida) await Duomenys.darbuotojai();
    return r;
  },

  async perjungti(n) {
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

# MKC darbai

**Veikianti programėlė:** https://sauliuslisauskas.github.io/mkc-darbai/
**Duomenų bazė:** Supabase projektas `mkc-darbai` (Europa), prijungtas `config.js` faile.
**Paskyrų funkcija:** `naudotojai` (Edge Function) — įdiegta.
**Pranešimų funkcija:** `pranesimai` (Edge Function) — įdiegta.
**Teisės:** įjungtas griežtas variantas (`teises.sql`) — darbus kuria ir keičia tik administratorius, darbuotojas gali pažymėti tik savo darbo atlikimą.

Ūkio ir renginių darbų programėlė Marijampolės kultūros centrui.
Veikia naršyklėje, įsidiegia į telefoną kaip programėlė (PWA), duomenys
atsinaujina realiu laiku visuose įrenginiuose.

## Failai

| Failas | Kam |
|---|---|
| `index.html` | programėlės puslapis |
| `app.js` | visa logika ir duomenų sluoksnis |
| `styles.css` | išvaizda (tamsi / šviesi) |
| `prisijungimas.js` | prisijungimas, rolės, paskyrų valdymas |
| `supabase/functions/naudotojai` | serverio dalis: paskyrų kūrimas ir slaptažodžiai |
| `config.js` | **vienintelis failas, kurį redaguoji** — Supabase adresas ir raktas |
| `manifest.webmanifest`, `sw.js`, `icon-*.png` | kad įsidiegtų į telefoną ir atsidarytų be ryšio |
| `schema.sql` | duomenų bazės sukūrimas |

## 1. Duomenų bazė (Supabase)

1. supabase.com -> New project. Regioną rinktis **Frankfurt (eu-central-1)**, kad duomenys liktų ES.
2. SQL Editor -> New query -> įklijuoti visą `schema.sql` -> Run.
3. Settings -> API: nusikopijuoti **Project URL** ir **anon public** raktą.
4. Įrašyti juos į `config.js`.

> `anon` raktas yra viešas pagal paskirtį — jį saugo duomenų bazės teisės (RLS).
> `service_role` raktas yra slaptas ir į šiuos failus nededamas niekada.

## 2. Patalpinimas

Bet kuris statinis hostingas tinka, nes serverio pusės čia nėra.

**GitHub Pages** (nemokamai): įkelti failus į saugyklą -> Settings -> Pages ->
Source: `main` / root. Po poros minučių adresas veikia.

**Savas hostingas**: tiesiog nukopijuoti failus į subdomeno katalogą, pvz.
`darbai.marijampoleskc.lt`. Būtinas HTTPS — be jo programėlė neįsidiegia į telefoną.

## 3. Įsidiegimas į telefoną

- **Android (Chrome):** atsidarius nuorodą pasirodo juosta „Įdiegti“, arba meniu -> „Įdiegti programėlę“.
- **iPhone (Safari):** dalintis -> „Į pagrindinį ekraną“. Tik taip „iPhone“ leidžia ir pranešimus.

Įsidiegus atsiranda ikona, programėlė atsidaro be naršyklės juostos ir atsimena, kas prisijungęs.

## 4. Kas veikia dabar

- Koordinatoriaus vaizdas: dienų juosta, nepriskirti darbai atskirai, **kelių atsakingų priskyrimas vienam darbui**, būsenos, naujo darbo forma, pavėluotų darbų įspėjimas.
- Darbuotojo vaizdas telefone: tik jo darbai, suskirstyti į šiandien / rytoj / vėliau / be termino, mygtukai „Pradėjau“ ir „Atlikta“; kai darbą atlieka keli, matoma, su kuo kartu.
- Pakeitimas viename įrenginyje per sekundę matomas visuose kituose.
- Kiekvienas būsenos, atsakingo ir laiko pakeitimas rašomas į `istorija` lentelę.
- Tamsi ir šviesi aplinka.

## 4a. Prisijungimai

Prisijungimo vardas sudaromas iš vardo ir pavardės: **vardas.pavarde**
(lietuviškos raidės pakeičiamos lotyniškomis: Artūras Matukynas -> `arturas.matukynas`).
Viduje tai virsta el. pašto adresu `vardas.pavarde@marijampoleskc.lt`, bet
darbuotojui matomas tik trumpas vardas.

**Slaptažodžius kuria ir keičia tik administratorius.** Darbuotojas negali nei
užsiregistruoti, nei pasikeisti slaptažodžio — paskyrų skiltyje („👤“ mygtukas
viršuje) administratorius sukuria paskyrą, sugeneruoja slaptažodį, prireikus jį
pakeičia arba paskyrą išjungia. Išjungus naudotoją, jo seansas nutraukiamas iš karto.

Kad slaptas `service_role` raktas nepatektų į naršyklę, paskyrų veiksmai vykdomi
serveryje — `supabase/functions/naudotojai`. Įdiegimas:

```
supabase functions deploy naudotojai
```

Funkcija pati patikrina, ar kreipiasi administratorius; iš kitų ji priima tik atmetimą.

## 4b. Rolės

| | Administratorius | Darbuotojas |
|---|---|---|
| Kurti darbus | taip | ne |
| Priskirti / keisti atsakingus | taip | ne |
| Perkelti į kitą dieną ar laiką | taip | ne |
| Keisti būseną, nukelti | taip | ne |
| Ištrinti | taip | ne |
| Pažymėti atliktu / atžymėti | taip | tik savo darbus |

Kai darbas priskirtas keliems, bet kuriam jį pažymėjus, jis tampa atliktas
visiems — prie būsenos lieka, kas ir kada pažymėjo (`atliko` laukas).

## 4c. Atvaizdavimas „Google“ dokumente (pereinamuoju laikotarpiu)

Vienos krypties: programėlė -> dokumentas. Dokumente rankomis nerašoma.

1. „Supabase“ -> Edge Functions -> Secrets: pridėti `LAPAS_TOKENAS` (atsitiktinė eilutė).
2. Sukurti „Google“ dokumentą -> Plėtiniai -> Apps Script -> įklijuoti `google-dokumentas/Code.gs`.
3. Projekto nustatymai -> Scenarijaus ypatybės:
   - `LAPAS_URL` = `https://fblaecrehgajrspadljm.supabase.co/functions/v1/dienos-lapas`
   - `LAPAS_TOKENAS` = tas pats raktas
4. Įvykdyti funkciją `atnaujinti` (patvirtinti leidimus), tada `sukurtiLaikmati` — dokumentas atsinaujins kas valandą.

Funkcija `dienos-lapas` atiduoda artimiausių 7 dienų darbus ir budėjimus; ji tik skaito.

## 5. Kiti žingsniai

1. **Prisijungimai.** Dabar rolė pasirenkama viršuje ir tai veikia tik kaip peržiūra — teises realiai įgyvendina tik prisijungimai. Įjungus Supabase Auth, darbuotojas prisijungia nuoroda iš el. pašto (magic link) arba darbine „Google“ paskyra, ir `schema.sql` B varianto teisės apsaugo duomenis.
2. **Rytinė suvestinė.** Vienas laiškas 7:00 su dienos darbais ir vakarykščiais pakeitimais (Supabase Edge Function + cron).
3. **Pranešimai į telefoną** tik trims atvejams: naujas šiandienos darbas, atšaukimas, pasikeitęs laikas.
4. **Ryšys su renginių grafiku** — kad užduotys gimtų iš renginio kortelės, o ne būtų vedamos ranka.

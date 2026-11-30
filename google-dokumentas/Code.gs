/* =====================================================================
   MKC DARBAI -> „Google“ dokumentas
   Vienos krypties atvaizdavimas: dokumentas perrašomas iš programėlės.
   Dokumente rankomis nieko nerašyti — pakeitimai bus perrašyti.

   Įdiegimas (vieną kartą):
   1. Sukurti naują „Google“ dokumentą, pavadinti „MKC darbai“.
   2. Meniu Plėtiniai -> Apps Script.
   3. Įklijuoti visą šį failą vietoj ten esančio kodo.
   4. Meniu Projekto nustatymai -> Scenarijaus ypatybės -> pridėti dvi:
        LAPAS_URL     = funkcijos adresas (gausi iš administratoriaus)
        LAPAS_TOKENAS = slaptas raktas
   5. Grįžti į redaktorių, pasirinkti funkciją „atnaujinti" ir paspausti
      Vykdyti. Pirmą kartą „Google“ paprašys leidimo — patvirtinti.
   6. Pasirinkti funkciją „sukurtiLaikmati" ir ją įvykdyti vieną kartą:
      dokumentas bus atnaujinamas kas valandą.
   ===================================================================== */

var DIENU = 7;   // kiek dienų į priekį rodyti

// Viešasis „Supabase“ raktas — jis viešas pagal paskirtį, duomenis saugo
// atskiras LAPAS_TOKENAS ir duomenų bazės teisės.
var VIESAS_RAKTAS = 'sb_publishable_OPeQ1TddL2k9pdUPNwFSuQ_OX8eYthe';

function sukurtiLaikmati() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('atnaujinti').timeBased().everyHours(1).create();
  atnaujinti();
}

function atnaujinti() {
  var p = PropertiesService.getScriptProperties();
  var url = p.getProperty('LAPAS_URL');
  var tok = p.getProperty('LAPAS_TOKENAS');
  if (!url || !tok) throw new Error('Nenustatytos scenarijaus ypatybės LAPAS_URL ir LAPAS_TOKENAS');

  var atsakas = UrlFetchApp.fetch(url + '?dienu=' + DIENU, {
    headers: {
      'x-lapas-tokenas': tok,
      'apikey': VIESAS_RAKTAS,
      'Authorization': 'Bearer ' + VIESAS_RAKTAS
    },
    muteHttpExceptions: true
  });
  if (atsakas.getResponseCode() !== 200) {
    throw new Error('Nepavyko gauti duomenų: ' + atsakas.getContentText());
  }
  rasyti(JSON.parse(atsakas.getContentText()));
}

function rasyti(d) {
  var doc = DocumentApp.getActiveDocument();
  var b = doc.getBody();
  b.clear();

  var ant = b.appendParagraph('MKC DARBAI');
  ant.setHeading(DocumentApp.ParagraphHeading.HEADING1);

  var laikas = Utilities.formatDate(new Date(d.sugeneruota), 'Europe/Vilnius', 'yyyy-MM-dd HH:mm');
  var info = b.appendParagraph('Atnaujinta ' + laikas +
    '. Dokumentas generuojamas automatiškai — rankomis nekeisti, pakeitimai bus perrašyti.');
  info.setItalic(true).setForegroundColor('#888888').setFontSize(9);

  var dienos = Object.keys(d.dienos).sort();
  if (!dienos.length) {
    b.appendParagraph('Artimiausiomis dienomis darbų nesuplanuota.');
    return;
  }

  dienos.forEach(function (data) {
    var v = d.dienos[data];
    var h = b.appendParagraph(ilgaData(data));
    h.setHeading(DocumentApp.ParagraphHeading.HEADING2);

    if (!v.darbai.length) {
      b.appendParagraph('Darbų nėra.').setForegroundColor('#888888').setFontSize(10);
    }

    v.darbai.forEach(function (x) {
      var t = (x.laikas ? x.laikas + '  ' : '') + x.uzduotis;
      var el = b.appendListItem(t).setGlyphType(DocumentApp.GlyphType.BULLET);
      if (x.atlikta) el.setStrikethrough(true).setForegroundColor('#888888');
      var smulk = [];
      if (x.vieta) smulk.push(x.vieta);
      if (x.kas && x.kas.length) smulk.push(x.kas.join(', '));
      if (smulk.length) {
        b.appendParagraph('     ' + smulk.join(' · ')).setFontSize(9).setForegroundColor('#888888');
      }
    });

    v.budejimai.forEach(function (x) {
      var t = 'BUDĖJIMAS: ' + (x.laikas ? x.laikas + ' ' : '') + x.uzduotis +
              (x.kas && x.kas.length ? '  (budi: ' + x.kas.join(', ') + ')' : '  (budintis nepaskirtas)');
      b.appendParagraph(t).setBold(true).setForegroundColor('#c1272d');
    });
  });
}

function ilgaData(iso) {
  var men = ['sausio','vasario','kovo','balandžio','gegužės','birželio',
             'liepos','rugpjūčio','rugsėjo','spalio','lapkričio','gruodžio'];
  var sav = ['sekmadienis','pirmadienis','antradienis','trečiadienis',
             'ketvirtadienis','penktadienis','šeštadienis'];
  var d = new Date(iso + 'T12:00:00');
  return men[d.getMonth()] + ' ' + d.getDate() + ' d., ' + sav[d.getDay()];
}

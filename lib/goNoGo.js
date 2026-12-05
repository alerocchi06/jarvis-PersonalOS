// Go / No-Go (5 dic 2026, brainstorming con Gemini e Groq: "come il controllo prima del decollo"). Davanti a un dilemma ("esco
// stasera?", "compro le scarpe da 90 €?") si guardano poche voci dei TUOI dati e si dà un verdetto netto, con i motivi, senza prediche.
// Il verdetto lo decide questo codice, non un modello: l'agente lo racconta soltanto (strumento go_no_go, lib/agentTools.js).
// Pura: niente rete, niente orologio. Provata in tests/goNoGo.test.mjs.
//
// dati: {
//   costo: euro della cosa da decidere, o null;
//   spesaMese: euro spesi da inizio mese; budgetMese: somma dei tetti di spesa, o null se non impostati;
//   oreSonno: ore dormite stanotte, o null;
//   esame: { materia, giorni } il prossimo esame, o null;
//   primoDomani: { ora: "HH:MM", titolo } il primo impegno di domani, o null;
//   taskInRitardo: quanti
// }
// → { esito: "GO" | "VALUTA" | "NO-GO", voci: [{ voce, stato: "ok" | "attenzione" | "stop", testo }] } — le voci più gravi prima.

const PESO = { stop: 0, attenzione: 1, ok: 2 };
const euro = (x) => `${Math.round(x)} €`;

export function goNoGo({ costo = null, spesaMese = 0, budgetMese = null, oreSonno = null, esame = null, primoDomani = null, taskInRitardo = 0 } = {}) {
  const voci = [];

  // soldi: quanto resta nel budget del mese, e quanto ne mangerebbe questa cosa
  if (Number.isFinite(budgetMese) && budgetMese > 0) {
    const resta = budgetMese - (Number(spesaMese) || 0);
    if (Number.isFinite(costo) && costo > 0) {
      if (costo > resta) voci.push({ voce: "soldi", stato: "stop", testo: `costa ${euro(costo)}, nel budget del mese restano ${euro(Math.max(0, resta))}` });
      else if (costo > resta * 0.5) voci.push({ voce: "soldi", stato: "attenzione", testo: `costa ${euro(costo)}: più di metà dei ${euro(resta)} che restano nel mese` });
      else voci.push({ voce: "soldi", stato: "ok", testo: `costa ${euro(costo)}, restano ${euro(resta - costo)} nel mese` });
    } else if (resta < 0) voci.push({ voce: "soldi", stato: "attenzione", testo: `il budget del mese è già sforato di ${euro(-resta)}` });
    else voci.push({ voce: "soldi", stato: "ok", testo: `restano ${euro(resta)} nel budget del mese` });
  }

  // sonno di stanotte
  if (Number.isFinite(oreSonno) && oreSonno > 0) {
    const h = Math.round(oreSonno * 10) / 10;
    if (oreSonno < 5) voci.push({ voce: "sonno", stato: "stop", testo: `stanotte hai dormito solo ${h} ore` });
    else if (oreSonno < 6.5) voci.push({ voce: "sonno", stato: "attenzione", testo: `stanotte hai dormito ${h} ore` });
    else voci.push({ voce: "sonno", stato: "ok", testo: `hai dormito ${h} ore` });
  }

  // il prossimo esame
  if (esame && Number.isFinite(esame.giorni) && esame.giorni >= 0) {
    const quando = esame.giorni === 0 ? "oggi" : esame.giorni === 1 ? "domani" : `tra ${esame.giorni} giorni`;
    if (esame.giorni <= 1) voci.push({ voce: "esame", stato: "stop", testo: `esame di ${esame.materia} ${quando}` });
    else if (esame.giorni <= 3) voci.push({ voce: "esame", stato: "attenzione", testo: `esame di ${esame.materia} ${quando}` });
    else voci.push({ voce: "esame", stato: "ok", testo: `il prossimo esame (${esame.materia}) è ${quando}` });
  }

  // domani mattina
  if (primoDomani && /^\d\d:\d\d$/.test(primoDomani.ora || "")) {
    const [h, m] = primoDomani.ora.split(":").map(Number);
    const minuti = h * 60 + m;
    if (minuti < 8 * 60) voci.push({ voce: "domani", stato: "attenzione", testo: `domani alle ${primoDomani.ora} hai ${primoDomani.titolo}` });
    else if (minuti < 9 * 60 + 30) voci.push({ voce: "domani", stato: "attenzione", testo: `domani si parte presto: ${primoDomani.titolo} alle ${primoDomani.ora}` });
    else voci.push({ voce: "domani", stato: "ok", testo: `domani il primo impegno è alle ${primoDomani.ora}` });
  } else voci.push({ voce: "domani", stato: "ok", testo: "domani mattina sei libero" });

  // arretrato
  const n = Number(taskInRitardo) || 0;
  if (n >= 3) voci.push({ voce: "arretrato", stato: "attenzione", testo: `${n} task in ritardo` });
  else if (n > 0) voci.push({ voce: "arretrato", stato: "ok", testo: n === 1 ? "un task in ritardo" : `${n} task in ritardo` });

  voci.sort((a, b) => PESO[a.stato] - PESO[b.stato]);
  const stop = voci.filter((v) => v.stato === "stop").length;
  const attenzione = voci.filter((v) => v.stato === "attenzione").length;
  const esito = stop ? "NO-GO" : attenzione >= 2 ? "VALUTA" : "GO";
  return { esito, voci };
}

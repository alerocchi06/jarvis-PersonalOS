// Catture già pronte e automazioni suggerite (dic 2026, idee 8 e 224 approvate dall'utente). Una cattura pronta è una frase
// salvata ("pranzo solito", "benzina 40") che compare come chip sotto la barra: un tocco la mette nella barra, pronta da mandare.
// Jarvis le propone da solo quando vede che scrivi la stessa cosa più volte ("lo scrivi spesso il lunedì: la rendo pronta?").
// Pura, senza rete né orologio: provata in tests/catturePronte.test.mjs. Chi la usa: app/api/capture/ripetute e CaptureBar.

const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
export const MAX_PRONTE = 8;

/** La forma di confronto di una frase: minuscole, senza accenti né punteggiatura, spazi singoli. */
export function normalizza(testo) {
  return String(testo || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9€]+/g, " ").trim();
}

/**
 * Le frasi scritte almeno `min` volte (catture: [{ text, createdAt }]), dalla più frequente; al massimo `max`. Per ognuna il testo
 * dell'ultima volta (com'era scritto), quante volte, e il giorno della settimana se almeno 2 volte su 3 cadono lo stesso giorno.
 * Le frasi troppo corte o troppo lunghe non sono scorciatoie utili.
 */
export function ripetute(catture = [], { min = 3, max = 3, escludi = [] } = {}) {
  const fuori = new Set(escludi.map(normalizza));
  const gruppi = new Map();
  for (const c of catture) {
    const k = normalizza(c?.text);
    if (k.length < 4 || k.length > 60 || fuori.has(k)) continue;
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(c);
  }
  return [...gruppi.values()]
    .filter((g) => g.length >= min)
    .map((g) => {
      const ordinate = [...g].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      const conti = new Map();
      for (const c of g) {
        const d = new Date(c.createdAt);
        if (Number.isNaN(d.getTime())) continue;
        const gs = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Rome", weekday: "short" }).format(d);
        conti.set(gs, (conti.get(gs) || 0) + 1);
      }
      const [top, n] = [...conti].sort((a, b) => b[1] - a[1])[0] || [];
      const idx = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(top);
      return { testo: String(ordinate[0].text).trim(), volte: g.length, giorno: n && n / g.length >= 2 / 3 && idx >= 0 ? GIORNI[idx] : null };
    })
    .sort((a, b) => b.volte - a.volte || a.testo.localeCompare(b.testo))
    .slice(0, max);
}

/** L'elenco delle pronte con una frase in più (in cima, senza doppioni, al massimo MAX_PRONTE). */
export function aggiungiPronta(pronte = [], testo) {
  const t = String(testo || "").trim();
  if (!t) return pronte;
  return [t, ...pronte.filter((p) => normalizza(p) !== normalizza(t))].slice(0, MAX_PRONTE);
}

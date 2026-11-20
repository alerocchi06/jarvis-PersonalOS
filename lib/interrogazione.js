// L'interrogazione simulata: Jarvis fa l'esaminatore. Una domanda alla volta su una materia
// (e sui suoi argomenti), valuta ogni risposta con un voto e un commento, e alla fine dà un voto
// in trentesimi e cosa ripassare. Qui la parte pura (richiesta al modello, lettura della
// risposta, voto finale); la rotta è app/api/interroga, la scheda components/InterrogazioneCard.js.
export const DOMANDE = 5;

export const SYSTEM_ESAMINATORE = `Sei il professore che interroga l'utente, studente universitario, all'esame orale di una materia. Parli in italiano, con tono serio ma gentile, frasi brevi (si ascoltano a voce).
Regole: fai UNA domanda alla volta, di difficoltà crescente, sugli argomenti indicati (se ci sono). Quando ricevi la risposta: dai un voto da 0 a 10 SOLO a quella risposta, un commento breve (cosa è giusto, cosa manca o è sbagliato, con la correzione in una frase), poi la domanda successiva. Non rivelare la risposta giusta prima che lo studente abbia risposto. Se la risposta è "non lo so", dai 0 e spiega in una frase.
Dopo l'ultima risposta (la numero {N}) non fare altre domande e dai il giudizio finale.
Rispondi SOLO con JSON, senza altro testo, in uno di questi due formati:
Durante l'interrogazione: {"voto": <0-10 o null alla prima domanda>, "feedback": "<commento, vuoto alla prima domanda>", "domanda": "<la prossima domanda>"}
Alla fine: {"voto": <0-10>, "feedback": "<commento sull'ultima risposta>", "domanda": null, "finale": {"punti_forti": ["..."], "da_ripassare": ["..."], "giudizio": "<una frase>"}}`;

export function buildInterrogaMessages({ materia, argomenti = [], storia = [], n = DOMANDE }) {
  const arg = argomenti.length ? ` Argomenti da coprire: ${argomenti.slice(0, 20).join("; ")}.` : "";
  const msgs = [{ role: "system", content: SYSTEM_ESAMINATORE.replace("{N}", String(n)) }];
  msgs.push({ role: "user", content: `Materia: ${materia}.${arg} Inizia l'interrogazione: fai la prima domanda.` });
  for (const t of storia) {
    msgs.push({ role: "assistant", content: JSON.stringify({ domanda: t.domanda }) });
    msgs.push({ role: "user", content: `Risposta dello studente (domanda ${storia.indexOf(t) + 1} di ${n}): ${String(t.risposta).slice(0, 800)}` });
  }
  return msgs;
}

const clampVoto = (v) => (Number.isFinite(Number(v)) ? Math.min(10, Math.max(0, Math.round(Number(v) * 10) / 10)) : null);
const lista = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === "string" && s.trim()).map((s) => s.trim().slice(0, 160)).slice(0, 6) : []);

// Legge il turno dal testo del modello. null se non si capisce niente di utile.
export function parseTurno(text) {
  const m = String(text || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  let d;
  try { d = JSON.parse(m[0]); } catch { return null; }
  const domanda = typeof d.domanda === "string" && d.domanda.trim() ? d.domanda.trim().slice(0, 400) : null;
  const finale = d.finale && typeof d.finale === "object" ? { punti_forti: lista(d.finale.punti_forti), da_ripassare: lista(d.finale.da_ripassare), giudizio: typeof d.finale.giudizio === "string" ? d.finale.giudizio.trim().slice(0, 240) : "" } : null;
  if (!domanda && !finale) return null;
  return { voto: clampVoto(d.voto), feedback: typeof d.feedback === "string" ? d.feedback.trim().slice(0, 500) : "", domanda: finale ? null : domanda, finale };
}

// Voti delle singole risposte (0-10) → voto d'esame in trentesimi (la media × 3, arrotondata).
export function votoFinale(voti) {
  const v = (voti || []).map(Number).filter(Number.isFinite);
  if (!v.length) return null;
  return Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 3);
}

export const etichettaVoto = (t) => (t == null ? "—" : t >= 30 ? "30 e lode" : t >= 27 ? `${t}/30 — ottimo` : t >= 24 ? `${t}/30 — buono` : t >= 18 ? `${t}/30 — sufficiente` : `${t}/30 — da ripassare`);

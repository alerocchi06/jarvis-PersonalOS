// La ricerca per significato (nov 2026): trova "quella cosa del dentista" anche se la nota dice "appuntamento dall'odontoiatra".
// Ogni elemento (nota, task, spesa, appuntamento) diventa un vettore di numeri (un "embedding") calcolato da un modello,
// e la ricerca confronta i vettori. Qui sta la parte PURA: quali elementi indicizzare, come riconoscere quelli già fatti
// (con un'impronta del testo) e come mostrarli nel formato della ricerca di sempre. Il calcolo dei vettori è in
// lib/embeddings.js, che gira solo quando premi "Cerca per significato" — mai da solo.

export const DIMENSIONI = 256;          // vettori corti: bastano per un archivio personale e costano pochissimo
export const SOGLIA_SIMILARITA = 0.4;    // sotto questa somiglianza un risultato è rumore e non si mostra
export const MAX_TESTO = 600;            // un testo più lungo si taglia prima di calcolare il vettore

// Un'impronta corta e stabile del testo (non serve sia sicura: serve a capire se il testo è cambiato).
export function impronta(testo) {
  let h = 5381;
  const s = String(testo || "");
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${(h >>> 0).toString(36)}-${s.length}`;
}

const taglia = (s, n = MAX_TESTO) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const eur = (v) => (v != null ? `€ ${v}` : "");

// stato: { tasks, memory, expenses, appointments } già letti. Ritorna [{ ref, kind, testo, hash, risultato }]
// dove "risultato" è già nel formato della ricerca di sempre (type, title, subtitle, date, screen, taskId?).
export function elementiDaIndicizzare({ tasks = [], memory = [], expenses = [], appointments = [] } = {}) {
  const out = [];
  const aggiungi = (ref, kind, testo, risultato) => {
    const t = taglia(String(testo || "").replace(/\s+/g, " ").trim());
    if (t.length < 3) return;
    out.push({ ref, kind, testo: t, hash: impronta(t), risultato });
  };
  for (const t of tasks) {
    if (t.completedAt) continue;
    aggiungi(`task:${t.id}`, "task", [t.title, t.persona, t.note].filter(Boolean).join(" — "), { type: "task", title: t.title, subtitle: t.persona || t.note || "", date: t.createdAt, screen: "crm", taskId: t.id });
  }
  for (const m of memory) aggiungi(`memoria:${m.id}`, "memoria", m.text, { type: "memoria", title: m.text, subtitle: "", date: m.createdAt, screen: "review" });
  for (const e of expenses) aggiungi(`spesa:${e.id}`, "spesa", `${e.description || ""} ${eur(e.amount)}`, { type: "spesa", title: e.description, subtitle: eur(e.amount), date: e.createdAt, screen: "finanze" });
  for (const a of appointments) aggiungi(`appuntamento:${a.id}`, "appuntamento", a.title, { type: "appuntamento", title: a.title, subtitle: a.start ? new Date(a.start).toLocaleDateString("it-IT", { day: "2-digit", month: "short" }) : "", date: a.start, screen: "home" });
  return out;
}

// esistenti: [{ ref, hash }] dall'indice. Ritorna { daFare (nuovi o cambiati), daTogliere (non esistono più), aggiornati }.
export function daAggiornare(elementi, esistenti = []) {
  const noti = new Map(esistenti.map((e) => [e.ref, e.hash]));
  const attuali = new Set(elementi.map((e) => e.ref));
  const daFare = elementi.filter((e) => noti.get(e.ref) !== e.hash);
  const daTogliere = esistenti.filter((e) => !attuali.has(e.ref)).map((e) => e.ref);
  return { daFare, daTogliere, aggiornati: elementi.length - daFare.length };
}

// trovati: [{ ref, similarity }] dall'indice; mappa: Map(ref → elemento). Ritorna i risultati nel formato di /api/search.
export function risultatiDaTrovati(trovati = [], mappa, limite = 12) {
  return trovati
    .filter((t) => Number(t.similarity) >= SOGLIA_SIMILARITA && mappa.has(t.ref))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limite)
    .map((t) => ({ ...mappa.get(t.ref).risultato, somiglianza: Math.round(t.similarity * 100) / 100 }));
}

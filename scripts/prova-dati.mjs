// I dati finti dell'ambiente di prova (dic 2026). L'app filtra OGNI lettura e scrittura per USER_ID (lib/storeParts/user.js):
// avviata con USER_ID=prova vede solo le righe dell'utente "prova", nello stesso database, senza mai toccare quelle vere.
// Questo script cancella e riscrive i dati dell'utente di prova con un mondo finto e realistico (task, impegni, esami, persone,
// spese, catture, notifiche), con le date calcolate da oggi. Si lancia con:  npm run prova:dati
// Sicurezza: rifiuta qualsiasi utente che non inizi con "prova" — non può cancellare i dati veri nemmeno per sbaglio.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const UTENTE = process.env.PROVA_USER_ID || "prova";
if (!/^prova[a-z0-9-]*$/.test(UTENTE)) { console.error(`Rifiuto: "${UTENTE}" non è un utente di prova.`); process.exit(1); }

const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const oggi = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
const giorno = (n) => new Date(Date.parse(`${oggi}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
// un'ora di Roma in un certo giorno → istante (inverno +1, estate +2: basta per dei dati finti)
const alle = (n, hhmm) => { const d = giorno(n); const off = [4, 5, 6, 7, 8, 9].includes(Number(d.slice(5, 7))) ? 2 : 1; const [h, m] = hhmm.split(":").map(Number); return new Date(Date.parse(`${d}T00:00:00Z`) + ((h - off) * 60 + m) * 60000).toISOString(); };
const id = () => crypto.randomUUID();
const ora = new Date().toISOString();

async function svuota(tabella) {
  const { error } = await db.from(tabella).delete().eq("user_id", UTENTE);
  if (error && !/does not exist|schema cache/i.test(error.message)) throw new Error(`${tabella}: ${error.message}`);
}
async function metti(tabella, righe) {
  const { error } = await db.from(tabella).insert(righe.map((r) => ({ user_id: UTENTE, ...r })));
  if (error) throw new Error(`${tabella}: ${error.message}`);
}

const TABELLE = ["tasks", "appointments", "people", "expenses", "captures", "notifiche"];
for (const t of TABELLE) await svuota(t);
await svuota("profile");

await metti("profile", [{
  name: "Prova", role: "studente", city: "Milano", focus: "esami di gennaio", calorie_goal: 2200,
  habits: [{ id: "acqua", name: "Acqua", target: 8 }, { id: "lettura", name: "Leggere 20 minuti" }, { id: "palestra", name: "Palestra" }],
  university: {
    scheduleFrom: giorno(-60), scheduleTo: giorno(40), subjectColors: {},
    schedule: [
      { id: "p1", subject: "Analisi 1", day: 0, start: "08:30", end: "10:00", room: "7T" },
      { id: "p2", subject: "Fisica 1", day: 1, start: "14:30", end: "16:00", room: "1P" },
      { id: "p3", subject: "Analisi 1", day: 2, start: "10:00", end: "11:30", room: "7T" },
      { id: "p4", subject: "Algebra", day: 3, start: "11:30", end: "13:00", room: "5S" },
    ],
    exams: [
      { id: "e0", subject: "Chimica", date: giorno(-40), time: "09:00", location: "aula 1", topics: [] },
      { id: "e1", subject: "Fisica 1", date: giorno(6), time: "09:00", location: "aula 1P", topics: [{ id: "t1", text: "Cinematica", done: true }, { id: "t2", text: "Dinamica", done: false }] },
      { id: "e2", subject: "Analisi 1", date: giorno(20), time: null, location: null, topics: [] },
    ],
    listeCondivise: [{ id: "lista-spesa", nome: "Spesa di casa", creata: oggi, voci: [{ id: "v1", testo: "latte", fatto: false }, { id: "v2", testo: "pane", fatto: true, da: "Anna" }] }],
  },
}]);

// righe con colonne diverse: PostgREST mette null dove manca, quindi i valori di serie vanno scritti
const conDiSerie = (righe, serie) => righe.map((r) => ({ ...serie, ...r }));
await metti("tasks", conDiSerie([
  { id: id(), title: "Pagare la bolletta della luce", fascia: "in-ritardo", temperatura: "caldo", created_at: ora, position: 0 },
  { id: id(), title: "Scrivere a Marco per gli appunti", fascia: "oggi", persona: "Marco", temperatura: "tiepido", created_at: ora, position: 1, note: "- [x] trovare il suo numero\n- [ ] chiedere le pagine di Analisi" },
  { id: id(), title: "Ripassare cinematica", fascia: "oggi", temperatura: "caldo", created_at: ora, position: 2 },
  { id: id(), title: "Prenotare il dentista", fascia: "questa-settimana", temperatura: "freddo", created_at: ora, position: 3, tags: [`giorno:${giorno(2)}`] },
  { id: id(), title: "Comprare un regalo per Giulia", fascia: "più-avanti", created_at: ora, position: 4 },
  { id: id(), title: "Portare fuori la differenziata", fascia: "oggi", created_at: ora, position: 5, completed_at: ora },
], { tags: [], temperatura: "tiepido", note: null, persona: null, completed_at: null }));

await metti("appointments", [
  { id: id(), title: "Cena con Marco e Giulia", start_at: alle(0, "20:30"), end_at: alle(0, "22:30"), source: "prova", created_at: ora, documents: [] },
  { id: id(), title: "Ricevimento di Fisica · Università di Milano", start_at: alle(0, "15:00"), end_at: alle(0, "16:00"), source: "prova", created_at: ora, documents: [] },
  { id: id(), title: "Telefonata con la banca", start_at: alle(0, "15:30"), end_at: alle(0, "15:45"), source: "prova", created_at: ora, documents: [] },   // si sovrappone al ricevimento
  { id: id(), title: "Colloquio tirocinio · Centrale, Milano", start_at: alle(0, "16:10"), end_at: alle(0, "17:00"), source: "prova", created_at: ora, documents: [] },   // 10 minuti dopo, dall'altra parte della città
  { id: id(), title: "Inter - Atalanta", start_at: alle(3, "15:00"), end_at: alle(3, "17:00"), source: "prova", created_at: ora, documents: [{ id: id(), name: "biglietto.pdf", mimeType: "application/pdf", dataBase64: "", uploadedAt: ora }] },
]);

await metti("people", [
  { id: id(), name: "Marco", birthday: `2001-${giorno(5).slice(5)}` },
  { id: id(), name: "Giulia", birthday: "2002-03-14" },
]);

await metti("expenses", [
  { id: id(), description: "Spesa Esselunga", amount: 42.3, created_at: alle(-1, "18:00"), source: "prova" },
  { id: id(), description: "Pizza", amount: 12, created_at: alle(-2, "21:00"), source: "prova" },
  { id: id(), description: "Abbonamento GTT", amount: 38, created_at: alle(-10, "09:00"), source: "prova" },
]);

// tre volte la stessa frase: la barra di cattura propone di renderla "pronta"
await metti("captures", [-14, -7, -1].map((n) => ({ id: id(), text: "spesa esselunga", destination: "finanze", urgency: "oggi", via: "prova", created_at: alle(n, "18:00") })));

await metti("notifiche", [
  { id: id(), tipo: "posta_urgente", titolo: "Banca: nuovo accesso al conto", testo: "C'è stato un accesso da un dispositivo nuovo: controlla se eri tu.", schermata: "notifiche", letta: false, created_at: alle(0, "08:00") },
  { id: id(), tipo: "posta", titolo: "2 email importanti", testo: "• Il Ateneo conferma l'iscrizione all'appello di Fisica\n• La palestra cambia orari a dicembre", schermata: "notifiche", letta: false, created_at: alle(-1, "07:30") },
]);

console.log(`Fatto: dati finti per l'utente "${UTENTE}" (oggi = ${oggi}).`);

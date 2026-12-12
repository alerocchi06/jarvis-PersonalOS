// I dati finti dell'ambiente di prova (dic 2026). L'app filtra OGNI lettura e scrittura per USER_ID (lib/storeParts/user.js):
// avviata con USER_ID=prova vede solo le righe dell'utente "prova", nello stesso database, senza mai toccare quelle vere.
// Questo script cancella e riscrive i dati dell'utente di prova con un mondo finto e realistico (task, impegni, esami, persone,
// spese, catture, notifiche), con le date calcolate da oggi. Si lancia con:  npm run prova:dati
// Sicurezza: rifiuta qualsiasi utente che non inizi con "prova" — non può cancellare i dati veri nemmeno per sbaglio.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { testoScadenzaAbbonamento, testoCambioPrezzoAbbonamento } from "../lib/notificaTesto.js";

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
  // Abbonamenti per testare notifiche scadenza (due rate passate a 30gg = pattern mensile vero)
  { id: id(), description: "Netflix", amount: 15.99, created_at: alle(-59, "10:00"), source: "prova" },
  { id: id(), description: "Netflix", amount: 15.99, created_at: alle(-29, "10:00"), source: "prova" },
  { id: id(), description: "Spotify", amount: 9.99, created_at: alle(-58, "10:00"), source: "prova" },
  { id: id(), description: "Spotify", amount: 9.99, created_at: alle(-28, "10:00"), source: "prova" },
  { id: id(), description: "Palestra", amount: 49.99, created_at: alle(-55, "10:00"), source: "prova" },
  { id: id(), description: "Palestra", amount: 49.99, created_at: alle(-25, "10:00"), source: "prova" },
  // Abbonamento con cambio prezzo recente: 3 rate a 15.99, poi 1 rata ieri a 17.99 (+12,5%)
  { id: id(), description: "Disney+", amount: 15.99, created_at: alle(-91, "10:00"), source: "prova" },
  { id: id(), description: "Disney+", amount: 15.99, created_at: alle(-61, "10:00"), source: "prova" },
  { id: id(), description: "Disney+", amount: 15.99, created_at: alle(-31, "10:00"), source: "prova" },
  { id: id(), description: "Disney+", amount: 17.99, created_at: alle(-1, "10:00"), source: "prova" },
]);

// tre volte la stessa frase: la barra di cattura propone di renderla "pronta"
await metti("captures", [-14, -7, -1].map((n) => ({ id: id(), text: "spesa esselunga", destination: "finanze", urgency: "oggi", via: "prova", created_at: alle(n, "18:00") })));

await metti("notifiche", [
  { id: id(), tipo: "posta_urgente", titolo: "Banca: nuovo accesso al conto", testo: "C'è stato un accesso da un dispositivo nuovo: controlla se eri tu.", schermata: "notifiche", letta: false, created_at: alle(0, "08:00") },
  { id: id(), tipo: "posta", titolo: "2 email importanti", testo: "• Il Ateneo conferma l'iscrizione all'appello di Fisica\n• La palestra cambia orari a dicembre", schermata: "notifiche", letta: false, created_at: alle(-1, "07:30") },
  // Notifiche abbonamenti in scadenza (date sempre relative a oggi) - domani, tra 2gg, tra 5gg
  { id: id(), tipo: "abbonamento_scadenza", titolo: "Netflix", testo: testoScadenzaAbbonamento({ importo: 15.99, nextDate: giorno(1) }), schermata: "finanze", rif: `abbonamento-Netflix-${giorno(1)}`, letta: false, created_at: alle(0, "08:00") },
  { id: id(), tipo: "abbonamento_scadenza", titolo: "Spotify", testo: testoScadenzaAbbonamento({ importo: 9.99, nextDate: giorno(2) }), schermata: "finanze", rif: `abbonamento-Spotify-${giorno(2)}`, letta: false, created_at: alle(-2, "08:00") },
  { id: id(), tipo: "abbonamento_scadenza", titolo: "Palestra", testo: testoScadenzaAbbonamento({ importo: 49.99, nextDate: giorno(5) }), schermata: "finanze", rif: `abbonamento-Palestra-${giorno(5)}`, letta: false, created_at: alle(-1, "08:00") },
  // Notifica cambio prezzo recente (Disney+ da 15,99 a 17,99 ieri)
  { id: id(), tipo: "abbonamento_cambio_prezzo", titolo: "Disney+", testo: testoCambioPrezzoAbbonamento({ oldAmount: 15.99, newAmount: 17.99, changePercent: 12.51, direction: "aumento", changeDate: giorno(-1) }), schermata: "finanze", rif: `abbonamento_cambio_prezzo-Disney+-${giorno(-1)}`, letta: false, created_at: alle(0, "08:00") },
]);

console.log(`Fatto: dati finti per l'utente "${UTENTE}" (oggi = ${oggi}).`);

// Allenamenti finti "come da Lyfta" (5 dic 2026): servono a vedere la Palestra e la mappa dei muscoli nell'ambiente di prova.
// Si aggiungono al registro del giorno (daily_logs.health.workouts) senza toccare il resto: le voci src "lyfta" di prova si rimpiazzano.
{
  const serie = (kg, reps) => reps.map((r) => ({ reps: r, weight: kg }));
  const scheda = (n, titolo, minuti, volume, esercizi) => esercizi.map(([nome, gruppo, kg, reps], i) => ({
    exercise: nome, sets: reps.length, reps: reps[0], weight: kg, gruppo, immagine: null,
    allenamento: { id: `prova-${titolo}`, titolo, volume, minuti }, serie: serie(kg, reps),
    at: alle(n, "18:00").replace(/\.\d+Z$/, `.${String(i).padStart(3, "0")}Z`), src: "lyfta", lyftaId: `prova-${titolo}:${i}`,
  }));
  const giorni = [
    [-2, scheda(-2, "Push", 52, 6240, [["Panca piana", "Petto", 75, [8, 6, 5, 5]], ["Military press", "Spalle", 42.5, [8, 6, 6]], ["Dip alle parallele", "Tricipiti", null, [10, 9, 8]], ["Croci ai cavi", "Petto", 15, [12, 12]]])],
    [-4, scheda(-4, "Gambe", 61, 8910, [["Squat", "Quadricipiti", 95, [6, 5, 5]], ["Stacco rumeno", "Femorali", 80, [8, 8]], ["Hip thrust", "Anche", 90, [10, 10]], ["Calf raise", "Polpacci", 60, [15, 15]]])],
    [-6, scheda(-6, "Pull", 48, 5180, [["Trazioni", "Schiena", null, [8, 7, 6]], ["Rematore", "Schiena", 65, [10, 8]], ["Curl con bilanciere", "Bicipiti", 30, [10, 9]], ["Crunch", "Addome", null, [20, 20]]])],
  ];
  for (const [n, voci] of giorni) {
    const data = giorno(n);
    const { data: r } = await db.from("daily_logs").select("*").eq("user_id", UTENTE).eq("date", data).maybeSingle();
    const health = { ...(r?.health || {}) };
    health.workouts = [...(health.workouts || []).filter((w) => !String(w?.lyftaId || "").startsWith("prova-")), ...voci];
    const { error } = r
      ? await db.from("daily_logs").update({ health }).eq("user_id", UTENTE).eq("date", data)
      : await db.from("daily_logs").insert({ user_id: UTENTE, date: data, health });
    if (error) throw new Error(`daily_logs: ${error.message}`);
  }
  console.log("Allenamenti finti da Lyfta: 3 schede.");
}

// Pasti finti degli ultimi 7 giorni (5 dic 2026): servono a vedere le calorie della settimana in Cibo. Si rimpiazzano a ogni giro.
{
  const kcal = [1850, 2100, 1720, 1980, 2250, 1900, 1240];
  for (let i = 0; i < 7; i++) {
    const data = giorno(i - 6);
    const tot = kcal[i];
    const meals = [["colazione", 0.2, "08:00", "Yogurt e frutta"], ["pranzo", 0.45, "13:00", "Pasta al pomodoro e insalata"], ["cena", 0.35, "20:00", "Pollo e verdure"]]
      .filter((m, j) => !(i === 6 && j === 2))   // oggi la cena non c'è ancora
      .map(([tipo, quota, ora, descr]) => ({ id: `prova-pasto-${data}-${tipo}`, type: tipo, time: alle(i - 6, ora), name: descr, calories: Math.round(tot * quota), protein: Math.round(tot * quota * 0.05), carbs: Math.round(tot * quota * 0.12), fat: Math.round(tot * quota * 0.035), at: alle(i - 6, ora) }));
    const { data: r } = await db.from("daily_logs").select("*").eq("user_id", UTENTE).eq("date", data).maybeSingle();
    const tenuti = (r?.meals || []).filter((m) => !String(m?.id || "").startsWith("prova-pasto-"));
    const { error } = r
      ? await db.from("daily_logs").update({ meals: [...tenuti, ...meals] }).eq("user_id", UTENTE).eq("date", data)
      : await db.from("daily_logs").insert({ user_id: UTENTE, date: data, meals, health: {} });
    if (error) throw new Error(`daily_logs pasti: ${error.message}`);
  }
  console.log("Pasti finti: 7 giorni.");
}

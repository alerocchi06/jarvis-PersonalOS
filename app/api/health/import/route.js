import { NextResponse } from "next/server";
import { updateDailyLog } from "@/lib/store";
import { getTodayKey } from "@/lib/date";
import { numeroNeiLimiti, sanificaWatchWorkouts, unisciPalestra } from "@/lib/watchImport";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";
import { oreDiSonno, oreDaDurate } from "@/lib/sonno";
import { totaliDaSalute, unisciTotaleYazio, percentualeGrasso } from "@/lib/cibiImport";
import { soloCampiVuoti } from "@/lib/importVuoto";

// Riceve dati da Salute (Apple Watch) via una Scorciatoia iOS — peso, passi,
// calorie attive, sonno, allenamenti. Non fa nessuna chiamata al modello:
// è un salvataggio diretto, come le altre scritture del sistema.
//
// L'autenticazione non è più qui: il cancello globale (proxy.js,
// Parte 3) protegge già questa rotta come tutte le altre — accetta il
// cookie di sessione o l'intestazione X-Api-Secret con API_SECRET. La
// Scorciatoia userà quest'ultima.
// Le Scorciatoie iOS spediscono spesso i numeri come testo dentro il JSON
// (es. "120" invece di 120) — si converte qui, un solo posto, così chi legge
// questi campi altrove può contare su un numero vero.
const NUMERIC_FIELDS = ["weight", "steps", "activeEnergy", "sleepHours"];
// restingHeartRate (bpm), hrv (ms) e watchWorkouts (gli allenamenti fatti col Watch: [{ type, minutes, kcal?, start? }]) arrivano
// dall'Apple Watch; si ripuliscono in lib/watchImport.js. watchWorkouts NON tocca "workouts", che è il registro della palestra.
const EDITABLE_FIELDS = ["weight", "steps", "activeEnergy", "sleepHours", "workouts", "restingHeartRate", "hrv", "watchWorkouts"];

// La bilancia manda spesso più precisione di quanta ne serva davvero
// (es. 74.199999999998 per un errore di virgola mobile, o comunque più
// di due cifre) — il peso si legge e si manda al medico coi centesimi,
// non oltre.
function round2(n) {
  return Math.round(n * 100) / 100;
}

// Limiti larghi ma reali — servono solo a scartare un numero impazzito
// dalla Scorciatoia (unità sbagliata, somma cumulativa invece del solo
// oggi), mai a correggere un dato plausibile anche se insolito.
const SANITY_MAX = { weight: 400, steps: 200000, activeEnergy: 20000, sleepHours: 24 };

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "corpo non valido" }, { status: 400 });
  }

  const date = typeof body.date === "string" ? body.date : getTodayKey();
  // Il log del giorno ha per chiave la data: una stringa qualunque
  // creerebbe righe fantasma in daily_logs.
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)) {
    return NextResponse.json({ error: "data non valida (serve AAAA-MM-GG)" }, { status: 400 });
  }
  const patch = {};
  // Un campo che arriva ma non supera i controlli finiva scartato senza
  // traccia — chi guarda solo "ho lanciato la Scorciatoia e non è
  // cambiato niente" non aveva modo di sapere se il valore non era mai
  // arrivato o se era arrivato ma è stato rifiutato (es. un numero fuori
  // dal limite di sanità, segno che la Scorciatoia manda un totale
  // cumulativo invece che quello di oggi). Tracciato qui e restituito
  // nella risposta, così un log della chiamata (o l'app "Scorciatoie"
  // stessa) può mostrare il perché invece di un silenzio.
  const rejected = {};
  let sonnoInfo = null;   // com'è stato fatto il conto del sonno (campioni usati e scartati), restituito nella risposta per capire eventuali differenze
  // Il sonno si può mandare GREZZO (sonnoCampioni: righe "inizio|fine|fase" o una lista): il conto lo fa il server, che unisce le
  // sovrapposizioni e toglie "a letto" e "sveglio" (Scorciatoie li sommava male). Se arriva anche sleepHours, vince quello.
  if ("sonnoCampioni" in body && !("sleepHours" in body)) {
    const grezzo = body.sonnoCampioni;
    if (grezzo !== "" && grezzo !== null && grezzo !== undefined) {   // niente sonno registrato = non tocca niente
      const s = oreDiSonno(grezzo);
      if (s.ore != null) { body.sleepHours = s.ore; sonnoInfo = { da: "campioni", minuti: s.minuti, campioni: s.campioni, scartati: s.scartati, sessioni: s.sessioni, pisolini_minuti: s.pisolini }; }
      else rejected.sonnoCampioni = { motivo: s.errore, ...(s.scartati != null && { scartati: s.scartati }) };
    }
  }
  // sleepHours può arrivare anche come ELENCO di durate (una per riga, "10:32" "1:33:24"…: la Scorciatoia manda quelle dei campioni di Salute):
  // si sommano qui. Un numero normale ("7.5") passa come sempre dal controllo numerico qui sotto.
  if (typeof body.sleepHours === "string" && /[:\n;~]/.test(body.sleepHours)) {
    const d = oreDaDurate(body.sleepHours);
    if (d.ore != null) { body.sleepHours = d.ore; sonnoInfo = { da: "durate", minuti: d.minuti, campioni: d.campioni, scartati: d.scartati }; }
    else { rejected.sleepHours = { value: body.sleepHours, motivo: d.errore }; delete body.sleepHours; }
  }
  // Dalla bilancia (RENPHO → Salute): grasso corporeo in % (Salute lo dà anche come frazione) e massa magra in kg.
  if ("bodyFat" in body && body.bodyFat !== "" && body.bodyFat != null) {
    const p = percentualeGrasso(body.bodyFat);
    if (p != null) patch.bodyFat = p; else rejected.bodyFat = { value: body.bodyFat, motivo: "non è una percentuale valida (2–80)" };
  }
  if ("leanMass" in body && body.leanMass !== "" && body.leanMass != null) {
    const m = Number(String(body.leanMass).replace(",", "."));
    if (Number.isFinite(m) && m >= 5 && m <= 300) patch.leanMass = Math.round(m * 10) / 10; else rejected.leanMass = { value: body.leanMass, motivo: "non è un peso valido (5–300 kg)" };
  }
  // Da Yazio (→ Salute): il totale del giorno, in un solo pasto "Yazio" che ogni invio sostituisce.
  let totaliCibo = null;
  if ("dietaryKcal" in body && body.dietaryKcal !== "" && body.dietaryKcal != null) {
    totaliCibo = totaliDaSalute({ kcal: body.dietaryKcal, protein: body.dietaryProtein, carbs: body.dietaryCarbs, fat: body.dietaryFat });
    if (!totaliCibo) rejected.dietaryKcal = { value: body.dietaryKcal, motivo: "calorie non valide (serve un numero tra 1 e 10000)" };
  }
  let palestra = null;
  for (const key of EDITABLE_FIELDS) {
    if (!(key in body)) continue;
    if (key === "restingHeartRate" || key === "hrv") {
      const raw = body[key];
      if (raw === "" || raw === null || raw === undefined) continue;   // un giorno senza campione non azzera niente
      const r = numeroNeiLimiti(key, raw);
      if (r.valore != null) patch[key] = r.valore;
      else rejected[key] = { value: raw, motivo: r.motivo };
      continue;
    }
    if (key === "watchWorkouts") {
      const { lista, scartati } = sanificaWatchWorkouts(body[key]);
      if (lista) patch[key] = lista;
      else rejected[key] = { value: body[key], motivo: "deve essere una lista di allenamenti" };
      if (scartati > 0) rejected.watchWorkoutsScartati = { motivo: `${scartati} allenamenti scartati (serve type e minutes; massimo 12 al giorno)` };
      continue;
    }
    if (NUMERIC_FIELDS.includes(key)) {
      const raw = body[key];
      // Un giorno senza un campione (niente pesata oggi) manda spesso una
      // stringa vuota, non manca il campo — Number("") fa 0, un numero
      // valido a tutti gli effetti, e 0 finiva scritto come se fosse il
      // peso vero di oggi invece di "nessun dato". Una stringa vuota (o
      // niente del tutto) non tocca il campo: resta quello che c'era già
      // per oggi, e chi legge risale da solo all'ultimo valore noto.
      if (raw === "" || raw === null || raw === undefined) continue;
      const value = Number(raw);
      const max = SANITY_MAX[key];
      if (Number.isFinite(value) && value >= 0 && (!max || value <= max)) {
        patch[key] = key === "weight" ? round2(value) : value;
      } else {
        rejected[key] = {
          value: raw,
          motivo: !Number.isFinite(value)
            ? "non è un numero valido"
            : value < 0
              ? "è negativo"
              : `supera il limite di sanità (${max})`,
        };
      }
    } else if (key === "workouts" && Array.isArray(body[key]) && body[key].length) {
      palestra = body[key];   // si unisce al registro del giorno, non lo sostituisce (unisciPalestra)
    }
  }

  // Chiavi giuste ma tutte vuote (tipico appena dopo mezzanotte): niente da salvare, non è un errore.
  if (Object.keys(patch).length === 0 && !totaliCibo && !palestra && soloCampiVuoti(body)) {
    return NextResponse.json({ date, messaggio: "Salute non ha ancora dati per questo giorno: niente di nuovo da salvare." });
  }

  if (Object.keys(patch).length === 0 && !totaliCibo && !palestra) {
    return NextResponse.json(
      {
        error: "nessun campo riconosciuto — usa weight, bodyFat, leanMass, steps, activeEnergy, sleepHours (o sonnoCampioni), restingHeartRate, hrv, watchWorkouts, workouts, dietaryKcal (con dietaryProtein, dietaryCarbs, dietaryFat)",
        ricevuti: Object.keys(body),
        ...(Object.keys(rejected).length > 0 && { rejected }),
      },
      { status: 400 }
    );
  }

  let prima = {};
  let updated = null;
  if (Object.keys(patch).length > 0 || palestra) {
    updated = await updateDailyLog(date, (log) => {
      prima = log.health || {};
      const voci = palestra && unisciPalestra(prima.workouts, palestra);
      return { ...log, health: { ...log.health, ...patch, ...(voci ? { workouts: voci } : {}), updatedAt: new Date().toISOString() } };
    });
  }
  let ciboInfo = null;
  if (totaliCibo) {
    let cambiato = false;
    updated = await updateDailyLog(date, (log) => {
      const r = unisciTotaleYazio(log.meals, totaliCibo, new Date().toISOString());
      cambiato = r.cambiato;
      return r.cambiato ? { ...log, meals: r.meals } : log;
    });
    ciboInfo = { calorie: totaliCibo.calories, proteine: totaliCibo.protein, carboidrati: totaliCibo.carbs, grassi: totaliCibo.fat, aggiornato: cambiato };
  }

  // Le regole "se… allora…" dell'utente (lib/automazioni.js): peso e sonno, solo se il valore è cambiato (la Scorciatoia
  // rimanda gli stessi numeri più volte al giorno: una regola non deve scattare ogni volta).
  if (patch.weight != null && patch.weight !== prima.weight) await eseguiAutomazioni({ tipo: "peso", valore: patch.weight });
  if (patch.sleepHours != null && patch.sleepHours !== prima.sleepHours) await eseguiAutomazioni({ tipo: "sonno", valore: patch.sleepHours });

  return NextResponse.json({
    date,
    health: updated.dailyLogs[date].health,
    ...(sonnoInfo && { sonno: sonnoInfo }),
    ...(ciboInfo && { cibo: ciboInfo }),
    ...(Object.keys(rejected).length > 0 && { rejected }),
  });
}

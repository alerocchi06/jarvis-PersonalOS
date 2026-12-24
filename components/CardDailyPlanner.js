"use client";

import { useEffect, useState } from "react";
import { inFila } from "@/lib/scrittureInFila";
import { useAutoRefresh, notifyCapture, notifyTasksDue } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { isHabitDone, isNumericHabit } from "@/lib/habits";
import { getTodayKey } from "@/lib/date";
import { haFunzione } from "@/lib/app";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import Ico from "./Ico";
import { useSportEvents } from "@/lib/useSportEvents";
import { proponiGiornata } from "@/lib/pianoGiornata";
import { pianoDaUniversita, fattiDopoToggle } from "@/lib/pianoStudio";
import { chiaveOrario, orarioDi, conOrario } from "@/lib/pianoStudioModifica";
import { useTrascina } from "@/lib/useTrascina";
import { suCopiaFresca } from "@/lib/universitaSalva";
import { avvisaNonSalvato } from "@/lib/avviso";
import { timeInfoFrom } from "@/lib/crmHelpers";
import { bloccaTocchi } from "@/lib/toccoFantasma";
import { useDueTocchi } from "@/lib/dueTocchi";
import { titoloBreve } from "@/lib/titoloBreve";
import { senzaCopieDiLezione } from "@/lib/calendarioUni";

// Un orario per un task (facoltativo): stessa convenzione già in uso in
// ScreenCRM.js per "dipende da" e la stima del tempo — una riga con una
// sintassi sua dentro la nota, non una colonna nuova (un campo su OGNI
// task romperebbe tutti i salvataggi finché la migrazione non è
// ovunque). "🕐 14:30" è testo libero dentro note, non un id.
const TASK_TIME_RE = /^🕐 (\d{2}:\d{2})$/m;
function taskTimeFrom(note) {
  const m = (note || "").match(TASK_TIME_RE);
  return m ? m[1] : null;
}
function noteWithTaskTime(note, value) {
  const lines = (note || "").split("\n").filter((l) => !TASK_TIME_RE.test(l));
  if (value) lines.unshift(`🕐 ${value}`);
  return lines.join("\n").replace(/^\n+/, "");
}

// Un to-do "blocco di studio" collegato a un esame (solo-Jarvis, come
// l'orario stesso) — stessa convenzione di TASK_TIME_RE: una riga nella
// nota, non una colonna nuova. Gli argomenti scelti per la sessione sono
// facoltativi (separati da "|", niente virgola perché un titolo di
// argomento potrebbe contenerne una); quando il blocco si completa,
// quegli argomenti si spuntano da soli nel piano di studio dell'esame.
const STUDY_RE = /^📚 studio esame:(\S+)(?: argomenti:(\S+))?$/m;
function studyInfoFrom(note) {
  const m = (note || "").match(STUDY_RE);
  if (!m) return null;
  return { examId: m[1], topicIds: m[2] ? m[2].split("|") : [] };
}
function noteWithStudy(note, { examId, topicIds }) {
  const lines = (note || "").split("\n").filter((l) => !STUDY_RE.test(l));
  lines.push(`📚 studio esame:${examId}${topicIds.length ? ` argomenti:${topicIds.join("|")}` : ""}`);
  return lines.join("\n");
}

// Stesso ciclo colori di ScreenUniversita.js (duplicato qui per lo stesso
// motivo di fmtMinutes sotto): una lezione mostrata qui deve avere lo
// stesso colore che ha nella griglia settimanale, altrimenti la stessa
// materia sembrerebbe due cose diverse a seconda di dove la guardi.
const UNI_SUBJECT_PALETTE = ["--purple", "--teal", "--orange", "--pink", "--green", "--red", "--accent"];
function uniSubjectColorVar(subject, subjects, subjectColors) {
  if (subjectColors?.[subject]) return subjectColors[subject];
  const idx = Math.max(0, subjects.indexOf(subject));
  return UNI_SUBJECT_PALETTE[idx % UNI_SUBJECT_PALETTE.length];
}

// Stessa resa di CardAbitudini.js per un'abitudine a minuti (es. "45m",
// "1h20") — duplicata qui invece di importata: è una funzione pura di
// tre righe, non vale un file condiviso per così poco.
function fmtMinutes(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, "0")}`;
}

// Tutte le 24 ore della giornata, come nella vista del Calendario: un'ora
// senza niente è solo una tacca compatta (un filo con l'orario), un'ora
// con qualcosa si allarga per mostrarlo — non una fila di slot scelti a
// mano, la timeline vera e propria.
const DAY_HOURS = Array.from({ length: 24 }, (_, h) => h);
// Dall'una alle sei di notte la tacca vuota non serve a nessuno — resta
// nascosta e compare solo se c'è davvero qualcosa in quell'ora.
const NIGHT_HOURS_HIDDEN_IF_EMPTY = new Set([1, 2, 3, 4, 5, 6]);

// La giornata come fila di orari, non come lista separata per tipo — gli
// appuntamenti (viola), le abitudini con un orario preferito (verde
// acqua) e i task di oggi/in ritardo (arancio/rosso) messi in fila per
// ora, come nel riferimento visivo del Daily Planner. Pura unione di dati
// già letti altrove (calendario, abitudini, task): nessuna tabella nuova.
// Il giro è ogni 5 minuti, non ogni 90 secondi come CardWelcome/ScreenCRM:
// quei due tengono i loro dati freschi a quella cadenza per un motivo
// preciso (il pallino dei task in scadenza, la spunta immediata di
// un'abitudine); questa scheda mostra solo un riepilogo della giornata,
// che non ha bisogno della stessa freschezza — un giro indipendente ogni
// 90s qui raddoppierebbe le letture su Supabase per /api/tasks,
// /api/profile e /api/habits senza un vero motivo (la cache condivisa di
// cachedFetch aiuta solo se i due giri capitano a cadere insieme).
export default function CardDailyPlanner({ active, onOpenTask }) {
  const [events, setEvents] = useState([]);
  const sportEvents = useSportEvents();
  const [tasks, setTasks] = useState([]);
  const [habitDefs, setHabitDefs] = useState([]);
  const [habitValues, setHabitValues] = useState({});
  const [university, setUniversity] = useState(null);
  const [now, setNow] = useState(null);
  const [editingTimeId, setEditingTimeId] = useState(null);
  // Gli orari dello studio di oggi (n.5): le voci del piano si TRASCINANO su un tratto libero della giornata (o si sceglie l'ora
  // toccando l'orario). Restano una bozza { chiave: "HH:MM" | null } finché non premi Salva; Annulla la butta.
  const [bozzaOrari, setBozzaOrari] = useState({});
  const [salvandoOrari, setSalvandoOrari] = useState(false);
  const [erroreOrari, setErroreOrari] = useState("");
  const trascina = useTrascina({ valuta: valutaOrario, rilascia: rilasciaOrario });
  // la bozza degli orari sopravvive a una ricarica (solo per oggi); chiudere la pagina con orari non salvati chiede conferma
  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem("jarvis:bozza-orari") || "null");
      if (b?.giorno === getTodayKey() && b.bozza && Object.keys(b.bozza).length) setBozzaOrari(b.bozza);
      else localStorage.removeItem("jarvis:bozza-orari");
    } catch {}
  }, []);
  useEffect(() => {
    const vuota = !Object.keys(bozzaOrari).length;
    try {
      if (vuota) localStorage.removeItem("jarvis:bozza-orari");
      else localStorage.setItem("jarvis:bozza-orari", JSON.stringify({ giorno: getTodayKey(), bozza: bozzaOrari }));
    } catch {}
    if (vuota) return undefined;
    const avvisa = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", avvisa);
    return () => window.removeEventListener("beforeunload", avvisa);
  }, [bozzaOrari]);
  // "Pianifica la giornata" (lib/pianoGiornata.js): una PROPOSTA di orari per i task senza ora; si conferma o si annulla.
  const [proposta, setProposta] = useState(null);
  // la modalità tunnel vale per oggi: si spegne da sola a mezzanotte (si ricorda la data in cui l'hai accesa)
  const [tunnel, setTunnel] = useState(false);
  useEffect(() => { try { setTunnel(localStorage.getItem("jarvis:tunnel") === new Date().toDateString()); } catch {} }, []);
  function cambiaTunnel() {
    setTunnel((t) => {
      try { if (t) localStorage.removeItem("jarvis:tunnel"); else localStorage.setItem("jarvis:tunnel", new Date().toDateString()); } catch {}
      return !t;
    });
  }
  // Aggiungere un evento o un to-do dalla scheda stessa, senza passare
  // dalla cattura testuale — utile quando l'ora (o la ricorrenza) è già
  // decisa e scrivere una frase sarebbe solo più lento.
  const [adding, setAdding] = useState(false);
  // Senza questo, su iPhone un dito che scorre sopra il popover fa
  // scorrere anche la pagina sotto — il popover resta fermo, sembra un
  // bug (item trovato in audit mobile).
  useBodyScrollLock(adding);
  const [addKind, setAddKind] = useState("evento"); // "evento" | "todo" | "studio"
  const [addTitle, setAddTitle] = useState("");
  const [addTime, setAddTime] = useState("");
  const [addOutdoor, setAddOutdoor] = useState(false);
  const [addRecurrence, setAddRecurrence] = useState("");
  const [addExamId, setAddExamId] = useState("");
  const [addTopicIds, setAddTopicIds] = useState([]);
  const [addSaving, setAddSaving] = useState(false);

  function loadAll() {
    setNow(new Date());
    cachedFetch("/api/calendar", { ttlMs: 4 * 60 * 1000 }).then((d) => setEvents(d.events || [])).catch(() => {});
    cachedFetch("/api/tasks", { ttlMs: 5 * 60 * 1000 }).then((list) => {
      setTasks(list);
      notifyTasksDue(list.filter((t) => !t.completedAt && (t.fascia === "in-ritardo" || t.fascia === "oggi")).length);
    }).catch(() => {});
    cachedFetch("/api/profile?light=1", { ttlMs: 5 * 60 * 1000 }).then((d) => setHabitDefs(d.profile?.habits || [])).catch(() => {});
    cachedFetch("/api/habits", { ttlMs: 5 * 60 * 1000 }).then((d) => setHabitValues(d.habits || {})).catch(() => {});
    // Profilo intero, non ?light=1: l'orario universitario non è tra le
    // colonne leggere (per non appesantire il giro ogni 90s di
    // CardWelcome/ScreenCRM — vedi PROFILE_LIGHT_COLUMNS in lib/store.js).
    // TTL lungo perché cambia raramente, e altre schede della Home
    // (CardNutrizione, CardSpese, CardSalute) chiedono già lo stesso
    // /api/profile intero: qui si aggancia alla loro cache più spesso che
    // no, invece di aprirne una sua.
    if (haFunzione("universita")) {
      cachedFetch("/api/profile", { ttlMs: 10 * 60 * 1000 }).then((d) => setUniversity(d.profile?.university || null)).catch(() => {});
    }
  }

  useAutoRefresh(loadAll, 5 * 60 * 1000, active);

  function completeTask(id) {
  // la scheda sparisce e la successiva sale sotto il dito: un secondo tocco rapido non deve spuntare anche quella
  bloccaTocchi();
    const task = tasks.find((t) => t.id === id);
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completedAt: new Date().toISOString() } : t)));
    fetch(`/api/tasks/${id}/complete`, { method: "POST" })
      .then((res) => {
        if (!res.ok) throw new Error("fallito");
        notifyCapture();
        // Un blocco di studio completato spunta da solo gli argomenti
        // scelti per quella sessione nel piano di studio dell'esame —
        // chiude il giro tra "l'ho pianificato" e "l'ho fatto" senza
        // dover riaprire Università per segnarlo a mano.
        const study = studyInfoFrom(task?.note);
        if (study && study.topicIds.length > 0) completeStudyTopics(study.examId, study.topicIds);
      })
      .catch(() => {
        // rollback: senza, un task resta segnato completato in locale
        // anche se il server non l'ha mai ricevuto, fino al prossimo
        // giro casuale (ogni 5 minuti).
        setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completedAt: null } : t)));
        avvisaNonSalvato("il task fatto");
      });
  }

  // Effetto collaterale, best-effort: se fallisce, gli argomenti restano
  // da spuntare a mano in Università — non vale bloccare il completamento
  // del task (già confermato) per questo.
  function completeStudyTopics(examId, topicIds) {
    if (!university) return;
    const exams = university.exams.map((e) =>
      e.id === examId ? { ...e, topics: (e.topics || []).map((t) => (topicIds.includes(t.id) ? { ...t, done: true } : t)) } : e
    );
    const nextUniversity = { ...university, exams };
    const previousUniversity = university;
    setUniversity(nextUniversity);
    // si scrivono solo gli esami, sopra l'Università appena riletta: la copia di questa scheda può avere minuti, e riscriverla
    // intera cancellava le spunte del piano date intanto altrove (lib/universitaSalva.js)
    // in fila con le altre scritture dello stesso campo (lib/scrittureInFila.js): rilettura e scrittura non si scontrano con
    // una spunta data in Università nello stesso momento
    inFila("profilo:university", () => fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d) => {
        const fresca = d?.profile?.university || null;
        const daScrivere = suCopiaFresca(previousUniversity, nextUniversity, fresca);
        return fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ university: daScrivere }) })
          .then((res) => { if (res.ok) { setUniversity(daScrivere); notifyCapture(); } else { setUniversity(previousUniversity); avvisaNonSalvato("gli argomenti d'esame"); } });
      }))
      .catch(() => { setUniversity(previousUniversity); avvisaNonSalvato("gli argomenti d'esame"); });
  }

  function toggleHabit(habit) {
    const current = habitValues[habit.id];
    const done = isHabitDone(habit, current);
    const nextValue = done ? 0 : (isNumericHabit(habit.type) ? habit.goal : true);
    setHabitValues((prev) => ({ ...prev, [habit.id]: nextValue }));
    fetch("/api/habits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ habitId: habit.id, value: nextValue }),
    })
      .then((res) => {
        if (!res.ok) throw new Error("fallito");
        notifyCapture();
      })
      .catch(() => {
        setHabitValues((prev) => ({ ...prev, [habit.id]: current }));
        avvisaNonSalvato("l'abitudine");
      });
  }

  // Cancellare un evento direttamente da qui — solo quelli aggiunti
  // tramite cattura/dashboard hanno un id (stesso limite di
  // CardCalendario.js: gli eventi iCal restano di sola lettura, niente
  // pulsante per loro).
  const dueTocchi = useDueTocchi();   // conferma a due tocchi (lib/dueTocchi.js), al posto di window.confirm
  async function deleteEvent(id, title) {
    if (!dueTocchi.chiedi(`ev-${id}`)) return;
    const previous = events;
    setEvents((prev) => prev.filter((e) => e.id !== id));
    try {
      const res = await fetch(`/api/appointments/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("fallito");
      notifyCapture();
      loadAll();
    } catch {
      setEvents(previous);
      avvisaNonSalvato("l'evento eliminato");
    }
  }

  // Dare un orario a un task (facoltativo): lo fa entrare nella fila con
  // tutto il resto invece di restare sempre in fondo senza ora.
  function saveTaskTime(task, value) {
    setEditingTimeId(null);
    const nextNote = noteWithTaskTime(task.note, value || null);
    if (nextNote === (task.note || "")) return;
    const previousNote = task.note;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, note: nextNote } : t)));
    fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note: nextNote }),
    }).then((res) => {
      if (!res.ok) throw new Error("fallito");
    }).catch(() => {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, note: previousNote } : t)));
      avvisaNonSalvato("l'orario del task");
    });
  }

  function startAdding(prefillTime) {
    setAdding(true);
    setAddKind("evento");
    setAddTitle("");
    setAddTime(prefillTime || "");
    setAddOutdoor(false);
    setAddRecurrence("");
    setAddExamId("");
    setAddTopicIds([]);
  }

  function toggleAddTopic(topicId) {
    setAddTopicIds((prev) => (prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId]));
  }

  // Un appuntamento o un to-do vero, scritto subito — l'ora (e la
  // ricorrenza) sono già scelte a mano, non c'è niente da far
  // interpretare al modello (stessa logica di /api/appointments, usata
  // anche per confermare la bozza da una foto di invito in
  // CardCalendario; per il to-do ricorrente si riusa il campo
  // `recurrence` già presente sui task e gestito dalla scheda CRM).
  async function saveNewEvent(e) {
    e.preventDefault();
    const title = addTitle.trim();
    if (addSaving) return;
    if (addKind === "evento" && (!title || !addTime)) return;
    if (addKind === "todo" && !title) return;
    if (addKind === "studio" && !addExamId) return;
    setAddSaving(true);
    try {
      if (addKind === "evento") {
        const [hh, mm] = addTime.split(":").map(Number);
        const start = new Date(now);
        start.setHours(hh, mm, 0, 0);
        const res = await fetch("/api/appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, start: start.toISOString(), outdoor: addOutdoor }),
        });
        if (!res.ok) throw new Error("scrittura fallita");
      } else if (addKind === "todo") {
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            note: addTime ? `🕐 ${addTime}` : null,
            recurrence: addRecurrence || null,
          }),
        });
        if (!res.ok) throw new Error("scrittura fallita");
      } else {
        // Studio: titolo facoltativo, si autogenera dalla materia
        // dell'esame se lasciato vuoto — non vale chiedere di scrivere
        // "Studio Analisi1" a mano quando l'esame è già scelto.
        const exam = (university?.exams || []).find((ex) => ex.id === addExamId);
        const studyTitle = title || `Studio ${exam?.subject || ""}`.trim();
        const noteLines = [];
        if (addTime) noteLines.push(`🕐 ${addTime}`);
        noteLines.push(`📚 studio esame:${addExamId}${addTopicIds.length ? ` argomenti:${addTopicIds.join("|")}` : ""}`);
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: studyTitle, note: noteLines.join("\n") }),
        });
        if (!res.ok) throw new Error("scrittura fallita");
      }
      setAdding(false);
      notifyCapture();
      loadAll();
    } catch {
      // il form resta aperto (si può riprovare), ma ora lo si dice
      avvisaNonSalvato("quello che stavi aggiungendo");
    } finally {
      setAddSaving(false);
    }
  }

  // Una voce del piano di studio di oggi: la spunta si scrive nel piano (Università), riletto fresco dal server per non
  // sovrascrivere altro; stessa regola del calendario in Università (lib/pianoStudio.js, fattiDopoToggle).
  async function segnaStudio(voce) {
    const piano = university?.studyPlan;
    if (!piano) return;
    const k = getTodayKey();
    const previous = university;
    setUniversity({ ...university, studyPlan: { ...piano, fatti: fattiDopoToggle(piano.fatti, k, voce) } });
    try {
      // in fila con gli altri salvataggi dell'Università: due spunte veloci non si cancellano (lib/scrittureInFila.js)
      await inFila("profilo:university", async () => {
        const latest = (await (await fetch("/api/profile", { cache: "no-store" })).json())?.profile?.university;
        if (!latest?.studyPlan) throw new Error("piano mancante");
        const res = await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ university: { ...latest, studyPlan: { ...latest.studyPlan, fatti: fattiDopoToggle(latest.studyPlan.fatti, k, voce) } } }),
        });
        if (!res.ok) throw new Error("fallito");
      });
      notifyCapture();
    } catch {
      setUniversity(previous);
      avvisaNonSalvato("la spunta dello studio");
    }
  }

  // trascinare una voce di studio: su un tratto libero le dà l'ora d'inizio di quel tratto; sulla zona "senza orario" la toglie
  function valutaOrario(dato, z) {
    if (z.tipo === "senzaora") return dato.orario ? true : "È già senza orario";
    if (z.tipo !== "gap") return "Qui no";
    if (z.toMin - z.fromMin < 30) return "Troppo poco tempo";
    return true;
  }
  function rilasciaOrario(dato, z) {
    const ora = z.tipo === "gap" ? `${String(Math.floor(z.fromMin / 60)).padStart(2, "0")}:${String(z.fromMin % 60).padStart(2, "0")}` : z.tipo === "ora" ? z.ora : null;
    // tornare a com'era salvato non è una modifica: esce dalla bozza
    setBozzaOrari((b) => { const n = { ...b }; if (ora === (dato.salvato || null)) delete n[dato.chiave]; else n[dato.chiave] = ora; return n; });
    setErroreOrari("");
  }
  // Salva: rilegge il piano dal server e ci scrive solo gli orari (stessa regola delle spunte: niente sovrascritture)
  async function salvaOrari() {
    const giorno = getTodayKey();
    setSalvandoOrari(true);
    try {
      const salvata = await inFila("profilo:university", async () => {
        const latest = (await (await fetch("/api/profile", { cache: "no-store" })).json())?.profile?.university;
        if (!latest?.studyPlan) throw new Error("piano mancante");
        const studyPlan = Object.entries(bozzaOrari).reduce((p, [k, h]) => conOrario(p, giorno, k, h), latest.studyPlan);
        const res = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ university: { ...latest, studyPlan } }) });
        if (!res.ok) throw new Error("fallito");
        return { ...latest, studyPlan };
      });
      setUniversity(salvata);
      setBozzaOrari({});
      notifyCapture();
    } catch {
      setErroreOrari("Non salvato: controlla la connessione e riprova.");
    } finally {
      setSalvandoOrari(false);
    }
  }

  if (!now) return null;

  const todayStr = now.toDateString();
  const todayEvents = [...events, ...sportEvents]
    .filter((e) => !e.allDay && new Date(e.start).toDateString() === todayStr)
    // (6 dic 2026) la chiave porta anche titolo e posizione: due impegni alla stessa ora senza id (la gara di F1 da due calendari)
    // avevano la stessa chiave, e React poteva mostrarne uno solo o confonderli
    .map((e, n) => ({
      kind: "event",
      key: `e-${e.id || `${e.start}-${e.title || ""}-${n}`}`,
      id: e.id || null,
      location: e.location || null,
      time: new Date(e.start),
      endTime: e.end ? new Date(e.end) : null,
      title: titoloBreve(e.title),   // "F1 Abu Dhabi · Practice 3" invece di "🏎FORMULA 1 ETIHAD AIRWAYS…" tagliato (come il calendario)
      colorVar: "--purple",
    }));

  const timedHabits = habitDefs
    .filter((h) => h.preferredTime)
    .map((h) => {
      const [hh, mm] = h.preferredTime.split(":").map(Number);
      const time = new Date(now);
      time.setHours(hh, mm, 0, 0);
      return { kind: "habit", key: `h-${h.id}`, time, title: h.name, colorVar: "--teal", habit: h, done: isHabitDone(h, habitValues[h.id]) };
    });

  // Le lezioni di oggi, se il giorno cade dentro l'intervallo di validità
  // dell'orario (quando è impostato) — stesso schema delle abitudini con
  // orario preferito, con l'icona e il colore per materia della griglia
  // settimanale in ScreenUniversita.js.
  // getTodayKey(), non new Date() locale: decide quali lezioni mostrare,
  // non solo visualizzazione — con un fuso del dispositivo diverso da
  // quello configurato (lib/date.js) il giorno calcolato a mano poteva
  // non coincidere con quello usato dal resto dell'app.
  const todayKeyStr = getTodayKey();
  const todayDay = (new Date(`${todayKeyStr}T00:00:00`).getDay() + 6) % 7; // JS: 0=dom..6=sab → 0=lun..6=dom
  const uniInRange = university && (!university.scheduleFrom || todayKeyStr >= university.scheduleFrom) && (!university.scheduleTo || todayKeyStr <= university.scheduleTo);
  const upcomingStudyExams = (university?.exams || []).filter((ex) => ex.date >= todayKeyStr).sort((a, b) => a.date.localeCompare(b.date));
  const selectedExam = upcomingStudyExams.find((ex) => ex.id === addExamId) || null;
  const uniSubjects = uniInRange ? [...new Set(university.schedule.map((c) => c.subject))] : [];
  const timedClasses = uniInRange
    ? university.schedule
        .filter((c) => c.day === todayDay)
        .map((c) => {
          const [hh, mm] = c.start.split(":").map(Number);
          const [eh, em] = c.end.split(":").map(Number);
          const time = new Date(now);
          time.setHours(hh, mm, 0, 0);
          const endTime = new Date(now);
          endTime.setHours(eh, em, 0, 0);
          return {
            kind: "university",
            key: `u-${c.id}`,
            time,
            endTime,
            title: c.subject,
            room: c.room || null,
            colorVar: uniSubjectColorVar(c.subject, uniSubjects, university.subjectColors),
          };
        })
    : [];

  // Le lezioni stanno anche in /api/calendar (e a volte in un calendario esterno): si tiene la riga dell'orario, con l'aula.
  const impegni = senzaCopieDiLezione(todayEvents, timedClasses.map((c) => ({ subject: c.title, start: c.time })));

  const openTasks = tasks.filter((t) => !t.completedAt && (t.fascia === "oggi" || t.fascia === "in-ritardo"));

  // I task con un orario scelto entrano nella fila come tutto il resto;
  // quelli senza restano in una sezione a parte, senza ora, alla fine.
  const timedTasks = [];
  const untimedTasks = [];
  for (const t of openTasks) {
    const hhmm = taskTimeFrom(t.note);
    // Un blocco di studio si vede subito diverso dal resto dei to-do
    // (viola, come le lezioni universitarie — mai arancio/rosso, quei due
    // colori sul resto della fila significano "in ritardo"/"scade oggi").
    const taskColor = studyInfoFrom(t.note) ? "--purple" : t.fascia === "in-ritardo" ? "--red" : "--orange";
    if (hhmm) {
      const [hh, mm] = hhmm.split(":").map(Number);
      const time = new Date(now);
      time.setHours(hh, mm, 0, 0);
      timedTasks.push({ kind: "task", key: `t-${t.id}`, time, title: t.title, colorVar: taskColor, task: t });
    } else {
      untimedTasks.push({ kind: "task", key: `t-${t.id}`, time: null, title: t.title, colorVar: taskColor, task: t });
    }
  }
  untimedTasks.sort((a, b) => (a.task.fascia === b.task.fascia ? a.task.position - b.task.position : a.task.fascia === "in-ritardo" ? -1 : 1));

  // Il piano di studio di oggi (Università → Piano di studio): tutto quello che c'è scritto per oggi compare qui, prima la
  // mattina e poi il pomeriggio (la barra del calendario), con la spunta. Niente lezioni: quelle ci sono già sopra.
  const studioOggi = (() => {
    const piano = university?.studyPlan;
    // stesso calcolo di Università e della Home: con gli esami e i giorni liberi, fino al giorno dell'esame (anche oltre `a`)
    if (!piano?.da || !piano?.a || !piano.materie?.length || todayKeyStr < piano.da) return [];
    const calcolato = pianoDaUniversita(piano, university?.exams, todayKeyStr);
    const subs = [...new Set([...uniSubjects, ...piano.materie.map((m) => m.nome)])];
    return (calcolato.giorni[todayKeyStr] || [])
      .filter((v) => v.tipo !== "lezione")
      .map((v, i) => {
        // l'orario: quello nella bozza (trascinato e non ancora salvato) vince su quello salvato
        const chiave = chiaveOrario(v, todayKeyStr);
        const salvato = orarioDi(piano, todayKeyStr, chiave);
        const orario = chiave in bozzaOrari ? bozzaOrari[chiave] : salvato;
        let time = null, endTime = null;
        if (orario) {
          const [hh, mm] = orario.split(":").map(Number);
          time = new Date(now); time.setHours(hh, mm, 0, 0);
          endTime = new Date(time.getTime() + 60 * 60000);   // un'ora di studio, per i tratti liberi intorno
        }
        return {
          kind: "piano",
          key: `p-${i}-${v.materia}-${v.testo}`,
          chiave,
          orario,
          salvato,
          time,
          endTime,
          fascia: v.fascia === "pomeriggio" ? "pomeriggio" : v.fascia === "mattina" ? "mattina" : null,
          title: `${v.materia}: ${v.testo}${v.nota ? ` · ${v.nota}` : ""}`,
          colorVar: uniSubjectColorVar(v.materia, subs, university?.subjectColors),
          voce: v,
          done: v.stato === "fatto",
        };
      })
      .sort((a, b) => (a.fascia === "pomeriggio") - (b.fascia === "pomeriggio"));
  })();
  // con un orario entrano nella fila delle ore come il resto; senza, restano in fondo (prima la mattina, poi il pomeriggio)
  const studioConOra = studioOggi.filter((r) => r.time);
  const studioSenzaOra = studioOggi.filter((r) => !r.time);
  const studioInBozza = Object.keys(bozzaOrari).length;

  const timed = [...impegni, ...timedClasses, ...timedHabits, ...timedTasks, ...studioConOra].sort((a, b) => a.time - b.time);

  // Le ore vuote non fanno una riga a testa (diventava una scaletta
  // interminabile di tacche uguali) — i tratti liberi consecutivi si
  // raggruppano in un'unica riga con l'intervallo ("07:00–13:00"),
  // tappabile per aggiungere qualcosa lì. Solo le ore con davvero
  // qualcosa dentro restano righe vere.
  const byHour = {};
  for (const row of timed) {
    const h = row.time.getHours();
    (byHour[h] = byHour[h] || []).push(row);
  }
  const nowHour = now.getHours();
  const rows = [];
  // In minuti dall'inizio della giornata. Un impegno con una fine (evento,
  // lezione) occupa tutto il suo intervallo: prima una lezione 08:30–11:30
  // lasciava comparire "09:00–11:00 libero" subito sotto, perché contavano
  // solo le ore in cui qualcosa COMINCIA. Ora un tratto libero parte dalla
  // fine vera dell'ultimo impegno (11:30, non 12:00) e le ore coperte da
  // un impegno già in corso non sono mai "libere".
  const minOf = (d) => d.getHours() * 60 + d.getMinutes();
  const endMinOf = (r) => {
    if (!r.endTime) return minOf(r.time);
    if (r.endTime.toDateString() !== r.time.toDateString()) return 24 * 60;
    return Math.max(minOf(r.endTime), minOf(r.time));
  };
  let busyUntil = 0;
  let gapStart = null;
  function flushGap(beforeMin) {
    if (gapStart === null) return;
    const from = Math.max(gapStart, busyUntil);
    // un tratto libero già passato non serve a niente: via; quello in corso
    // parte da adesso (arrotondato ai 5 minuti), non da stamattina
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (beforeMin <= nowMin) { gapStart = null; return; }
    const shownFrom = Math.max(from, nowMin - (nowMin % 5));
    if (beforeMin - shownFrom >= 15) rows.push({ kind: "gap", key: `gap-${shownFrom}`, fromMin: shownFrom, toMin: beforeMin });
    gapStart = null;
  }
  for (const hour of DAY_HOURS) {
    const hourRows = byHour[hour];
    const hasContent = Boolean(hourRows && hourRows.length);
    const coveredByEarlier = busyUntil > hour * 60;
    if (hour === nowHour) {
      flushGap(hour * 60);
      rows.push({ kind: "marker", key: "now-marker" });
    }
    if (hasContent) {
      flushGap(Math.min(...hourRows.map((r) => minOf(r.time))));
      rows.push(...hourRows);
      busyUntil = Math.max(busyUntil, ...hourRows.map(endMinOf));
    } else if (coveredByEarlier) {
      // dentro un impegno ancora in corso: niente tratto libero qui
      continue;
    } else if (NIGHT_HOURS_HIDDEN_IF_EMPTY.has(hour)) {
      // notte senza niente dentro: non apre né spezza un tratto libero,
      // semplicemente non compare — l'eventuale riga che la precede e
      // la segue si fondono in un unico intervallo.
      continue;
    } else if (gapStart === null) {
      gapStart = hour * 60;
    }
  }
  flushGap(24 * 60);
  // mentre si trascina una voce di studio che ha già un'ora, compare la zona per toglierla
  const zonaSenzaOra = trascina.trascinato?.orario ? [{ kind: "senzaora", key: "senzaora" }] : [];
  const tutteLeRighe = [...rows, ...zonaSenzaOra, ...studioSenzaOra, ...untimedTasks];
  // Modalità tunnel (5 dic 2026, brainstorming con Gemini: "nebbia di guerra"): nei giorni pieni si vedono solo le prossime 3 ore; il
  // resto si riassume in "altre N cose più tardi". Restano il segno di adesso e le cose di oggi senza orario (si possono fare ora).
  const adessoMin = minOf(now);
  const limiteTunnel = adessoMin + 180;
  const nelTunnel = (row) => {
    if (row.kind === "marker" || row.kind === "senzaora") return true;
    if (row.kind === "gap") return row.fromMin < limiteTunnel && row.toMin > adessoMin;
    if (!row.time) return true;
    const inizio = minOf(row.time);
    const fine = row.endTime ? minOf(row.endTime) : inizio;
    return inizio <= limiteTunnel && fine >= adessoMin - 30;
  };
  const allRows = tunnel ? tutteLeRighe.filter(nelTunnel) : tutteLeRighe;
  const piuTardi = tunnel ? tutteLeRighe.filter((r) => r.time && r.kind !== "gap" && minOf(r.time) > limiteTunnel).length : 0;

  function formatMin(m) {
    return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  }

  function timeLabel(row) {
    if (row.kind === "piano" && !row.time) return row.fascia || "studio";
    if (!row.time) return "—";
    const start = row.time.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
    if ((row.kind === "event" || row.kind === "university") && row.endTime) {
      const end = row.endTime.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
      if (end !== start) return `${start}–${end}`;
    }
    return start;
  }

  // Mette i task di oggi senza orario nei buchi liberi (dopo adesso, senza toccare gli impegni). Propone soltanto:
  // gli orari si scrivono quando confermi, con la stessa regola "🕐 HH:MM" di chi li imposta a mano.
  const minutiDi = (d) => d.getHours() * 60 + d.getMinutes();
  function pianifica() {
    // anche lo studio con un orario (5 dic 2026, brainstorming: Pianifica ci metteva sopra i task, mentre la giornata lo mostrava)
    const occupati = [...impegni, ...timedClasses, ...timedTasks, ...timedHabits, ...studioConOra].map((r) => ({
      daMin: minutiDi(r.time),
      aMin: r.endTime ? minutiDi(r.endTime) : minutiDi(r.time) + (r.kind === "task" ? (timeInfoFrom(r.task?.note)?.estimate || 30) : r.kind === "habit" ? 15 : 60),
    }));
    const task = untimedTasks.map((r) => ({ id: r.task.id, titolo: r.title, minuti: timeInfoFrom(r.task.note)?.estimate }));
    setProposta(proponiGiornata({ occupati, task, adessoMin: minutiDi(now) }));
  }
  function confermaProposta() {
    for (const b of proposta.blocchi) {
      const task = tasks.find((t) => t.id === b.id);
      if (task) saveTaskTime(task, b.da);
    }
    setProposta(null);
  }

  return (
    <>
    <div className="card c12" id="card-daily-planner">
      <div className="card-head daily-planner-head">
        <h3 className="card-title">La tua giornata</h3>
        <button type="button" className={`daily-planner-tunnel${tunnel ? " attivo" : ""}`} aria-pressed={tunnel} onClick={cambiaTunnel} title="Mostra solo le prossime 3 ore">Tunnel</button>
        {untimedTasks.length > 0 && !proposta && (
          <button type="button" className="daily-planner-pianifica" onClick={pianifica} title="Propone un orario per i task senza ora">Pianifica</button>
        )}
        <button
          type="button"
          className="daily-planner-add-btn"
          onClick={() => (adding ? setAdding(false) : startAdding(now.toTimeString().slice(0, 5)))}
          aria-label="Aggiungi un evento o un to-do"
          title="Aggiungi"
        >
          +
        </button>
      </div>
      {proposta && (
        <div className="daily-planner-proposta" role="region" aria-label="Proposta per la giornata">
          {proposta.blocchi.length === 0 ? (
            <p>Non c'è un buco abbastanza lungo per i task che restano.</p>
          ) : (
            <>
              <p><b>Ti propongo questo.</b> Gli orari li scrivo solo se confermi.</p>
              <ul>{proposta.blocchi.map((b) => <li key={b.id}><span>{b.da}–{b.a}</span> {b.titolo}</li>)}</ul>
            </>
          )}
          {proposta.fuori.length > 0 && <p className="dim">Non entrano oggi: {proposta.fuori.map((t) => t.titolo).join(", ")}.</p>}
          <div className="daily-planner-proposta-azioni">
            {proposta.blocchi.length > 0 && <button type="button" className="primario" onClick={confermaProposta}>Conferma</button>}
            <button type="button" onClick={() => setProposta(null)}>{proposta.blocchi.length > 0 ? "Annulla" : "Chiudi"}</button>
          </div>
        </div>
      )}
      <div className="daily-planner-list">
        {tunnel && <div className="dim daily-planner-tunnel-nota">Solo le prossime 3 ore.</div>}
        {allRows.map((row) => {
          if (row.kind === "marker") {
            return (
              <div className="daily-planner-now" key={row.key}>
                <span className="daily-planner-now-label">{now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>
                <span className="daily-planner-now-line" />
              </div>
            );
          }
          if (row.kind === "senzaora") {
            return <div key={row.key} className={`daily-planner-senzaora${trascina.classe("senzaora")}`} {...trascina.zona("senzaora", { tipo: "senzaora" })}>Lascia qui per togliere l&apos;orario</div>;
          }
          if (row.kind === "gap") {
            return (
              <button
                type="button"
                className={`daily-planner-gap${trascina.classe(row.key)}`}
                {...trascina.zona(row.key, { tipo: "gap", fromMin: row.fromMin, toMin: row.toMin })}
                key={row.key}
                onClick={() => startAdding(formatMin(row.fromMin))}
                aria-label={`Aggiungi qualcosa tra le ${formatMin(row.fromMin)} e le ${formatMin(row.toMin)}`}
              >
                <span className="daily-planner-gap-label">{row.toMin >= 24 * 60 ? `Libero da ${formatMin(row.fromMin)} a sera` : `${formatMin(row.fromMin)}–${formatMin(row.toMin)} libero`}</span>
              </button>
            );
          }
          const done = row.kind === "task" ? Boolean(row.task.completedAt) : row.kind === "habit" || row.kind === "piano" ? row.done : row.time < now;
          const habitValue = row.kind === "habit" ? habitValues[row.habit.id] || 0 : null;
          const study = row.kind === "task" ? studyInfoFrom(row.task.note) : null;
          return (
            <div className={`bar-row${done ? " done" : ""}${row.kind === "piano" && row.chiave in bozzaOrari ? " in-bozza" : ""}`} key={row.key} style={{ "--bar-color": `var(${row.colorVar})` }}
              {...(row.kind === "piano" && !done ? trascina.sorgente({ chiave: row.chiave, orario: row.orario, salvato: row.salvato, titolo: row.title }) : {})}
              title={row.kind === "piano" && !done ? "Trascinala su un tratto libero per darle un orario" : undefined}>
              {row.kind === "event" && <span className="bar-row-icon" title="Evento" aria-hidden="true"><Ico name="calendar" emoji="📅" /></span>}
              {row.kind === "university" && <span className="bar-row-icon" title="Lezione" aria-hidden="true"><Ico name="cap" emoji="🎓" /></span>}
              {row.kind === "habit" && <span className="bar-row-icon" title="Abitudine" aria-hidden="true"><Ico name="repeat" emoji="🔁" /></span>}
              {row.kind === "piano" && <span className="bar-row-icon" title="Piano di studio" aria-hidden="true"><Ico name="book" emoji="📚" /></span>}
              {study && <span className="bar-row-icon" title="Blocco di studio" aria-hidden="true"><Ico name="book" emoji="📚" /></span>}
              {row.kind === "piano" && editingTimeId === `p:${row.chiave}` ? (
                <input
                  type="time"
                  autoFocus
                  className="bar-row-time-input"
                  defaultValue={row.orario || ""}
                  onBlur={(e) => { rilasciaOrario({ chiave: row.chiave, salvato: row.salvato }, e.target.value ? { tipo: "ora", ora: e.target.value } : { tipo: "senzaora" }); setEditingTimeId(null); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
                    if (e.key === "Escape") setEditingTimeId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : row.kind === "task" && editingTimeId === row.task.id ? (
                <input
                  type="time"
                  autoFocus
                  className="bar-row-time-input"
                  defaultValue={taskTimeFrom(row.task.note) || ""}
                  onBlur={(e) => saveTaskTime(row.task, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } // il salvataggio lo fa onBlur, una volta sola
                    if (e.key === "Escape") setEditingTimeId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : (
                <span
                  className={`bar-row-time${row.kind === "task" || (row.kind === "piano" && !done) ? " editable" : ""}`}
                  onClick={row.kind === "task" ? () => setEditingTimeId(row.task.id) : row.kind === "piano" && !done ? () => setEditingTimeId(`p:${row.chiave}`) : undefined}
                  title={row.kind === "task" ? "Dai un orario a questo task" : row.kind === "piano" && !done ? "Scegli l'ora (o trascina la voce su un tratto libero)" : undefined}
                >
                  {timeLabel(row)}
                </span>
              )}
              <span
                className="bar-row-title"
                onClick={row.kind === "task" && onOpenTask ? () => onOpenTask(row.task.id) : undefined}
                style={row.kind === "task" && onOpenTask ? { cursor: "pointer" } : undefined}
              >
                {row.kind === "task" && row.task.recurrence && <span className="bar-row-recurrence" title="To-do ricorrente">↻ </span>}
                {row.title}
                {row.kind === "habit" && isNumericHabit(row.habit.type) && (
                  <span className="bar-row-habit-value">
                    {" "}{row.habit.type === "duration" ? `${fmtMinutes(habitValue)}/${fmtMinutes(row.habit.goal)}` : `${habitValue}/${row.habit.goal}`}
                  </span>
                )}
                {row.kind === "university" && row.room && <span className="bar-row-habit-value"> <Ico name="pin" emoji="📍" /> {row.room}</span>}
                {study && study.topicIds.length > 0 && <span className="bar-row-habit-value"> {study.topicIds.length} argoment{study.topicIds.length === 1 ? "o" : "i"}</span>}
              </span>
              {row.kind === "event" && row.location && (
                <a
                  className="bar-row-location"
                  href={`https://maps.apple.com/?q=${encodeURIComponent(row.location)}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Apri in mappe: ${row.location}`}
                  title={row.location}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Ico name="pin" emoji="📍" />
                </a>
              )}
              {row.kind === "task" ? (
                <button type="button" className="bar-row-check" onClick={() => completeTask(row.task.id)} aria-label={`Completa «${row.title}»`}>
                  {done ? "✓" : ""}
                </button>
              ) : row.kind === "habit" ? (
                <button type="button" className="bar-row-check" onClick={() => toggleHabit(row.habit)} aria-label={`Segna «${row.title}»`}>
                  {done ? "✓" : ""}
                </button>
              ) : row.kind === "piano" ? (
                <button type="button" className="bar-row-check" onClick={() => segnaStudio(row.voce)} aria-label={`Segna «${row.title}»`}>
                  {done ? "✓" : ""}
                </button>
              ) : (
                <span className="bar-row-check" aria-hidden="true">{done ? "✓" : ""}</span>
              )}
              {row.kind === "event" && row.id && (
                <button
                  type="button"
                  className={`bar-row-remove${dueTocchi.armato === `ev-${row.id}` ? " in-conferma" : ""}`}
                  onClick={() => deleteEvent(row.id, row.title)}
                  aria-label={dueTocchi.armato === `ev-${row.id}` ? `Tocca di nuovo per eliminare «${row.title}»` : `Elimina «${row.title}»`}
                  title="Elimina evento"
                >
                  {dueTocchi.armato === `ev-${row.id}` ? "Elimina?" : "✕"}
                </button>
              )}
            </div>
          );
        })}
        {piuTardi > 0 && <div className="dim daily-planner-tunnel-dopo">+ altre {piuTardi} {piuTardi === 1 ? "cosa" : "cose"} più tardi</div>}
      </div>
      {(studioInBozza > 0 || erroreOrari) && (
        <div className="dz-bozza" role="region" aria-label="Orari dello studio non salvati">
          {erroreOrari && <p className="dz-bozza-errore" role="alert">{erroreOrari}</p>}
          {studioInBozza > 0 && (
            <>
              <b>Orari dello studio non salvati ({studioInBozza})</b>
              <ul>{studioOggi.filter((r) => r.chiave in bozzaOrari).map((r) => <li key={r.key}>{r.title} → {bozzaOrari[r.chiave] || "senza orario"}</li>)}</ul>
            </>
          )}
          <div className="dz-bozza-azioni">
            {studioInBozza > 0 ? (
              <>
                <button type="button" onClick={() => { setBozzaOrari({}); setErroreOrari(""); }} disabled={salvandoOrari}>Annulla</button>
                <button type="button" className="primario" onClick={salvaOrari} disabled={salvandoOrari}>{salvandoOrari ? "Salvo…" : "Salva"}</button>
              </>
            ) : <button type="button" onClick={() => setErroreOrari("")}>ok</button>}
          </div>
        </div>
      )}
    </div>
    {adding && (
      <div className="daily-planner-popover-backdrop" onClick={() => setAdding(false)}>
        <form className="daily-planner-add-popover" onSubmit={saveNewEvent} onClick={(e) => e.stopPropagation()}>
          <div className="daily-planner-add-kind-row">
            <button type="button" className={addKind === "evento" ? "active" : ""} onClick={() => setAddKind("evento")}><Ico name="calendar" emoji="📅" /> Evento</button>
            <button type="button" className={addKind === "todo" ? "active" : ""} onClick={() => setAddKind("todo")}>☐ To-do</button>
            {/* Solo se c'è almeno un esame in arrivo — su Profilo2 (niente
                Università) o senza esami impostati, questo terzo tasto
                non ha senso e resta nascosto. */}
            {upcomingStudyExams.length > 0 && (
              <button type="button" className={addKind === "studio" ? "active" : ""} onClick={() => setAddKind("studio")}><Ico name="book" emoji="📚" /> Studio</button>
            )}
          </div>
          {addKind === "studio" ? (
            <>
              <select value={addExamId} onChange={(e) => { setAddExamId(e.target.value); setAddTopicIds([]); }}>
                <option value="">Per quale esame?</option>
                {upcomingStudyExams.map((ex) => (
                  <option value={ex.id} key={ex.id}>{ex.subject} — {new Date(`${ex.date}T00:00:00`).toLocaleDateString("it-IT", { day: "2-digit", month: "short" })}</option>
                ))}
              </select>
              <input
                type="text"
                value={addTitle}
                onChange={(e) => setAddTitle(e.target.value)}
                placeholder={selectedExam ? `Studio ${selectedExam.subject} (titolo facoltativo)` : "Titolo (facoltativo)"}
                onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
              />
              {selectedExam?.topics?.length > 0 && (
                <div className="daily-planner-add-topics">
                  <span className="daily-planner-add-topics-label">Argomenti di questa sessione (facoltativo)</span>
                  {selectedExam.topics.filter((t) => !t.done).map((t) => (
                    <label className="daily-planner-add-topic" key={t.id}>
                      <input type="checkbox" checked={addTopicIds.includes(t.id)} onChange={() => toggleAddTopic(t.id)} />
                      <span>{t.text}</span>
                    </label>
                  ))}
                </div>
              )}
              <div className="daily-planner-add-row2">
                <input type="time" value={addTime} onChange={(e) => setAddTime(e.target.value)} title="Orario facoltativo" />
              </div>
            </>
          ) : (
            <>
              <input
                type="text"
                autoFocus
                value={addTitle}
                onChange={(e) => setAddTitle(e.target.value)}
                placeholder={addKind === "evento" ? "Titolo dell'evento" : "Titolo del to-do"}
                onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
              />
              <div className="daily-planner-add-row2">
                <input
                  type="time"
                  value={addTime}
                  onChange={(e) => setAddTime(e.target.value)}
                  title={addKind === "todo" ? "Orario facoltativo" : undefined}
                />
                {addKind === "todo" && (
                  <select value={addRecurrence} onChange={(e) => setAddRecurrence(e.target.value)} title="Ricorrenza">
                    <option value="">una volta</option>
                    <option value="daily">ogni giorno</option>
                    <option value="weekly">ogni settimana</option>
                    <option value="monthly">ogni mese</option>
                  </select>
                )}
              </div>
              {addKind === "evento" && (
                <label className="daily-planner-add-outdoor">
                  <input type="checkbox" checked={addOutdoor} onChange={(e) => setAddOutdoor(e.target.checked)} />
                  <span><Ico name="umbrella" emoji="☂️" /> All'aperto — avvisami se piove</span>
                </label>
              )}
            </>
          )}
          <div className="daily-planner-add-actions">
            <button type="button" className="ghost" onClick={() => setAdding(false)}>Annulla</button>
            <button
              type="submit"
              disabled={
                addSaving ||
                (addKind === "evento" && (!addTitle.trim() || !addTime)) ||
                (addKind === "todo" && !addTitle.trim()) ||
                (addKind === "studio" && !addExamId)
              }
            >
              {addSaving ? "…" : "Aggiungi"}
            </button>
          </div>
        </form>
      </div>
    )}
    </>
  );
}

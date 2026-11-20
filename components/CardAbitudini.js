"use client";

import { useEffect, useRef, useState } from "react";
import { useAutoRefresh, WATER_CHANGE_EVENT, notifyCapture, notifyDayDoneChange, notifyActivity, notifyWaterChange } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey } from "@/lib/date";
import { GYM_TIME_LABELS, weekdayKeyFromDateKey } from "@/lib/dietPlan";
import { isNumericHabit, isHabitDone } from "@/lib/habits";
import { celebrate } from "@/lib/celebrate";

// "125" → "2h05" — solo minuti se sotto l'ora, altrimenti ore e minuti
// insieme (i minuti sempre a due cifre, "2h05" non "2h5").
function fmtMinutes(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, "0")}`;
}
// Il numero di bicchieri (l'obiettivo del contatore "Acqua") deve seguire
// il target della dieta caricata, non restare quello di quando l'hai
// creata — altrimenti cambi la dieta e l'abitudine mente. Prima si
// aggiornava solo ritoccando a mano la taglia della bottiglia (lo stesso
// difetto del vecchio bug della bottiglia: un valore giusto solo se lo
// tocchi tu). Qui si ricalcola da solo ad ogni giro di lettura.
function syncWaterGoal(habits, dietWaterLiters) {
  if (!dietWaterLiters) return null;
  const water = habits.find((h) => h.id === "acqua" && h.type === "counter");
  if (!water) return null;
  const bottleSize = water.bottleSizeLiters || 0.5;
  const goal = Math.max(1, Math.round(dietWaterLiters / bottleSize));
  if (goal === water.goal) return null;
  return habits.map((h) => (h.id === "acqua" ? { ...h, goal } : h));
}
import { IconRepeat, iconForHabit } from "./icons";
import Ico from "./Ico";

// Il clic spunta, incrementa, o azzera un contatore pieno (Parte 5.3). La
// vista si aggiorna subito; la scrittura passa dalla rotta API dietro.
export default function CardAbitudini({ active }) {
  const [definitions, setDefinitions] = useState([]);
  const [values, setValues] = useState({});
  const [history, setHistory] = useState({ days: [], habits: {} });
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("check");
  const [newGoal, setNewGoal] = useState("8");
  const [newPreferredTime, setNewPreferredTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [waterLiters, setWaterLiters] = useState(null);
  const [gymSchedule, setGymSchedule] = useState({});
  const [editingBottle, setEditingBottle] = useState(false);
  const [bottleValue, setBottleValue] = useState("");
  const [editingGoalId, setEditingGoalId] = useState(null);
  const [goalDraft, setGoalDraft] = useState("");
  const [incrementDraft, setIncrementDraft] = useState("");
  // Timer per le abitudini a tempo (es. Studio): Avvia/Stop, e i minuti
  // passati si sommano da soli. Vive in localStorage (chiudere l'app non lo
  // perde) e si ferma comunque a 4 ore, per un timer dimenticato acceso.
  const TIMER_KEY = "jarvis:habit-timer";
  const [timer, setTimer] = useState(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(TIMER_KEY) || "null");
      if (raw && typeof raw.habitId === "string" && Number.isFinite(raw.startedAt)) setTimer(raw);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!timer) return undefined;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [timer]);
  function startTimer(habit) {
    const next = { habitId: habit.id, startedAt: Date.now() };
    try { localStorage.setItem(TIMER_KEY, JSON.stringify(next)); } catch {}
    setTimer(next);
    notifyActivity();
  }
  function stopTimer(habit) {
    const running = timer;
    try { localStorage.removeItem(TIMER_KEY); } catch {}
    setTimer(null);
    if (!running) return;
    const minutes = Math.min(240, Math.floor((Date.now() - running.startedAt) / 60000));
    if (minutes < 1) return;
    handleClick(habit, (valuesRef.current[habit.id] || 0) + minutes);
  }
  function fmtClock(totalSeconds) {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const sec = totalSeconds % 60;
    return `${h > 0 ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(sec).padStart(2, "0")}`;
  }
  // La scrittura sul server (/api/habits) legge il giorno intero, ci
  // aggiunge un campo, riscrive tutto — non è atomica. Spuntare due
  // abitudini diverse in rapida sequenza (il modo naturale di scorrere
  // una lista di abitudini) poteva far partire due scritture quasi
  // insieme: la seconda leggeva il giorno prima che la prima avesse
  // scritto, e la sua scrittura vinceva per ultima cancellando l'effetto
  // della prima — non solo uno sfarfallio visivo, una spunta perduta sul
  // serio. In coda: ogni tocco aspetta che il precedente sia davvero
  // tornato dal server prima di partire, qualunque sia l'abitudine.
  // L'aggiornamento a schermo resta comunque istantaneo (ottimistico);
  // solo la scrittura vera si mette in fila.
  const queueRef = useRef(Promise.resolve());
  // Quante scritture sono in coda ma non ancora tornate dal server: un
  // giro del refresh periodico che arrivasse nel mezzo leggerebbe lo stato
  // di prima del tocco e cancellerebbe l'aggiornamento ottimistico
  // ancora in volo — si applica il valore letto solo a coda vuota.
  const pendingRef = useRef(0);
  // pendingRef da solo non bastava: due tocchi ravvicinati sulla stessa
  // abitudine (o su due diverse) potevano far partire un giro di load()
  // (dal notifyCapture() del primo tocco) mentre il secondo era ancora in
  // coda — quel fetch leggeva lo stato del server COM'ERA PRIMA del
  // secondo tocco, e se la sua risposta tornava solo dopo che anche il
  // secondo tocco aveva finito (pendingRef di nuovo a 0), la si applicava
  // comunque: uno stato più vecchio che sovrascriveva quello giusto,
  // visto a schermo come la spunta che va avanti e indietro da sola. Un
  // numero che cresce a ogni tocco: se è cambiato tra l'inizio e la fine
  // di un giro di load(), qualcosa di più nuovo è successo nel mezzo — si
  // scarta quella risposta, il prossimo giro (innescato dal tocco più
  // recente) la sostituirà con dati davvero aggiornati.
  const versionRef = useRef(0);
  // versionRef/pendingRef bastavano solo per il caso "un'altra scrittura è
  // partita nel frattempo" — non per questo: la lettura di conferma dopo
  // UNA scrittura sola può tornare anche lei più vecchia della scrittura
  // appena riuscita (il database non è garantito visibile all'istante
  // sulla stessa richiesta che l'ha appena scritto). Un timestamp per
  // abitudine: per qualche secondo dopo un tocco, una lettura fresca non
  // sovrascrive quel valore — si tiene quello ottimistico, che era già
  // corretto, invece di farlo tornare indietro e poi di nuovo avanti al
  // giro successivo.
  const recentWriteRef = useRef({});
  const RECENT_WRITE_GRACE_MS = 4000;
  // Specchio sincrono di "values": handleClick calcola nextValue leggendo
  // da qui, non dallo stato React — due tocchi sullo stesso contatore
  // abbastanza ravvicinati da cadere nello stesso giro (prima che React
  // rimetta a nuovo il componente) leggerebbero altrimenti lo stesso
  // valore "values[habit.id]" della chiusura, calcolerebbero lo stesso
  // nextValue, e uno dei due tocchi sparirebbe (contatore avanzato di 1
  // invece che di 2). Aggiornato subito, non in un effetto — un effetto
  // arriva comunque dopo che il giro di eventi è già finito.
  const valuesRef = useRef({});
  function applyValues(next) {
    valuesRef.current = next;
    setValues(next);
  }

  function load() {
    const startVersion = versionRef.current;
    Promise.all([
      cachedFetch("/api/profile?light=1"),
      cachedFetch("/api/habits"),
      cachedFetch("/api/habits/history", { ttlMs: 90000 }),
    ]).then(([profileData, habitsData, historyData]) => {
      const habits = profileData.profile?.habits || [];
      const dietWaterLiters = profileData.profile?.dietPlan?.target?.waterLiters || null;
      const synced = syncWaterGoal(habits, dietWaterLiters);
      setDefinitions(synced || habits);
      setWaterLiters(dietWaterLiters);
      setGymSchedule(profileData.profile?.gymSchedule || {});
      if (synced) {
        fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ habits: synced }),
        }).catch(() => {});
      }
      if (pendingRef.current === 0 && versionRef.current === startVersion) {
        const now = Date.now();
        const merged = { ...(habitsData.habits || {}) };
        for (const [id, at] of Object.entries(recentWriteRef.current)) {
          if (now - at < RECENT_WRITE_GRACE_MS && id in valuesRef.current) merged[id] = valuesRef.current[id];
        }
        applyValues(merged);
        setHistory(historyData);
      }
    })
      .catch(() => {})
      .finally(() => setLoading(false));
  }

  useAutoRefresh(load, 90000, active);

  function handleClick(habit, explicitNext) {
    versionRef.current += 1;
    recentWriteRef.current[habit.id] = Date.now();
    notifyActivity();
    let nextValue;
    if (explicitNext !== undefined) {
      nextValue = explicitNext;
    } else if (isNumericHabit(habit.type)) {
      const current = valuesRef.current[habit.id] || 0;
      const step = habit.type === "duration" ? habit.incrementMinutes || 15 : 1;
      nextValue = current >= habit.goal ? 0 : current + step;
    } else {
      nextValue = !valuesRef.current[habit.id];
    }

    // La striscia in Home segue lo stesso principio ottimistico — vedi il
    // commento su notifyDayDoneChange in lib/useAutoRefresh.js. Calcolato
    // prima di aggiornare values, così "prima" e "dopo" restano i due
    // stati veri attorno a questo tocco.
    const wasAnyDoneToday = definitions.some((h) => isHabitDone(h, valuesRef.current[h.id]));
    const isAnyDoneToday = definitions.some((h) =>
      isHabitDone(h, h.id === habit.id ? nextValue : valuesRef.current[h.id])
    );
    if (wasAnyDoneToday !== isAnyDoneToday) notifyDayDoneChange(isAnyDoneToday ? 1 : -1);
    // Tutte fatte: coriandoli (una volta, quando l'ultima si spunta).
    const allDoneNow = definitions.length > 1 && definitions.every((h) => isHabitDone(h, h.id === habit.id ? nextValue : valuesRef.current[h.id]));
    const allDoneBefore = definitions.every((h) => isHabitDone(h, valuesRef.current[h.id]));
    if (allDoneNow && !allDoneBefore) celebrate({});

    applyValues({ ...valuesRef.current, [habit.id]: nextValue });
    // Il tasto acqua di Home (CardWelcome) legge lo stesso contatore per
    // conto suo — vedi il commento su WATER_CHANGE_EVENT in
    // lib/useAutoRefresh.js.
    if (habit.id === "acqua") notifyWaterChange(nextValue);

    // Il pallino di oggi segue la spunta, non il giro dal server dopo —
    // altrimenti la spunta cambia subito ma il pallino resta indietro
    // finché la scrittura in coda non torna (visibile su una rete vera,
    // non su locale). L'ultimo giorno della striscia è sempre oggi.
    const done = isNumericHabit(habit.type) ? nextValue >= habit.goal : Boolean(nextValue);
    setHistory((prev) => {
      const current = prev.habits[habit.id];
      if (!current) return prev;
      const nextDone = [...current.done];
      nextDone[nextDone.length - 1] = done;
      const rate = Math.round((nextDone.filter(Boolean).length / nextDone.length) * 100);
      return { ...prev, habits: { ...prev.habits, [habit.id]: { done: nextDone, rate } } };
    });

    pendingRef.current += 1;
    queueRef.current = queueRef.current.then(async () => {
      try {
        const res = await fetch("/api/habits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ habitId: habit.id, value: nextValue }),
        });
        if (!res.ok) throw new Error("scrittura fallita");
        // Successo: il valore ottimistico era corretto (la scrittura è
        // in coda dietro tutte le precedenti, quindi il server lo ha
        // ricevuto nell'ordine giusto) — non serve risincronizzare da
        // quello che torna, e così non si rischia di sovrascrivere un
        // altro tocco ancora in coda con una risposta più vecchia.
        // Altre schede (Home) mostrano la striscia/i task legati alle
        // abitudini: devono saperlo subito, non al prossimo giro.
        notifyCapture();
      } catch {
        // La scrittura è fallita: rileggiamo lo stato vero invece di
        // lasciare a schermo una spunta mai salvata.
        const fresh = await fetch("/api/habits").then((r) => r.json());
        applyValues(fresh.habits || {});
        if (habit.id === "acqua") notifyWaterChange(fresh.habits?.acqua || 0);
      } finally {
        pendingRef.current -= 1;
      }
    });
  }

  // Lo stesso tocco può arrivare anche dal tasto acqua di Home
  // (CardWelcome) — vedi il commento su WATER_CHANGE_EVENT in
  // lib/useAutoRefresh.js.
  useEffect(() => {
    function onWaterChange(e) {
      const value = e.detail?.value;
      if (typeof value !== "number") return;
      recentWriteRef.current.acqua = Date.now();
      applyValues({ ...valuesRef.current, acqua: value });
      // Lo stesso aggiornamento ottimistico del pallino di oggi che fa
      // handleClick — altrimenti resta indietro finché non arriva un
      // giro di lettura vero.
      const water = definitions.find((h) => h.id === "acqua");
      if (water) {
        const done = value >= water.goal;
        setHistory((prev) => {
          const current = prev.habits.acqua;
          if (!current) return prev;
          const nextDone = [...current.done];
          nextDone[nextDone.length - 1] = done;
          const rate = Math.round((nextDone.filter(Boolean).length / nextDone.length) * 100);
          return { ...prev, habits: { ...prev.habits, acqua: { done: nextDone, rate } } };
        });
      }
    }
    window.addEventListener(WATER_CHANGE_EVENT, onWaterChange);
    return () => window.removeEventListener(WATER_CHANGE_EVENT, onWaterChange);
  }, [definitions]);

  async function handleAddHabit(e) {
    e.preventDefault();
    const name = newName.trim();
    if (!name || saving) return;

    const goal = parseInt(newGoal, 10);
    if (isNumericHabit(newType) && (!Number.isFinite(goal) || goal <= 0)) return;

    const habit = {
      id: crypto.randomUUID(),
      name,
      type: newType,
      ...(isNumericHabit(newType) ? { goal } : {}),
      ...(newType === "duration" ? { incrementMinutes: 15 } : {}),
      ...(newPreferredTime ? { preferredTime: newPreferredTime } : {}),
    };

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habits: [...definitions, habit] }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setDefinitions(data.profile?.habits || []);
      setNewName("");
      setNewType("check");
      setNewGoal("8");
      setNewPreferredTime("");
      setAdding(false);
      notifyCapture();
    } finally {
      setSaving(false);
    }
  }

  // Quanto vale un tocco sul contatore "Acqua" in litri — di solito si
  // beve dalla bottiglia, non a bicchieri, quindi l'obiettivo si esprime
  // meglio così. Cambiare la taglia ricalcola anche l'obiettivo (numero di
  // tocchi) per restare fedele al target della dieta caricata, se c'è.
  async function saveBottleSize() {
    const liters = Number(bottleValue.replace(",", "."));
    setEditingBottle(false);
    if (!Number.isFinite(liters) || liters <= 0) return;
    const next = definitions.map((h) => {
      if (h.id !== "acqua" || h.type !== "counter") return h;
      const goal = waterLiters ? Math.max(1, Math.round(waterLiters / liters)) : h.goal;
      return { ...h, bottleSizeLiters: liters, goal };
    });
    const previous = definitions;
    setDefinitions(next);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ habits: next }),
    });
    if (!res.ok) { setDefinitions(previous); return; }
    const data = await res.json();
    setDefinitions(data.profile?.habits || next);
    notifyCapture();
  }

  // Obiettivo di un contatore semplice — non serve più togliere e
  // riaggiungere l'abitudine solo per cambiare un numero (lo stesso
  // difetto del vecchio bug della bottiglia: un valore fissato all'origine
  // e mai più raggiungibile dall'interfaccia).
  async function saveGoal(habitId) {
    const goal = parseInt(goalDraft, 10);
    setEditingGoalId(null);
    if (!Number.isFinite(goal) || goal <= 0) return;
    const next = definitions.map((h) => (h.id === habitId ? { ...h, goal } : h));
    const previous = definitions;
    setDefinitions(next);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ habits: next }),
    });
    if (!res.ok) { setDefinitions(previous); return; }
    const data = await res.json();
    setDefinitions(data.profile?.habits || next);
    notifyCapture();
  }

  // Un'abitudine a tempo ha due numeri da poter cambiare insieme:
  // l'obiettivo del giorno e quanti minuti vale un tocco.
  async function saveDuration(habitId) {
    const goal = parseInt(goalDraft, 10);
    const increment = parseInt(incrementDraft, 10);
    setEditingGoalId(null);
    if (!Number.isFinite(goal) || goal <= 0) return;
    const next = definitions.map((h) =>
      h.id === habitId
        ? { ...h, goal, ...(Number.isFinite(increment) && increment > 0 ? { incrementMinutes: increment } : {}) }
        : h
    );
    const previous = definitions;
    setDefinitions(next);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ habits: next }),
    });
    if (!res.ok) { setDefinitions(previous); return; }
    const data = await res.json();
    setDefinitions(data.profile?.habits || next);
    notifyCapture();
  }

  async function handleRemoveHabit(habitId) {
    const next = definitions.filter((h) => h.id !== habitId);
    const previous = definitions;
    setDefinitions(next); // risposta subito, come il resto della scheda
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ habits: next }),
    });
    if (!res.ok) { setDefinitions(previous); return; }
    const data = await res.json();
    setDefinitions(data.profile?.habits || next);
    notifyCapture();
  }

  const todayGymSlot = gymSchedule[weekdayKeyFromDateKey(getTodayKey())];

  const total = definitions.length;
  const completion = total
    ? definitions.reduce((sum, h) => {
        if (isNumericHabit(h.type)) {
          return sum + Math.min((values[h.id] || 0) / h.goal, 1);
        }
        return sum + (values[h.id] ? 1 : 0);
      }, 0) / total
    : 0;
  const pct = Math.round(completion * 100);
  const doneCount = definitions.filter((h) =>
    h.type === "check" ? Boolean(values[h.id]) : (values[h.id] || 0) >= h.goal
  ).length;

  return (
    <div className="card c4" id="card-abitudini">
      <div className="card-head">
        <h3 className="card-title"><IconRepeat />Abitudini</h3>
        <button className="refresh-btn" onClick={() => setAdding((a) => !a)} type="button">
          {adding ? "annulla" : "+ nuova"}
        </button>
      </div>
      {adding && (
        <form className="habit-add-form" onSubmit={handleAddHabit}>
          <input
            type="text"
            placeholder="Nome (es. Meditazione)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
          />
          <select value={newType} onChange={(e) => setNewType(e.target.value)}>
            <option value="check">Spunta</option>
            <option value="counter">Contatore</option>
            <option value="duration">Tempo</option>
          </select>
          {newType === "counter" && (
            <input
              type="number"
              min="1"
              placeholder="obiettivo"
              value={newGoal}
              onChange={(e) => setNewGoal(e.target.value)}
              className="habit-add-goal"
            />
          )}
          {newType === "duration" && (
            <input
              type="number"
              min="1"
              placeholder="minuti"
              title="Obiettivo in minuti al giorno — es. 60 per un'ora"
              value={newGoal}
              onChange={(e) => setNewGoal(e.target.value)}
              className="habit-add-goal"
            />
          )}
          <input
            type="time"
            value={newPreferredTime}
            onChange={(e) => setNewPreferredTime(e.target.value)}
            title="Orario preferito (opzionale) — comparirà nel Calendario"
            className="habit-add-time"
          />
          <button type="submit" disabled={saving || !newName.trim()}>{saving ? "…" : "Aggiungi"}</button>
        </form>
      )}
      <div className="ring-row">
        <div
          className="ring"
          style={{ background: `conic-gradient(var(--green) 0% ${pct}%, var(--border) ${pct}% 100%)` }}
        >
          <span>{loading ? "…" : `${pct}%`}</span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {!loading && definitions.length > 0 && (
            <div className="habit-count-summary">
              {doneCount}<small>/ {definitions.length} oggi</small>
            </div>
          )}
          <div className="habit-list">
          {!loading && definitions.length === 0 && (
            <span className="dim" style={{ fontSize: "12px" }}>Nessuna abitudine configurata nel profilo</span>
          )}
          {definitions.map((h) => {
            const value = values[h.id];
            const done = h.type === "check" ? Boolean(value) : (value || 0) >= h.goal;
            const started = isNumericHabit(h.type) && (value || 0) > 0 && !done;
            const rowClass = `habit-row${done ? " done" : ""}${started ? " started" : ""}`;
            const HabitIcon = iconForHabit(h.name);
            const habitHistory = history.habits[h.id];
            return (
              // È un interruttore a tutti gli effetti: si raggiunge con Tab,
              // si spunta con Invio o barra spaziatrice, e chi usa un lettore
              // di schermo sente nome e stato invece di un contenitore muto.
              <div
                className={rowClass}
                key={h.id}
                role="switch"
                tabIndex={0}
                aria-checked={done}
                aria-label={h.name}
                onClick={() => handleClick(h)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleClick(h);
                  }
                }}
                style={{ cursor: "pointer" }}
              >
                <span className="habit-marker"><HabitIcon /></span>
                <span className="habit-text">{h.name}</span>
                {h.id === "allenamento" && todayGymSlot && todayGymSlot !== "riposo" && (
                  <span className="habit-gym-hint" title="Dalla palestra della settimana, in Salute">
                    {GYM_TIME_LABELS[todayGymSlot]}
                  </span>
                )}
                {h.type === "counter" && h.id === "acqua" ? (
                  editingBottle ? (
                    <input
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      className="habit-bottle-input"
                      defaultValue={String(h.bottleSizeLiters || 0.5).replace(".", ",")}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setBottleValue(e.target.value)}
                      onBlur={saveBottleSize}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                  ) : (
                    <span
                      className="counter"
                      title="Tocca per impostare la taglia della bottiglia"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBottleValue(String(h.bottleSizeLiters || 0.5).replace(".", ","));
                        setEditingBottle(true);
                      }}
                    >
                      {h.bottleSizeLiters
                        ? `${value || 0}/${h.goal} · ${((value || 0) * h.bottleSizeLiters).toFixed(1)}L/${(h.goal * h.bottleSizeLiters).toFixed(1)}L`
                        : `${value || 0}/${h.goal}`}
                    </span>
                  )
                ) : h.type === "duration" ? (
                  <>
                  <button
                    type="button"
                    className={`habit-timer-btn${timer?.habitId === h.id ? " running" : ""}`}
                    title={timer?.habitId === h.id ? "Ferma il timer e aggiungi i minuti" : "Avvia un timer: i minuti si sommano da soli"}
                    aria-label={timer?.habitId === h.id ? "Ferma il timer" : "Avvia il timer"}
                    onClick={(e) => { e.stopPropagation(); if (timer?.habitId === h.id) stopTimer(h); else startTimer(h); }}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    {timer?.habitId === h.id ? `■ ${fmtClock(Math.max(0, Math.floor((Date.now() - timer.startedAt) / 1000)))}` : "▶"}
                  </button>
                  {editingGoalId === h.id ? (
                    <span className="habit-duration-edit" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="number"
                        min="1"
                        autoFocus
                        className="habit-bottle-input"
                        title="Obiettivo (minuti al giorno)"
                        defaultValue={h.goal}
                        onChange={(e) => setGoalDraft(e.target.value)}
                        onBlur={() => saveDuration(h.id)}
                        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                      />
                      <span className="dim">/tocco</span>
                      <input
                        type="number"
                        min="1"
                        className="habit-bottle-input"
                        title="Minuti aggiunti ad ogni tocco"
                        defaultValue={h.incrementMinutes || 15}
                        onChange={(e) => setIncrementDraft(e.target.value)}
                        onBlur={() => saveDuration(h.id)}
                        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                      />
                    </span>
                  ) : (
                    <span
                      className="counter"
                      title={`Tocca per cambiare l'obiettivo (ora +${h.incrementMinutes || 15} min a tocco)`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setGoalDraft(String(h.goal));
                        setIncrementDraft(String(h.incrementMinutes || 15));
                        setEditingGoalId(h.id);
                      }}
                    >
                      {fmtMinutes(value || 0)}/{fmtMinutes(h.goal)}
                    </span>
                  )}
                  </>
                ) : h.type === "counter" ? (
                  editingGoalId === h.id ? (
                    <input
                      type="number"
                      min="1"
                      autoFocus
                      className="habit-bottle-input"
                      defaultValue={h.goal}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setGoalDraft(e.target.value)}
                      onBlur={() => saveGoal(h.id)}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                  ) : (
                    <span
                      className="counter"
                      title="Tocca per cambiare l'obiettivo"
                      onClick={(e) => {
                        e.stopPropagation();
                        setGoalDraft(String(h.goal));
                        setEditingGoalId(h.id);
                      }}
                    >
                      {value || 0}/{h.goal}
                    </span>
                  )
                ) : null}
                {habitHistory && (
                  <span className="habit-history" title={`${habitHistory.rate}% negli ultimi 14 giorni`}>
                    {habitHistory.done.map((d, i) => (
                      <span key={i} className={`hdot${d ? " on" : ""}`} />
                    ))}
                    {/* Giorni di fila (oggi compreso, o da ieri se oggi non
                        ancora fatto) su questa abitudine: da 3 in su. */}
                    {(() => {
                      const arr = habitHistory.done;
                      let i = arr.length - 1;
                      if (!arr[i]) i -= 1;
                      let run = 0;
                      while (i >= 0 && arr[i]) { run += 1; i -= 1; }
                      return run >= 3 ? <span className="hstreak"><Ico name="flame" emoji="🔥" />{run}{run === arr.length ? "+" : ""}</span> : null;
                    })()}
                  </span>
                )}
                <button
                  type="button"
                  className="habit-remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveHabit(h.id);
                  }}
                  title="Rimuovi abitudine"
                >
                  ✕
                </button>
              </div>
            );
          })}
          </div>
        </div>
      </div>
    </div>
  );
}

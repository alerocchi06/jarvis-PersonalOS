"use client";

import { useEffect, useRef, useState } from "react";
import { useAutoRefresh, DAY_DONE_EVENT, WATER_CHANGE_EVENT, notifyAppReady, notifyTasksDue, notifyCapture, notifyWaterChange } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { useCountUp } from "@/lib/useCountUp";
import { useWeather } from "@/lib/useWeather";
import { celebrate } from "@/lib/celebrate";
import { isHabitDone } from "@/lib/habits";
import { getTodayKey } from "@/lib/date";
import { speak, stopSpeaking, isSpeechSupported } from "@/lib/speech";
import Ico from "@/components/Ico";
import { IconVolume, IconVolumeOff } from "@/components/icons";
import { bloccaTocchi } from "@/lib/toccoFantasma";

const FASCIA_ORDER = { "in-ritardo": 0, oggi: 1 };
const TEMP_ORDER = { caldo: 0, tiepido: 1, freddo: 2 };

// Il riepilogo parlato: le stesse informazioni già in vista qui sopra
// (saluto, meteo, task di oggi, resoconto), messe in fila come frasi da
// leggere invece che da guardare — non un secondo testo da tenere
// allineato a mano, solo un'altra forma degli stessi dati.
function buildVoiceSummary({ greeting, weather, topTasks, todaySummary }) {
  const parts = [];
  if (greeting && greeting !== "…") parts.push(`${greeting}.`);
  if (weather) {
    parts.push(`Il tempo: ${weather.label}, ${weather.temp} gradi.`);
    if (weather.rain >= 50) {
      parts.push(
        weather.rainHour ? `Pioggia prevista verso le ${weather.rainHour}.` : `${weather.rain}% di probabilità di pioggia.`
      );
    }
  }
  const overdue = topTasks.filter((t) => t.fascia === "in-ritardo");
  if (overdue.length > 0) {
    // Il ritardo si dice per primo e da solo — è l'unica cosa qui che
    // merita di suonare come un avviso, non un elenco messo alla pari
    // con "cosa c'è da fare oggi" (vedi la preferenza dell'utente per
    // niente promemoria proattivi: questo si sente solo quando è lui a
    // toccare l'altoparlante, mai da solo).
    parts.push(
      overdue.length === 1 ? `Attenzione: un task in ritardo, ${overdue[0].title}.` : `Attenzione: ${overdue.length} task in ritardo.`
    );
  }
  if (topTasks.length > 0) {
    parts.push(
      topTasks.length === 1
        ? `Un task per oggi: ${topTasks[0].title}.`
        : `${topTasks.length} task per oggi, a partire da: ${topTasks[0].title}.`
    );
  } else {
    parts.push("Niente in scadenza oggi.");
  }
  // Con la modalità occhio accesa la voce non legge calorie e spese ad alta voce.
  const privacyOn = typeof document !== "undefined" && document.body.classList.contains("privacy-mode");
  if (todaySummary && !privacyOn) {
    const bits = [];
    if (todaySummary.mealsCount > 0) bits.push(`${todaySummary.kcal} calorie registrate`);
    if (todaySummary.spent > 0) bits.push(`${todaySummary.spent.toLocaleString("it-IT")} euro spesi`);
    if (bits.length > 0) parts.push(`Finora oggi: ${bits.join(", ")}.`);
  }
  return parts.join(" ");
}

// "oggi", "domani", "tra N giorni" per il prossimo esame — stessa idea
// di relativeDay in CardSport.js, ma su getTodayKey() invece di
// new Date() diretto (stessa regola di tutto il resto dell'app). Qui
// resta inerte: l'orario universitario è solo-Jarvis (vedi
// ScreenUniversita.js, non esiste in Profilo2), profile.university non
// arriva mai valorizzato e nextExam resta sempre null.
function examCountdownLabel(dateStr) {
  const [ty, tm, td] = getTodayKey().split("-").map(Number);
  const today = new Date(ty, tm - 1, td);
  const [ey, em, ed] = dateStr.split("-").map(Number);
  const target = new Date(ey, em - 1, ed);
  const days = Math.round((target - today) / 86400000);
  if (days === 0) return "oggi";
  if (days === 1) return "domani";
  return `tra ${days} giorni`;
}

// Saluto diverso nel tempo (item 77): non sempre la stessa parola per
// la stessa fascia oraria — un paio di varianti per fascia, scelte dal
// giorno dell'anno (stesso trucco già usato per la frase di chiusura in
// CardChiudiGiornata.js), così cambia da un giorno all'altro ma resta
// la stessa per tutto il giorno, non a ogni apertura.
const GREETING_VARIANTS = {
  notte: ["Buonanotte", "Ancora sveglio"],
  mattina: ["Buongiorno", "Buona giornata"],
  pomeriggio: ["Buon pomeriggio", "Buon proseguimento"],
  sera: ["Buonasera", "Buona serata"],
};
function greetingFor(hour, date) {
  const bucket = hour < 6 ? "notte" : hour < 12 ? "mattina" : hour < 18 ? "pomeriggio" : "sera";
  const variants = GREETING_VARIANTS[bucket];
  const start = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date - start) / 86400000);
  return variants[dayOfYear % variants.length];
}

// Operatore e Sessione unite in una scheda sola — prima erano due caselle
// a fianco ("Mario" con l'avatar, poi "Buonanotte, Mario" con
// data e impegni), che ripetevano lo stesso nome due volte e tenevano
// Profilo2 più in basso del necessario. Un solo saluto, un solo posto dove
// guardare per sapere chi sei e cosa ti aspetta oggi.
export default function CardWelcome({ onOpenTask, active }) {
  const [profile, setProfile] = useState(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  // Abitudini di oggi (fatte/totali) accanto alla striscia: /api/habits è
  // 30 byte e la scheda Abitudini lo legge già — chiamata condivisa
  // quando coincide, altrimenti un niente.
  const [habitValues, setHabitValues] = useState(null);
  // Specchio sincrono dello stato sopra, stesso principio di
  // CardAbitudini.js (valuesRef/applyValues): due tocchi ravvicinati sul
  // tasto acqua, abbastanza vicini da cadere prima che React rimetta a
  // nuovo il componente, leggerebbero altrimenti lo stesso "habitValues"
  // della chiusura e uno dei due sparirebbe (contatore avanzato di 1
  // invece che di 2, o di 3 invece che di 3+2 sui tocchi ancora più
  // rapidi). Aggiornato subito, non in un effetto — un effetto arriva
  // comunque dopo che il giro di eventi è già finito.
  const habitValuesRef = useRef(null);
  function applyHabitValues(next) {
    habitValuesRef.current = next;
    setHabitValues(next);
  }
  // "Focus di oggi" si scrive anche da qui, non solo da Impostazioni: un
  // tocco sulla riga, si scrive, Invio. Salvato con lo stesso PATCH del
  // profilo; vuoto = tolto.
  const [editingFocus, setEditingFocus] = useState(false);
  const [focusDraft, setFocusDraft] = useState("");
  async function saveFocus() {
    const focus = focusDraft.trim();
    setEditingFocus(false);
    if (focus === (profile?.focus || "")) return;
    const previous = profile?.focus || "";
    setProfile((p) => (p ? { ...p, focus } : p));
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ focus }),
    }).catch(() => null);
    if (!res || !res.ok) setProfile((p) => (p ? { ...p, focus: previous } : p));
  }
  function startFocusEdit() {
    setFocusDraft(profile?.focus || "");
    setEditingFocus(true);
  }
  const [tasks, setTasks] = useState([]);
  const [now, setNow] = useState(null);
  // Come in CardAbitudini: dopo uno spostamento ottimistico della striscia
  // (onDayDoneChange, sotto), una lettura fresca innescata dalla stessa
  // scrittura può tornare ancora vecchia — il database non è garantito
  // visibile all'istante sulla richiesta che lo ha appena scritto. Per
  // qualche secondo dopo uno spostamento locale, si ignora lo streak
  // letto dal server e si tiene quello ottimistico, altrimenti la
  // striscia va indietro e poi di nuovo avanti al giro successivo.
  const streakPinnedUntilRef = useRef(0);
  const readyNotifiedRef = useRef(false);
  const streakRef = useRef(null);

  // L'orologio parte solo lato client (Parte 5.1): se lo si disegna anche
  // sul server, l'ora del server e quella del browser non coincidono mai e
  // React protesta con un errore di hydration.
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  // Rituale alla prima apertura del giorno (item 103): un ingresso un
  // po' diverso solo la prima volta che si apre l'app in una giornata —
  // le riaperture dopo non lo rifanno. Solo locale (localStorage), non
  // un dato del profilo: è un dettaglio del dispositivo, non serve
  // sincronizzarlo.
  const [firstOpenToday, setFirstOpenToday] = useState(false);
  useEffect(() => {
    try {
      const key = "jarvis:last-ritual-date";
      // getTodayKey(), non new Date().toISOString(): quest'ultima dà la
      // data UTC, non quella locale — vicino a mezzanotte il rituale
      // sarebbe scattato (o saltato) alcune ore prima/dopo il vero
      // cambio di giornata dell'utente.
      const today = getTodayKey();
      if (localStorage.getItem(key) !== today) {
        localStorage.setItem(key, today);
        setFirstOpenToday(true);
      }
    } catch {}
  }, []);

  useAutoRefresh(() => {
    // Un giro fallito (es. un intoppo transitorio del database) non deve
    // cancellare quello che si vedeva prima — si tiene l'ultimo valore
    // buono e si riprova al giro successivo, invece di un errore non
    // gestito che lascia la Promise a metà.
    cachedFetch("/api/profile?light=1").then((d) => {
      setProfile(d.profile);
      if (!readyNotifiedRef.current) {
        readyNotifiedRef.current = true;
        notifyAppReady();
      }
    }).catch(() => {});
    cachedFetch("/api/habits").then((d) => {
      const fresh = d.habits || {};
      // Entro la grazia dall'ultimo tocco sull'acqua, questa lettura può
      // essere partita prima che quel tocco arrivasse al server — si
      // tiene il valore ottimistico locale invece di farlo tornare
      // indietro per un attimo.
      if (Date.now() - recentWaterWriteAtRef.current < RECENT_WATER_GRACE_MS) {
        applyHabitValues({ ...fresh, acqua: habitValuesRef.current?.acqua ?? fresh.acqua });
      } else {
        applyHabitValues(fresh);
      }
    }).catch(() => {});
    cachedFetch("/api/tasks")
      .then((list) => {
        setTasks(list);
        notifyTasksDue(list.filter((t) => !t.completedAt && (t.fascia === "in-ritardo" || t.fascia === "oggi")).length);
      })
      .catch(() => {});
  }, 90000, active);

  // Il prossimo impegno di oggi, dalla stessa risposta del calendario
  // (cache condivisa di 4 minuti con CardCalendario: nessuna chiamata in
  // più quando sono entrambe montate). Aggiornato ogni minuto dall'orologio.
  const [calendarEvents, setCalendarEvents] = useState([]);
  useAutoRefresh(() => {
    cachedFetch("/api/calendar", { ttlMs: 4 * 60 * 1000 })
      .then((d) => setCalendarEvents(d.events || []))
      .catch(() => {});
  }, 5 * 60 * 1000, active);
  const nextEvent = now
    ? calendarEvents
        .filter((e) => !e.allDay && new Date(e.start) > now && new Date(e.start).toDateString() === now.toDateString())
        .sort((a, b) => a.start.localeCompare(b.start))[0]
    : null;
  const nextIn = nextEvent ? Math.max(0, Math.round((new Date(nextEvent.start) - now) / 60000)) : null;
  const nextLabel =
    nextIn == null ? "" : nextIn < 1 ? "adesso" : nextIn < 60 ? `tra ${nextIn} min` : `tra ${Math.floor(nextIn / 60)}h${nextIn % 60 ? ` ${String(nextIn % 60).padStart(2, "0")}` : ""}`;

  // La striscia a parte, ogni dieci minuti (vedi /api/streak): tra un
  // giro e l'altro la muove DAY_DONE_EVENT, e ogni cattura (spunta
  // compresa) fa ripartire anche questa lettura.
  useAutoRefresh(() => {
    cachedFetch("/api/streak")
      .then((d) => {
        if (Date.now() >= streakPinnedUntilRef.current) setStreak(d.streak ?? 0);
        setBestStreak(d.bestStreak ?? 0);
      })
      .catch(() => {});
  }, 10 * 60 * 1000, active);

  // Spuntare un'abitudine deve muovere la striscia subito, non dopo che
  // la scrittura e un giro di fetch separato sono tornati dal server —
  // vedi il commento su notifyDayDoneChange in lib/useAutoRefresh.js.
  useEffect(() => {
    function onDayDoneChange(e) {
      streakPinnedUntilRef.current = Date.now() + 4000;
      const delta = e.detail?.delta || 0;
      setStreak((s) => Math.max(0, s + delta));
      // Un giorno in più sulla striscia è il momento giusto per una
      // festa piccola: coriandoli che partono dalla riga della striscia.
      if (delta > 0) {
        const rect = streakRef.current?.getBoundingClientRect();
        const visible = rect && rect.top > 0 && rect.bottom < window.innerHeight;
        celebrate(visible ? { origin: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } } : {});
      }
    }
    window.addEventListener(DAY_DONE_EVENT, onDayDoneChange);
    return () => window.removeEventListener(DAY_DONE_EVENT, onDayDoneChange);
  }, []);

  const displayStreak = Math.round(useCountUp(streak, { duration: 500, animateKey: "streak" }));
  const habitDefs = profile?.habits || [];
  // 💧 dalla Home: un tocco = un bicchiere in più sull'abitudine "acqua"
  // (contatore), senza andare in Salute. Ottimistico, in coda come nella
  // scheda Abitudini.
  const waterHabit = habitDefs.find((h) => h.id === "acqua" && h.type === "counter");
  const waterValue = habitValues?.acqua || 0;
  const waterQueueRef = useRef(Promise.resolve());
  // Stesso difetto del vecchio bug della bottiglia dell'acqua (scheda
  // Abitudini, vedi lì il commento di dettaglio): il giro di lettura
  // ogni 90s (o su notifyCapture, che addWater stesso lancia) può
  // rispondere con un numero già superato da un tocco più recente — il
  // valore si vede tornare indietro per un attimo e poi scattare
  // avanti di nuovo quando la lettura giusta arriva. Qui basta un solo
  // contatore, non serve la mappa per abitudine di CardAbitudini.
  const recentWaterWriteAtRef = useRef(0);
  const RECENT_WATER_GRACE_MS = 4000;
  function addWater() {
    if (!waterHabit) return;
    const current = habitValuesRef.current?.acqua || 0;
    // Al traguardo il tocco non fa niente (la scheda Abitudini invece
    // riparte da zero: qui un tocco di troppo non deve azzerare la giornata).
    if (current >= waterHabit.goal) return;
    const nextValue = current + 1;
    recentWaterWriteAtRef.current = Date.now();
    applyHabitValues({ ...(habitValuesRef.current || {}), acqua: nextValue });
    notifyWaterChange(nextValue);
    if (nextValue === waterHabit.goal) celebrate({});
    waterQueueRef.current = waterQueueRef.current.then(() =>
      fetch("/api/habits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ habitId: "acqua", value: nextValue }),
      })
        .then((res) => {
          if (!res.ok) throw new Error("fallito");
          notifyCapture();
        })
        .catch(() => {
          // rollback: senza, un tocco fallito resta comunque "contato"
          // in locale finché non arriva la lettura successiva.
          applyHabitValues({ ...(habitValuesRef.current || {}), acqua: current });
          notifyWaterChange(current);
        })
    );
  }

  // Lo stesso tocco può arrivare anche dal contatore in CardAbitudini —
  // senza questo, il tasto qui restava indietro finché non tornava un
  // giro di lettura intero (vedi il commento su WATER_CHANGE_EVENT).
  useEffect(() => {
    function onWaterChange(e) {
      const value = e.detail?.value;
      if (typeof value !== "number") return;
      recentWaterWriteAtRef.current = Date.now();
      applyHabitValues({ ...(habitValuesRef.current || {}), acqua: value });
    }
    window.addEventListener(WATER_CHANGE_EVENT, onWaterChange);
    return () => window.removeEventListener(WATER_CHANGE_EVENT, onWaterChange);
  }, []);

  const habitsDone = habitValues ? habitDefs.filter((h) => isHabitDone(h, habitValues[h.id])).length : null;
  const habitsPct = habitDefs.length && habitsDone != null ? Math.round((habitsDone / habitDefs.length) * 100) : 0;
  const weather = useWeather(profile?.city);

  // "Cosa ho fatto oggi" (item 57): una riga sola, letta piano (10 min,
  // dati che cambiano lentamente durante la giornata).
  const [todaySummary, setTodaySummary] = useState(null);
  useAutoRefresh(() => {
    cachedFetch("/api/today-summary", { ttlMs: 10 * 60 * 1000 }).then(setTodaySummary).catch(() => {});
  }, 10 * 60 * 1000, active);

  // "Da quanto usi Profilo2" e traguardi silenziosi (item 60, 61): ancora
  // più piano (un'ora), non cambia mai da un giro all'altro.
  const [usageStats, setUsageStats] = useState(null);
  useAutoRefresh(() => {
    cachedFetch("/api/usage-stats", { ttlMs: 60 * 60 * 1000 }).then(setUsageStats).catch(() => {});
  }, 60 * 60 * 1000, active);

  // Un modo di dire tuo (item 79) — non è nelle colonne leggere del
  // profilo (catchphrase è testo libero, aggiunto di recente: tenerlo
  // fuori da PROFILE_LIGHT_COLUMNS evita di rompere quella lettura finché
  // la migrazione non è ovunque, vedi lib/store.js). Un giro lento, la
  // stessa cadenza di TopBar per il nome.
  const [catchphrase, setCatchphrase] = useState("");
  // Il prossimo esame (solo-Jarvis, come l'orario stesso — vedi
  // ScreenUniversita.js) sulla stessa chiamata di sopra, nessuna lettura
  // in più: era visibile solo aprendo la scheda Università, un esame
  // vicino merita di vedersi anche qui.
  const [nextExam, setNextExam] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  // Se la scheda si nasconde (si cambia schermata) mentre Profilo2 sta
  // ancora leggendo, la voce continuerebbe da sola fuori contesto —
  // meglio interromperla, come già fa CaptureBar per il microfono.
  useEffect(() => {
    if (!active && speaking) {
      stopSpeaking();
      setSpeaking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  useAutoRefresh(() => {
    cachedFetch("/api/profile", { ttlMs: 30 * 60 * 1000 }).then((d) => {
      setCatchphrase(d.profile?.catchphrase || "");
      const exams = d.profile?.university?.exams || [];
      const todayKey = getTodayKey();
      const upcoming = exams.filter((e) => e.date >= todayKey).sort((a, b) => a.date.localeCompare(b.date));
      setNextExam(upcoming[0] || null);
    }).catch(() => {});
  }, 30 * 60 * 1000, active);

  function completeFromHome(id) {
  // la scheda sparisce e la successiva sale sotto il dito: un secondo tocco rapido non deve spuntare anche quella
  bloccaTocchi();
    const now = new Date().toISOString();
    setTasks((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, completedAt: now } : t));
      notifyTasksDue(next.filter((t) => !t.completedAt && (t.fascia === "in-ritardo" || t.fascia === "oggi")).length);
      return next;
    });
    fetch(`/api/tasks/${id}/complete`, { method: "POST" })
      .then((res) => {
        if (!res.ok) throw new Error("fallito");
        notifyCapture();
      })
      .catch(() => {
        // rollback: senza, il task resta "completato" in locale anche se
        // il server non l'ha mai ricevuto, finché non arriva il prossimo
        // giro periodico.
        setTasks((prev) => {
          const next = prev.map((t) => (t.id === id ? { ...t, completedAt: null } : t));
          notifyTasksDue(next.filter((t) => !t.completedAt && (t.fascia === "in-ritardo" || t.fascia === "oggi")).length);
          return next;
        });
      });
  }

  const topTasks = tasks
    .filter((t) => !t.completedAt && (t.fascia === "in-ritardo" || t.fascia === "oggi"))
    .sort((a, b) => {
      const fa = FASCIA_ORDER[a.fascia] ?? 9;
      const fb = FASCIA_ORDER[b.fascia] ?? 9;
      if (fa !== fb) return fa - fb;
      const ta = TEMP_ORDER[a.temperatura] ?? 9;
      const tb = TEMP_ORDER[b.temperatura] ?? 9;
      if (ta !== tb) return ta - tb;
      return a.position - b.position;
    })
    .slice(0, 3);

  const hour = now ? now.getHours() : 12;
  const avatarStyle =
    hour < 6 ? { background: "linear-gradient(135deg, #4b5bd6, #2a2f6b)" }
    : hour < 11 ? { background: "linear-gradient(135deg, #f2b431, #f2685e)" }
    : hour < 18 ? undefined
    : { background: "linear-gradient(135deg, #b47ef5, #5b8fff)" };

  const initials = profile?.name
    ? profile.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()
    : "…";
  const greeting = now && profile ? `${greetingFor(now.getHours(), now)}, ${profile.name}` : "…";
  const dateStr = now
    ? new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long" }).format(now)
    : "";
  const clockStr = now
    ? new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" }).format(now)
    : "--:--";
  const subtitle = profile ? [profile.role, profile.city].filter(Boolean).join(" · ") : "";
  // Il modo di dire non compare ogni giorno, altrimenti diventa rumore
  // invece che un tocco riconoscibile — un giorno sì e due no, scelto
  // dal giorno dell'anno come il resto delle variazioni qui sopra.
  const showCatchphrase = Boolean(catchphrase) && now && Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000) % 3 === 0;

  function handleSpeakSummary() {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const text = buildVoiceSummary({ greeting, weather, topTasks, todaySummary });
    setSpeaking(true);
    speak(text, { onEnd: () => setSpeaking(false) });
  }

  return (
    <div className="card c12" id="card-welcome">
      <div className={`op-row${firstOpenToday ? " op-first-open" : ""}`}>
        {/* Il colore dell'avatar segue l'ora: alba dorata la mattina,
            blu pieno di giorno, viola la sera, indaco di notte — un
            dettaglio che cambia da solo e fa sembrare viva la scheda. */}
        <div className="op-avatar" style={avatarStyle}>{initials}</div>
        <div>
          <div className="op-name">
            {greeting}
            {/* Solo su richiesta del tocco, mai da solo all'apertura —
                niente promemoria proattivi, l'utente l'ha già chiesto di
                evitare. */}
            {isSpeechSupported() && (
              <button
                type="button"
                className={`op-speak-btn${speaking ? " active" : ""}`}
                onClick={handleSpeakSummary}
                aria-label={speaking ? "Interrompi la lettura" : "Leggi il riepilogo ad alta voce"}
                title={speaking ? "Interrompi la lettura" : "Leggi il riepilogo ad alta voce"}
              >
                {speaking ? <IconVolumeOff /> : <IconVolume />}
              </button>
            )}
          </div>
          <div className="op-role">
            {now ? `${dateStr} · ${clockStr}` : clockStr}
            {subtitle && ` · ${subtitle}`}
          </div>
          {showCatchphrase && <div className="op-catchphrase">{catchphrase}</div>}
          {nextExam && (
            <div className="op-exam">
              <Ico name="book" emoji="📚" /> {nextExam.subject} — {examCountdownLabel(nextExam.date)}
            </div>
          )}
        </div>
      </div>
      {weather && (
        <div className="op-weather" title={weather.label}>
          <span className="op-weather-icon" aria-hidden="true">{weather.icon}</span>
          <span className="op-weather-temp">{weather.temp}°</span>
          <span className="op-weather-range">{weather.min}° / {weather.max}°</span>
          {weather.rain >= 50 && (
            <span className="op-weather-rain">
              <Ico name="umbrella" emoji="☂️" /> {weather.rainHour ? `pioggia verso le ${weather.rainHour}` : `${weather.rain}% pioggia`}
            </span>
          )}
        </div>
      )}
      {editingFocus ? (
        <form className="op-focus op-focus-edit" onSubmit={(e) => { e.preventDefault(); saveFocus(); }}>
          <Ico name="target" emoji="🎯" />
          <input
            autoFocus
            value={focusDraft}
            onChange={(e) => setFocusDraft(e.target.value)}
            onBlur={saveFocus}
            onKeyDown={(e) => {
              if (e.key === "Escape") setEditingFocus(false);
              if (e.key === "Enter") { e.preventDefault(); saveFocus(); }
            }}
            placeholder="Una cosa sola per oggi"
            maxLength={80}
            enterKeyHint="done"
          />
        </form>
      ) : profile?.focus ? (
        <button type="button" className="op-focus op-focus-btn" onClick={startFocusEdit} title="Cambia il focus di oggi">
          <Ico name="target" emoji="🎯" /> Focus di oggi: {profile.focus}
        </button>
      ) : profile ? (
        <button type="button" className="op-focus-empty" onClick={startFocusEdit}><Ico name="target" emoji="🎯" /> Scegli un focus per oggi</button>
      ) : null}
      <div className="op-streak-row">
        <div className="op-streak" ref={streakRef}>
          <Ico name="flame" emoji="🔥" /> Striscia di {displayStreak} {displayStreak === 1 ? "giorno" : "giorni"}
          {bestStreak > 1 && streak >= bestStreak && <span className="op-streak-record"><Ico name="trophy" emoji="🏆" /> record</span>}
          {bestStreak > streak && <span className="op-streak-best">record {bestStreak}</span>}
        </div>
        {habitDefs.length > 0 && habitsDone != null && (
          <div className="op-habits" title={`${habitsDone} abitudini su ${habitDefs.length} fatte oggi`}>
            {waterHabit && (
              <button type="button" className="op-water" onClick={addWater} title="Un bicchiere d'acqua in più" aria-label={`Acqua: ${waterValue} su ${waterHabit.goal}, aggiungi uno`}>
                💧 {waterValue}/{waterHabit.goal}
              </button>
            )}
            <span className="op-habits-ring" style={{ "--pct": `${habitsPct}%` }} aria-hidden="true" />
            <span>{habitsDone}/{habitDefs.length} oggi</span>
          </div>
        )}
      </div>
      {/* Aspetto Nuovo: i numeri di oggi in quattro riquadri leggibili a
          colpo d'occhio, al posto della riga "Oggi: 🍽 … · 🔁 …" e del
          contatore abitudini qui sopra (nascosti in look-nuovo.css). Nel
          Classico questo blocco è nascosto e resta tutto com'era. */}
      {profile && (
        <div className="op-stats">
          <div className="op-stat">
            <span className="op-stat-label">Calorie</span>
            <span className="op-stat-value privacy-sensitive">{todaySummary ? todaySummary.kcal.toLocaleString("it-IT") : "–"}</span>
            {profile.calorieGoal ? <span className="op-stat-sub">di {profile.calorieGoal.toLocaleString("it-IT")}</span> : null}
          </div>
          <div className="op-stat">
            <span className="op-stat-label">Abitudini</span>
            <span className="op-stat-value">{habitsDone ?? "–"}<small>/{habitDefs.length}</small></span>
            <span className="op-stat-bar" aria-hidden="true"><span style={{ width: `${habitsPct}%` }} /></span>
          </div>
          {waterHabit ? (
            <button type="button" className="op-stat op-stat-btn" onClick={addWater} aria-label={`Acqua: ${waterValue} su ${waterHabit.goal}, aggiungi un bicchiere`}>
              <span className="op-stat-label">Acqua</span>
              <span className="op-stat-value">{waterValue}<small>/{waterHabit.goal}</small></span>
              <span className="op-stat-sub">tocca per +1</span>
            </button>
          ) : null}
          <div className="op-stat">
            <span className="op-stat-label">Spese</span>
            <span className="op-stat-value privacy-sensitive">€ {todaySummary ? todaySummary.spent.toLocaleString("it-IT") : "–"}</span>
          </div>
        </div>
      )}
      {nextEvent && (
        <div className="op-next" title={new Date(nextEvent.start).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}>
          <span className="op-next-when"><Ico name="clock" emoji="⏱" /> {nextLabel}</span>
          <span className="op-next-title">{nextEvent.title}</span>
        </div>
      )}
      {/* "Priorità suggerita" e "se fai solo una cosa" sono la stessa
          idea: topTasks è già ordinato per scadenza+urgenza, qui lo si
          dice esplicitamente invece di lasciarlo solo implicito
          nell'ordine della lista. */}
      {topTasks.length > 0 && (
        <div className="op-priority-hint"><Ico name="target" emoji="🎯" /> Se oggi fai solo una cosa: <b>{topTasks[0].title}</b></div>
      )}
      {todaySummary && (todaySummary.tasksDone > 0 || todaySummary.spent > 0 || todaySummary.mealsCount > 0 || todaySummary.habitsDone > 0) && (
        <div className="op-today-line privacy-sensitive">
          Oggi:{" "}
          {[
            todaySummary.tasksDone > 0 ? `✅ ${todaySummary.tasksDone} task` : null,
            todaySummary.mealsCount > 0 ? `🍽 ${todaySummary.kcal} kcal` : null,
            todaySummary.spent > 0 ? `💶 € ${todaySummary.spent.toLocaleString("it-IT")}` : null,
            todaySummary.habitsTotal > 0 ? `🔁 ${todaySummary.habitsDone}/${todaySummary.habitsTotal}` : null,
          ].filter(Boolean).join(" · ")}
        </div>
      )}
      {usageStats?.milestone && (
        <div className="op-milestone"><Ico name="trophy" emoji="🏅" /> Traguardo: {usageStats.milestone}° task chiuso da sempre</div>
      )}
      <div className="tasks">
        {topTasks.map((t) => (
          <div
            className="task-row"
            key={t.id}
            role="button"
            tabIndex={0}
            onClick={() => onOpenTask?.(t.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpenTask?.(t.id); } }}
          >
            {/* Spunta diretta: chiude il task da qui, senza aprire la
                schermata Task — sparisce subito, la scrittura parte dietro. */}
            <button
              type="button"
              className="task-row-done"
              aria-label={`Completa «${t.title}»`}
              title="Completa"
              onClick={(e) => {
                e.stopPropagation();
                completeFromHome(t.id);
              }}
            >
              ✓
            </button>
            <span className={`badge ${t.fascia === "in-ritardo" ? "badge-late" : "badge-today"}`}>
              {t.fascia === "in-ritardo" ? "In ritardo" : "Oggi"}
            </span>
            <span className="task-title">{t.title}</span>
            <span className="task-person">{t.persona || "—"}</span>
          </div>
        ))}
        {topTasks.length === 0 && (
          <div className="dim" style={{ fontSize: "13px" }}>Niente in scadenza oggi</div>
        )}
      </div>
    </div>
  );
}

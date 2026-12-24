"use client";

import { oreImpegnate } from "@/lib/oreImpegnate";
import { titoloBreve } from "@/lib/titoloBreve";
import { eEventoPrioritarioJarvis, pulisciTitoloPrioritario } from "@/lib/calendarioPriorita";
import { useEffect, useRef, useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { isHabitDone } from "@/lib/habits";
import { fileToCompressedImage } from "@/lib/clientImage";
import { useDailyRainForecast } from "@/lib/useWeather";
import { IconCalendar, IconCamera } from "./icons";
import { avvisaNonSalvato } from "@/lib/avviso";
import Ico from "./Ico";
import TraTappe from "./TraTappe";
import { coppieDaControllare } from "@/lib/tragitto";
import { useSportEvents } from "@/lib/useSportEvents";
import { useDueTocchi } from "@/lib/dueTocchi";

// "AAAA-MM-GG" nel fuso del dispositivo — stessa forma delle chiavi che
// arrivano da Open-Meteo (useDailyRainForecast), per poter incrociare un
// evento con la pioggia prevista per il suo giorno.
function localDateKey(date) {
  return new Date(date).toLocaleDateString("en-CA");
}

const DAY_LABELS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const MONTH_LABELS = [
  "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno",
  "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre",
];

function startOfWeek(date) {
  const d = new Date(date);
  const isoDay = (d.getDay() + 6) % 7; // 0 = lunedì
  d.setDate(d.getDate() - isoDay);
  d.setHours(0, 0, 0, 0);
  return d;
}

// Una griglia di 6 righe (42 giorni) parte sempre dal lunedì della
// settimana che contiene il primo del mese — così il mese mostrato
// riempie sempre l'intera griglia, con i giorni dei mesi confinanti
// visibili ma spenti, invece di righe vuote o tagliate a metà.
function eventsOverlap(a, b) {
  return new Date(a.start) < new Date(b.end) && new Date(b.start) < new Date(a.end);
}

// Solo un avviso visivo quando riapri il giorno — mai una notifica, mai
// una riprogrammazione automatica (Parte "niente promemoria proattivi").
// Un evento "tutto il giorno" (compleanno, scadenza) copre 00:00–24:00 e
// si sovrapporrebbe a qualunque impegno: non è un conflitto, è il giorno.
function hasConflict(event, dayEvents) {
  if (!event.end || event.allDay) return false;
  return dayEvents.some((other) => other !== event && !other.allDay && other.end && eventsOverlap(event, other));
}

// "tra 12 min", "tra 1h 05", "tra 3h" — corto, da mettere su una riga.
function formatUntil(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 1) return "adesso";
  if (min < 60) return `tra ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `tra ${h}h` : `tra ${h}h ${String(m).padStart(2, "0")}`;
}

function eventTime(e) {
  return e.allDay ? "giorno" : new Date(e.start).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const start = startOfWeek(first);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return d;
  });
}

export default function CardCalendario({ active }) {
  const [today, setToday] = useState(null);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [viewMode, setViewMode] = useState("settimana");
  const [monthOffset, setMonthOffset] = useState(0);
  const [data, setData] = useState({ configured: true, events: [] });
  // impegni del calendario + partite (e gara F1): vedi lib/useSportEvents.js
  const sportEvents = useSportEvents();
  const allEvents = [...data.events, ...sportEvents];
  const [todoTasks, setTodoTasks] = useState([]);
  const [habitDefs, setHabitDefs] = useState([]);
  const [habitValues, setHabitValues] = useState({});
  const [city, setCity] = useState(null);
  // Meteo Preventivo (item 3): solo per gli eventi marcati "all'aperto" —
  // un'unica lettura condivisa da tutta la scheda, non una per evento.
  const rainForecast = useDailyRainForecast(city);
  const [attachState, setAttachState] = useState({ id: null, status: null }); // status: uploading | done | error
  // Evento da una foto di un invito (item 42): la foto produce una bozza
  // modificabile, mai un appuntamento scritto subito — la conferma è un
  // tocco separato, come ogni altra scrittura che passa dal modello.
  const [scanningInvite, setScanningInvite] = useState(false);
  const [inviteError, setInviteError] = useState(null);
  const [inviteDraft, setInviteDraft] = useState(null); // { title, date, time, location } | null
  const [savingInvite, setSavingInvite] = useState(false);
  const markerRef = useRef(null);
  const eventsRef = useRef(null);
  const stripRef = useRef(null);
  const attachFileRef = useRef(null);
  const attachTargetRef = useRef(null);
  const isFirstWeek = useRef(true);
  const lastDirRef = useRef(1); // da che lato deve entrare la settimana nell'animazione

  // "Oggi" si calcola solo lato client — la stessa ragione dell'orologio in
  // Session: sul server la data potrebbe non coincidere col fuso dell'utente.
  useEffect(() => {
    const now = new Date();
    setToday(now);
    setSelectedIdx((now.getDay() + 6) % 7);
    // La riga "adesso" e il conto alla rovescia sotto seguono l'orologio
    // vero — prima l'ora restava quella dell'apertura, e in un'app tenuta
    // aperta a lungo il segno di "adesso" restava indietro di ore.
    const id = setInterval(() => setToday(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  function loadEvents() {
    // Quattro minuti di cache condivisa: il saluto in Home legge la stessa
    // risposta per il "prossimo impegno" senza una seconda chiamata.
    cachedFetch("/api/calendar", { ttlMs: 4 * 60 * 1000 })
      .then(setData)
      .catch(() => {});
    // Solo per la vista "Da fare" — leggero, gli stessi task di CRM,
    // filtrati qui invece che riscrivere un'altra rotta.
    cachedFetch("/api/tasks")
      .then((tasks) =>
        setTodoTasks((tasks || []).filter((t) => !t.completedAt && (t.fascia === "in-ritardo" || t.fascia === "oggi")))
      );
    // Le abitudini con un orario preferito compaiono in agenda oggi — se
    // l'orario è già passato e non sono ancora fatte, si mostrano
    // comunque, riposizionate a "adesso" invece di sparire nel nulla.
    Promise.all([
      cachedFetch("/api/profile?light=1"),
      cachedFetch("/api/habits"),
    ]).then(([profileData, habitsData]) => {
      setHabitDefs(profileData.profile?.habits || []);
      setHabitValues(habitsData.habits || {});
      setCity(profileData.profile?.city || null);
    });
  }

  // Il calendario è di gran lunga la risposta più pesante del giro
  // periodico (rilegge e riserializza tutti gli eventi iCal a ogni
  // chiamata, anche quando non è cambiato niente — il server li mette in
  // cache per 5 minuti, ma quello che arriva al telefono resta lo stesso
  // payload grosso). 120s invece di 60s: è la voce più pesante di tutte
  // (vedi anche useAutoRefresh.js — il tetto di banda mensile di Supabase
  // superato è quello che ha fatto notare il problema), e gli appuntamenti
  // non cambiano da un minuto all'altro.
  // Cinque minuti: gli impegni propri arrivano subito via notifyCapture,
  // quelli dei calendari esterni (iCloud) possono aspettare qualche minuto
  // — e questa è la seconda risposta più grande dell'app.
  useAutoRefresh(loadEvents, 5 * 60 * 1000, active);

  async function scanInvitePhoto(fileList) {
    const file = (fileList || [])[0];
    if (!file) return;
    setScanningInvite(true);
    setInviteError(null);
    try {
      const { base64, mediaType } = await fileToCompressedImage(file);
      const res = await fetch("/api/calendar/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: [{ image: base64, mediaType }] }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInviteError(json.error || "Non sono riuscito a leggere questo invito");
        return;
      }
      setInviteDraft(json.draft);
    } catch {
      setInviteError("Non sono riuscito a leggere questo invito");
    } finally {
      setScanningInvite(false);
    }
  }

  async function confirmInviteDraft() {
    if (!inviteDraft?.date || savingInvite) return;
    setSavingInvite(true);
    try {
      const start = `${inviteDraft.date}T${inviteDraft.time || "09:00"}:00`;
      const title = inviteDraft.location ? `${inviteDraft.title} — ${inviteDraft.location}` : inviteDraft.title;
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, start }),
      });
      if (!res.ok) throw new Error("scrittura fallita");
      setInviteDraft(null);
      notifyCapture();
      loadEvents();
    } catch {
      setInviteError("Non sono riuscito a salvare l'appuntamento");
      avvisaNonSalvato("l'appuntamento");
    } finally {
      setSavingInvite(false);
    }
  }

  // Solo gli appuntamenti aggiunti tramite cattura hanno un id (Parte
  // appointments) — quelli iCal restano di sola lettura, niente pulsante.
  const dueTocchi = useDueTocchi();   // conferma a due tocchi (lib/dueTocchi.js), al posto di window.confirm
  const [editApp, setEditApp] = useState(null); // { id, title, date, time }
  const [savingEdit, setSavingEdit] = useState(false);

  function openEdit(item, e) {
    e.stopPropagation();
    if (!item?.id) return;
    const d = new Date(item.start);
    const pad = (n) => String(n).padStart(2, "0");
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    setEditApp({ id: item.id, title: item.title, date, time });
  }

  async function saveEdit(e) {
    e.preventDefault();
    if (!editApp || !editApp.title.trim() || !editApp.date || !editApp.time || savingEdit) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/appointments/${editApp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: editApp.title.trim(), start: `${editApp.date}T${editApp.time}:00` }),
      });
      if (!res.ok) throw new Error("modifica fallita");
      setEditApp(null);
      notifyCapture();
      loadEvents();
    } catch {
      avvisaNonSalvato("la modifica dell'appuntamento");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(id, title, e) {
    e.stopPropagation();
    if (!dueTocchi.chiedi(`app-${id}`)) return;
    // Senza rete fetch lancia: prima l'errore restava nascosto. L'appuntamento non viene tolto prima della risposta, quindi se il
    // server rifiuta resta lì com'era.
    const res = await fetch(`/api/appointments/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      avvisaNonSalvato("l'eliminazione dell'appuntamento");
      return;
    }
    notifyCapture();
    loadEvents();
  }

  function handleAttachClick(id, e) {
    e.stopPropagation();
    attachTargetRef.current = id;
    attachFileRef.current?.click();
  }

  // Stesso schema di CaptureBar (FileReader → base64 nel body JSON) —
  // qui però si può allegare un biglietto in qualsiasi momento, non solo
  // subito dopo aver catturato l'evento.
  function handleAttachFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const id = attachTargetRef.current;
    if (!file || !id) return;

    setAttachState({ id, status: "uploading" });
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      const base64 = typeof dataUrl === "string" ? dataUrl.split(",")[1] : null;
      if (!base64) {
        setAttachState({ id, status: "error" });
        return;
      }
      try {
        const res = await fetch(`/api/appointments/${id}/documents`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: file.name, mimeType: file.type, dataBase64: base64 }),
        });
        if (!res.ok) throw new Error("upload fallito");
        setAttachState({ id, status: "done" });
        loadEvents();
        setTimeout(() => setAttachState({ id: null, status: null }), 2000);
      } catch {
        setAttachState({ id, status: "error" });
        avvisaNonSalvato("il biglietto");
        setTimeout(() => setAttachState({ id: null, status: null }), 3000);
      }
    };
    reader.onerror = () => setAttachState({ id, status: "error" });
    reader.readAsDataURL(file);
  }

  // Un giorno toccato nella griglia del mese torna alla vista settimana,
  // su quella settimana esatta — riusa tutta la logica (e l'animazione)
  // della striscia già pronta, invece di duplicarla per la vista mese.
  function handleSelectFromMonth(d, todayRef) {
    const diffDays = Math.round((startOfWeek(d) - startOfWeek(todayRef)) / 86400000);
    setWeekOffset(Math.round(diffDays / 7));
    setSelectedIdx((d.getDay() + 6) % 7);
    setViewMode("settimana");
  }

  // Scorre solo la lista interna degli impegni, mai la pagina — con
  // scrollIntoView, se il marcatore non è ancora visibile alla prima
  // apertura scorre anche gli antenati fuori dalla scheda, portando via
  // tutta la pagina da Jarvis. Qui si tocca solo lo scrollTop della lista.
  useEffect(() => {
    const marker = markerRef.current;
    const container = eventsRef.current;
    if (!marker || !container) return;
    const markerTop = marker.offsetTop;
    const markerBottom = markerTop + marker.offsetHeight;
    if (markerTop < container.scrollTop) {
      container.scrollTop = markerTop;
    } else if (markerBottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = markerBottom - container.clientHeight;
    }
  }, [selectedIdx, data, weekOffset]);

  // Un piccolo scivolamento quando si cambia settimana con le frecce — non
  // un remount (niente `key`, causava un doppione temporaneo nel DOM su
  // questa versione di React/Next): si aggiunge una classe, si forza un
  // reflow con offsetWidth così l'animazione CSS riparte anche se la
  // classe era già lì, poi la si toglie alla fine — a "animationend", non
  // dopo un tempo indovinato: con le frecce premute in rapida sequenza un
  // timer sbagliato lasciava la classe a metà e la prossima animazione
  // ripartiva da uno stato sporco, con un effetto di incaglio visibile.
  useEffect(() => {
    if (isFirstWeek.current) {
      isFirstWeek.current = false;
      return;
    }
    const targets = [stripRef.current, eventsRef.current].filter(Boolean);
    const cls = lastDirRef.current < 0 ? "week-anim-back" : "week-anim-fwd";
    const cleanups = targets.map((el) => {
      el.classList.remove("week-anim-fwd", "week-anim-back");
      void el.offsetWidth;
      el.classList.add(cls);
      const onEnd = () => el.classList.remove("week-anim-fwd", "week-anim-back");
      el.addEventListener("animationend", onEnd);
      return () => el.removeEventListener("animationend", onEnd);
    });
    return () => cleanups.forEach((fn) => fn());
  }, [weekOffset]);

  if (!today || selectedIdx === null) {
    return (
      <div className="card c5" id="card-calendario">
        <div className="card-head"><h3 className="card-title"><IconCalendar />Calendario</h3></div>
      </div>
    );
  }

  const weekStart = startOfWeek(today);
  weekStart.setDate(weekStart.getDate() + weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    return d;
  });

  const selectedDay = days[selectedIdx];
  const isTodaySelected = selectedDay.toDateString() === today.toDateString();

  const dayEvents = allEvents
    .filter((e) => new Date(e.start).toDateString() === selectedDay.toDateString())
    .map((e) => ({ kind: "event", sortKey: e.start, ...e }));

  // Solo per oggi — le abitudini non hanno senso su un altro giorno della
  // settimana. Se l'orario preferito è già passato e non è ancora fatta,
  // si riposiziona da sola a "adesso" invece di restare bloccata
  // nell'orario ormai passato — mai un avviso, solo dove compare in lista.
  const pendingTimedHabits = isTodaySelected
    ? habitDefs
        .filter((h) => h.preferredTime && !isHabitDone(h, habitValues[h.id]))
        .map((h) => {
          const [hh, mm] = h.preferredTime.split(":").map(Number);
          const slot = new Date(today);
          slot.setHours(hh, mm, 0, 0);
          const sortKey = (slot < today ? today : slot).toISOString();
          return { kind: "habit", sortKey, name: h.name, missed: slot < today };
        })
    : [];

  // il tempo di viaggio fra impegni consecutivi in posti diversi (idea 33): la riga va sopra l'impegno d'arrivo
  const tappe = new Map(coppieDaControllare(dayEvents).map((c) => [c.dopo, c]));
  const items = isTodaySelected
    ? [...dayEvents, ...pendingTimedHabits, { kind: "marker", sortKey: today.toISOString() }].sort((a, b) =>
        a.sortKey.localeCompare(b.sortKey)
      )
    : dayEvents;

  // Quanto manca al prossimo impegno con un orario (le abitudini e i
  // "tutto il giorno" non contano): scritto sulla riga di "adesso", così
  // si vede a colpo d'occhio senza fare conti sull'orologio.
  const nextEvent = isTodaySelected
    ? items.find((it) => it.kind === "event" && !it.allDay && new Date(it.start) > today)
    : null;
  const untilNext = nextEvent ? formatUntil(new Date(nextEvent.start) - today) : null;

  // Solo gli impegni con un orario (mai i task): ore davvero occupate, vedi lib/oreImpegnate.js.
  const plannedHours = oreImpegnate(dayEvents, selectedDay);

  // Vista "Da fare": non tutta l'agenda, solo quello che manca — task
  // aperti in ritardo/oggi più gli impegni non ancora passati nei
  // prossimi 7 giorni, raggruppati per giorno.
  const weekAhead = today ? new Date(today.getTime() + 7 * 86400000) : null;
  const upcomingEvents = today
    ? allEvents
        .filter((e) => new Date(e.start) >= today && new Date(e.start) <= weekAhead)
        .sort((a, b) => a.start.localeCompare(b.start))
    : [];
  const upcomingByDay = Object.entries(
    upcomingEvents.reduce((groups, e) => {
      const label = new Date(e.start).toLocaleDateString("it-IT", { weekday: "long", day: "2-digit", month: "short" });
      (groups[label] = groups[label] || []).push(e);
      return groups;
    }, {})
  );

  const monthDate = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const grid = viewMode === "mese" ? monthGrid(monthDate.getFullYear(), monthDate.getMonth()) : null;
  // Sia per la griglia del mese sia per la striscia della settimana: un
  // puntino sotto i giorni che hanno almeno un impegno, così si vede a
  // colpo d'occhio dove cade la settimana senza toccare giorno per giorno.
  const eventDateSet = new Set(allEvents.map((e) => new Date(e.start).toDateString()));
  // Calendario a colori per la giornata intera (item 66): un impegno
  // "tutto il giorno" (vacanza, scadenza) tinge l'intera cella del mese,
  // non solo un puntino — si vede a colpo d'occhio senza aprire il giorno.
  const allDayDateSet = new Set(allEvents.filter((e) => e.allDay).map((e) => new Date(e.start).toDateString()));
  // Sovrapposizioni in evidenza (dic 2026, idea 34): i giorni con due impegni alla stessa ora hanno il puntino rosso nel mese.
  const perGiorno = new Map();
  for (const e of allEvents) { const k = new Date(e.start).toDateString(); if (!perGiorno.has(k)) perGiorno.set(k, []); perGiorno.get(k).push(e); }
  const conflictDateSet = new Set([...perGiorno].filter(([, evs]) => evs.some((e) => hasConflict(e, evs))).map(([k]) => k));

  return (
    <div className="card c5" id="card-calendario">
      <input
        ref={attachFileRef}
        type="file"
        accept="image/*,application/pdf"
        style={{ display: "none" }}
        onChange={handleAttachFileChange}
      />
      <div className="card-head">
        <h3 className="card-title"><IconCalendar />Calendario</h3>
        {/* "+": porta alla barra di cattura con "Appuntamento <giorno scelto> "
            già scritto — resta la cattura a capire ora e titolo, come sempre. */}
        <button
          type="button"
          className="cal-add-btn"
          title="Nuovo appuntamento nel giorno selezionato"
          aria-label="Nuovo appuntamento"
          onClick={() => {
            const day = viewMode === "settimana" && selectedDay ? selectedDay : today;
            const label = day.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" });
            window.dispatchEvent(new CustomEvent("jarvis:focus-capture", { detail: { text: `Appuntamento ${label} alle ` } }));
          }}
        >
          +
        </button>
        {/* Evento da una foto di un invito (item 42): stessa idea del "+"
            ma da una foto invece che dalla cattura testuale. */}
        <label className={`cal-scan-btn${scanningInvite ? " disabled" : ""}`} title="Nuovo appuntamento da una foto di un invito">
          <IconCamera />
          <input
            type="file"
            accept="image/*"
            hidden
            disabled={scanningInvite}
            onChange={(e) => { scanInvitePhoto(e.target.files); e.target.value = ""; }}
          />
        </label>
        {viewMode === "settimana" ? (
          <div className="week-nav">
            <button
              onClick={() => {
                lastDirRef.current = -1;
                setWeekOffset((w) => w - 1);
              }}
              title="Settimana precedente"
              type="button"
            >
              ‹
            </button>
            {/* Sempre montato (visibility, non un unmount condizionale): se
                spariva e ricompariva spostava la freccia › a destra di
                qualche decina di pixel appena si cambiava settimana, e un
                secondo clic rapido sulla stessa freccia mancava il bersaglio
                — la "mancata premura" segnalata sul tasto destro. */}
            <button
              className={`week-nav-today${weekOffset === 0 ? " is-current" : ""}`}
              onClick={() => {
                // Sempre visibile (prima spariva sulla settimana corrente e
                // le frecce "saltavano"); qui semplicemente non fa nulla.
                if (weekOffset === 0) return;
                lastDirRef.current = weekOffset > 0 ? -1 : 1;
                setWeekOffset(0);
              }}
              type="button"
            >
              oggi
            </button>
            <button
              onClick={() => {
                lastDirRef.current = 1;
                setWeekOffset((w) => w + 1);
              }}
              title="Settimana successiva"
              type="button"
            >
              ›
            </button>
          </div>
        ) : (
          <div className="week-nav">
            <button onClick={() => setMonthOffset((m) => m - 1)} title="Mese precedente" type="button">‹</button>
            <button
              className={`week-nav-today${monthOffset === 0 ? " is-current" : ""}`}
              onClick={() => { if (monthOffset !== 0) setMonthOffset(0); }}
              type="button"
            >
              oggi
            </button>
            <button onClick={() => setMonthOffset((m) => m + 1)} title="Mese successivo" type="button">›</button>
          </div>
        )}
      </div>
      {inviteError && <span className="dim" style={{ fontSize: "12px", color: "var(--red)" }}>{inviteError}</span>}
      {inviteDraft && (
        <div className="invite-draft">
          <div className="invite-draft-row">
            <input
              className="invite-draft-title"
              value={inviteDraft.title}
              onChange={(e) => setInviteDraft({ ...inviteDraft, title: e.target.value })}
              placeholder="Titolo evento"
            />
          </div>
          <div className="invite-draft-row">
            <input type="date" value={inviteDraft.date} onChange={(e) => setInviteDraft({ ...inviteDraft, date: e.target.value })} />
            <input type="time" value={inviteDraft.time || ""} onChange={(e) => setInviteDraft({ ...inviteDraft, time: e.target.value })} />
          </div>
          <div className="invite-draft-row">
            <input
              className="invite-draft-location"
              value={inviteDraft.location || ""}
              onChange={(e) => setInviteDraft({ ...inviteDraft, location: e.target.value })}
              placeholder="Luogo (facoltativo)"
            />
          </div>
          <div className="invite-draft-actions">
            <button type="button" onClick={confirmInviteDraft} disabled={savingInvite || !inviteDraft.title.trim() || !inviteDraft.date}>
              {savingInvite ? "…" : "✓ Aggiungi in calendario"}
            </button>
            <button type="button" className="ghost" onClick={() => setInviteDraft(null)}>Annulla</button>
          </div>
        </div>
      )}
      <div className="cal-view-row">
        <div
          className="ios-segmented cal-view-switch"
          style={{ "--count": 3, "--index": ["settimana", "mese", "dafare"].indexOf(viewMode) }}
        >
          <div className="ios-segmented-thumb" />
          <button className={viewMode === "settimana" ? "active" : ""} onClick={() => setViewMode("settimana")} type="button">Settimana</button>
          <button className={viewMode === "mese" ? "active" : ""} onClick={() => setViewMode("mese")} type="button">Mese</button>
          <button className={viewMode === "dafare" ? "active" : ""} onClick={() => setViewMode("dafare")} type="button">Da fare</button>
        </div>
        {viewMode === "mese" && (
          <span className="month-label">{MONTH_LABELS[monthDate.getMonth()]} {monthDate.getFullYear()}</span>
        )}
      </div>
      {viewMode === "settimana" && (
        <div className="week-strip" ref={stripRef}>
          {days.map((d, i) => {
            const isToday = d.toDateString() === today.toDateString();
            const isSelected = i === selectedIdx;
            return (
              <div
                key={i}
                className={`day${isToday ? " today" : ""}${isSelected ? " active" : ""}`}
                onClick={() => setSelectedIdx(i)}
              >
                <div className="dname">{DAY_LABELS[i]}</div>
                <div className="dnum">{d.getDate()}</div>
                <span className={`day-dot${eventDateSet.has(d.toDateString()) ? " on" : ""}`} />
              </div>
            );
          })}
        </div>
      )}
      {viewMode === "mese" && (
        <div className="month-grid">
          {DAY_LABELS.map((l) => <div className="month-grid-label" key={l}>{l}</div>)}
          {grid.map((d, i) => {
            const isToday = d.toDateString() === today.toDateString();
            const inMonth = d.getMonth() === monthDate.getMonth();
            const hasEvents = eventDateSet.has(d.toDateString());
            const hasAllDay = allDayDateSet.has(d.toDateString());
            const hasConflitto = conflictDateSet.has(d.toDateString());
            return (
              <div
                key={i}
                className={`month-cell${isToday ? " today" : ""}${inMonth ? "" : " outside"}${hasAllDay ? " all-day" : ""}`}
                onClick={() => handleSelectFromMonth(d, today)}
              >
                <span className="month-cell-num">{d.getDate()}</span>
                {hasEvents && <span className={`month-cell-dot${hasConflitto ? " conflitto" : ""}`} title={hasConflitto ? "Due impegni alla stessa ora" : undefined} />}
              </div>
            );
          })}
        </div>
      )}
      {viewMode === "dafare" && (
        <div className="todo-view">
          {(todoTasks.length > 0 || pendingTimedHabits.length > 0) && (
            <div className="todo-tasks">
              {todoTasks
                .slice()
                .sort((a, b) => (a.fascia === b.fascia ? 0 : a.fascia === "in-ritardo" ? -1 : 1))
                .map((t) => (
                  <div className={`todo-task${t.fascia === "in-ritardo" ? " late" : ""}`} key={t.id}>
                    <span className="todo-task-dot" />
                    {t.title}
                  </div>
                ))}
              {pendingTimedHabits.map((h, i) => (
                <div className="todo-task" key={`habit-${i}`}>
                  <span className="todo-task-dot" />
                  ↻ {h.name}{!h.missed && <span className="dim"> · {new Date(h.sortKey).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>}
                </div>
              ))}
            </div>
          )}
          {upcomingEvents.length === 0 && todoTasks.length === 0 && pendingTimedHabits.length === 0 && (
            <span className="dim" style={{ fontSize: "12.5px" }}>Niente da fare nei prossimi 7 giorni</span>
          )}
          {upcomingByDay.map(([dayKey, evs]) => (
            <div key={dayKey} className="todo-day-group">
              <div className="todo-day-label">{dayKey}</div>
              {evs.map((e, i) => (
                <div className={`event${hasConflict(e, evs) ? " conflitto" : ""}`} key={i}>
                  <span className={`etime${e.allDay ? " allday" : ""}`} title={e.allDay ? "Tutto il giorno" : undefined}>{eventTime(e)}</span>
                  <span className="ecal">
                    {hasConflict(e, evs) && <span className="econflict" title="Si sovrappone a un altro impegno">⚠</span>}
                    {titoloBreve(e.title)}
                    {e.outdoor && rainForecast?.[localDateKey(e.start)] >= 50 && (
                      <span className="eumbrella" title={`Pioggia prevista (${rainForecast[localDateKey(e.start)]}%) — porta l'ombrello`}><Ico name="umbrella" emoji="☔" /></span>
                    )}
                    <span className="ecal-source">{e.calendar}</span>
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {viewMode === "settimana" && (
      <div className="events" ref={eventsRef}>
        {!data.configured && (
          <div className="dim" style={{ fontSize: "12.5px" }}>
            Calendario non collegato — imposta CALENDAR_ICAL_URLS in .env.local
          </div>
        )}
        {data.configured && data.errors?.length > 0 && (
          <div className="dim" style={{ fontSize: "11px", color: "var(--orange)" }}>
            {data.errors.length === 1 ? "Un calendario non risponde" : `${data.errors.length} calendari non rispondono`}: {data.errors.join(" · ")}
          </div>
        )}
        {data.configured && dayEvents.length === 0 && (
          <div className="dim" style={{ fontSize: "12.5px" }}>Nessun impegno</div>
        )}
        {plannedHours > 8 && (
          <div className="day-overload" title="Somma solo gli impegni con orario, non i task">
            ⚠ Hai pianificato {plannedHours.toFixed(1).replace(".0", "").replace(".", ",")}h di impegni su questa giornata
          </div>
        )}
        {items.map((item, i) =>
          item.kind === "marker" ? (
            <div className="now-marker" key="marker" ref={markerRef}>
              <span className="now-label">
                {today.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
              </span>
              <span className="now-line" />
              {untilNext && <span className="now-next">{untilNext} · {nextEvent.title}</span>}
            </div>
          ) : item.kind === "habit" ? (
            <div className="event habit-block" key={`habit-${i}`}>
              <span className="etime">{item.missed ? "ora" : new Date(item.sortKey).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</span>
              <span className="ecal">↻ {item.name}<span className="ecal-source">Abitudine</span></span>
            </div>
          ) : (
            <div className={`event${hasConflict(item, dayEvents) ? " conflitto" : ""}${tappe.has(item) ? " con-tappa" : ""}${editApp && item.id && editApp.id === item.id ? " in-modifica" : ""}`} key={i}>
              {tappe.has(item) && <TraTappe da={tappe.get(item).da} a={tappe.get(item).a} minuti={tappe.get(item).minuti} />}
              <span className={`etime${item.allDay ? " allday" : ""}`} title={item.allDay ? "Tutto il giorno" : undefined}>
                {eventTime(item)}
              </span>
              <span className="ecal">
                {hasConflict(item, dayEvents) && (
                  <span className="econflict" title="Si sovrappone a un altro impegno">⚠</span>
                )}
                {eEventoPrioritarioJarvis(item) && (
                  <span
                    className="ecal-source"
                    style={{ marginRight: 6, color: "var(--accent)", fontWeight: 600 }}
                    title="Evento prioritario marcato Jarvis"
                  >
                    ★ Jarvis
                  </span>
                )}
                {titoloBreve(eEventoPrioritarioJarvis(item) ? pulisciTitoloPrioritario(item.title) : item.title)}
                {item.outdoor && rainForecast?.[localDateKey(item.start)] >= 50 && (
                  <span className="eumbrella" title={`Pioggia prevista (${rainForecast[localDateKey(item.start)]}%) — porta l'ombrello`}><Ico name="umbrella" emoji="☔" /></span>
                )}
                {item.location && (
                  <a
                    className="eloc"
                    href={`https://maps.apple.com/?q=${encodeURIComponent(item.location)}`}
                    target="_blank"
                    rel="noreferrer"
                    title={item.location}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Ico name="pin" emoji="📍" /> {item.location}
                  </a>
                )}
                <span className="ecal-source">{item.calendar}</span>
              </span>
              {item.id && (
                <span className="event-actions">
                  <span
                    className={`event-attach${item.documentsCount > 0 ? " has-doc" : ""}`}
                    onClick={(e) => handleAttachClick(item.id, e)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleAttachClick(item.id, e); } }}
                    role="button"
                    tabIndex={0}
                    aria-label={item.documentsCount > 0 ? `${item.documentsCount} allegato/i` : "Aggiungi biglietto"}
                    title={item.documentsCount > 0 ? `${item.documentsCount} allegato/i` : "Aggiungi biglietto"}
                  >
                    {attachState.id === item.id && attachState.status === "uploading"
                      ? "…"
                      : attachState.id === item.id && attachState.status === "done"
                      ? "✅"
                      : attachState.id === item.id && attachState.status === "error"
                      ? "⚠️"
                      : "📎"}
                  </span>
                  <button type="button" className="event-edit-btn" onClick={(e) => openEdit(item, e)} aria-label={`Modifica ${item.title}`} title="Modifica o sposta">✎</button>
                  <button type="button" className={`event-remove${dueTocchi.armato === `app-${item.id}` ? " in-conferma" : ""}`} onClick={(e) => handleDelete(item.id, item.title, e)} aria-label={dueTocchi.armato === `app-${item.id}` ? "Tocca di nuovo per eliminare" : "Elimina appuntamento"} title="Elimina appuntamento">{dueTocchi.armato === `app-${item.id}` ? "Elimina?" : "✕"}</button>
                </span>
              )}
              {editApp && item.id && editApp.id === item.id && (
                <form className="event-edit-form" onSubmit={saveEdit} onClick={(e) => e.stopPropagation()}>
                  <input type="text" value={editApp.title} maxLength={160} onChange={(e) => setEditApp({ ...editApp, title: e.target.value })} aria-label="Titolo appuntamento" />
                  <div className="event-edit-row">
                    <input type="date" value={editApp.date} onChange={(e) => setEditApp({ ...editApp, date: e.target.value })} aria-label="Data appuntamento" />
                    <input type="time" value={editApp.time} onChange={(e) => setEditApp({ ...editApp, time: e.target.value })} aria-label="Ora appuntamento" />
                    <button type="submit" className="primario" disabled={savingEdit || !editApp.title.trim()}>{savingEdit ? "…" : "Salva"}</button>
                    <button type="button" onClick={() => setEditApp(null)} disabled={savingEdit}>Annulla</button>
                  </div>
                </form>
              )}
            </div>
          )
        )}
      </div>
      )}
    </div>
  );
}

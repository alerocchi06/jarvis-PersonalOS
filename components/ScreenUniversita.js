"use client";

import { useEffect, useState } from "react";
import { inFila } from "@/lib/scrittureInFila";
import { cachedFetch } from "@/lib/fetchCache";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { getTodayKey } from "@/lib/date";
import { fraseUni, giorniA, orarioInCorso, settimaneDiFuoco } from "@/lib/uniFrase";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import Ico from "./Ico";
import { useTelefono } from "@/lib/useTelefono";
import { useIsMobile } from "@/lib/useIsMobile";
import dynamic from "next/dynamic";
import PianoStudioCard from "./PianoStudioCard";
import { suCopiaFresca } from "@/lib/universitaSalva";
import TitoloGrande from "./TitoloGrande";
import { IconClipboardCheck, IconCap } from "./icons";
import { haFunzione, pcJarvis } from "@/lib/app";

// Sotto-schede e viste desktop caricate a richiesta per rendere istantanea l'apertura di Università su iPhone.
const Pc3 = dynamic(() => import("./Pc3"), { ssr: false });
const RiepilogoUni = dynamic(() => import("./pc/RiepilogoUni"), { ssr: false });
const InterrogazioneCard = dynamic(() => import("./InterrogazioneCard"), { ssr: false });
const RipassoCard = dynamic(() => import("./RipassoCard"), { ssr: false });
const AppuntiCard = dynamic(() => import("./AppuntiCard"), { ssr: false });
const CardLezioneAudio = dynamic(() => import("./CardLezioneAudio"), { ssr: false });
const CardLaboratorioFisica = dynamic(() => import("./CardLaboratorioFisica"), { ssr: false });
const ImportaPiano = dynamic(() => import("./ImportaPiano"), { ssr: false });
const CardFocusRapido = dynamic(() => import("./CardFocusRapido"), { ssr: false });

// Solo-Jarvis (come i biglietti o Restoo): l'orario delle lezioni è
// personale a chi studia, non ha senso in Profilo2. Vive in un solo campo
// jsonb del profilo (profile.university — migration_040_university.sql),
// non in una tabella a parte: materie, giorno/ora/aula ed esami futuri
// cambiano insieme, un solo PATCH /api/profile basta.

const DAY_LABELS = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const DAY_LABELS_FULL = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];
// Il colore scelto a mano (university.subjectColors, materia → uno di
// questi) vince sempre; senza una scelta esplicita si cicla per ordine
// di comparsa, così una materia nuova ha comunque subito un colore suo.
const SUBJECT_PALETTE = ["--purple", "--teal", "--orange", "--pink", "--green", "--red", "--accent"];

// Durate ammesse per una lezione, a passi di mezz'ora — un orario
// universitario non ha mai lezioni "di un'ora e 45", scegliere la durata
// invece dell'ora di fine evita anche di poter salvare per sbaglio un
// fine-prima-dell'inizio.
const DURATIONS = [30, 60, 90, 120, 150, 180, 210, 240];
function fmtDuration(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return h === 1 ? "1 ora" : `${h} ore`;
  return `${h}h${m}`;
}

const EMPTY_UNIVERSITY = { schedule: [], scheduleFrom: null, scheduleTo: null, exams: [], subjectColors: {} };

function timeToMinutes(hhmm) {
  const [h, m] = (hhmm || "0:0").split(":").map(Number);
  return h * 60 + (m || 0);
}
function addMinutes(hhmm, mins) {
  const total = timeToMinutes(hhmm) + mins;
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function subjectColorVar(subject, subjects, subjectColors) {
  if (subjectColors?.[subject]) return subjectColors[subject];
  const idx = Math.max(0, subjects.indexOf(subject));
  return SUBJECT_PALETTE[idx % SUBJECT_PALETTE.length];
}

function fmtDate(dateStr) {
  if (!dateStr) return "";
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("it-IT", { day: "2-digit", month: "short", year: "numeric" });
}

// Il grafico a griglia orario/giorno: un'ora reale in pixel, non righe
// di una tabella — le lezioni raramente iniziano/finiscono in punto, un
// blocco che si allarga solo per ore intere avrebbe sbagliato ogni volta.
const PX_PER_HOUR = 64;

// Su computer l'altezza di un'ora si adatta alla finestra, così l'orario
// intero (dalla prima all'ultima lezione) entra senza dover scorrere di
// pochi millimetri; mai sotto i 40px (blocchi illeggibili) né sopra i 64.
// Su telefono resta 64: lì si scorre comunque.
const DESKTOP_CHROME_PX = 430; // intestazione, scheda, etichette e barra di cattura
function useViewportSize() {
  const [size, setSize] = useState(null);
  useEffect(() => {
    const read = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return size;
}
const GRID_MARGIN_MIN = 30; // mezz'ora di margine sopra/sotto la prima/ultima lezione

function ClassPopover({ initial, subjects, subjectColors, onSave, onDelete, onCancel }) {
  const [subject, setSubject] = useState(initial?.subject || "");
  const [day, setDay] = useState(initial?.day ?? 0);
  const [start, setStart] = useState(initial?.start || "09:00");
  const [duration, setDuration] = useState(initial ? timeToMinutes(initial.end) - timeToMinutes(initial.start) : 90);
  const [room, setRoom] = useState(initial?.room || "");
  const [color, setColor] = useState(subjectColors?.[initial?.subject] || null);
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!subject.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        id: initial?.id || crypto.randomUUID(),
        subject: subject.trim(),
        day: Number(day),
        start,
        end: addMinutes(start, duration),
        room: room.trim(),
        color,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="uni-popover" onSubmit={submit}>
      <input
        type="text"
        autoFocus
        list="uni-subjects"
        placeholder="Materia"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
      />
      <datalist id="uni-subjects">
        {subjects.map((s) => <option value={s} key={s} />)}
      </datalist>
      <div className="uni-color-row">
        {SUBJECT_PALETTE.map((c) => (
          <button
            type="button"
            key={c}
            className={`uni-color-swatch${color === c ? " active" : ""}`}
            style={{ "--swatch-color": `var(${c})` }}
            onClick={() => setColor(c)}
            aria-label={`Colore ${c.replace("--", "")}`}
          />
        ))}
      </div>
      <div className="uni-popover-row">
        <select value={day} onChange={(e) => setDay(e.target.value)}>
          {DAY_LABELS_FULL.map((d, i) => <option value={i} key={d}>{d}</option>)}
        </select>
        <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
      </div>
      <div className="uni-popover-row">
        <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
          {DURATIONS.map((d) => <option value={d} key={d}>{fmtDuration(d)}</option>)}
        </select>
        <input type="text" placeholder="Aula (facoltativo)" value={room} onChange={(e) => setRoom(e.target.value)} />
      </div>
      <div className="uni-popover-actions">
        {initial && <button type="button" className="uni-popover-delete" onClick={() => onDelete(initial.id)}>Elimina</button>}
        <span style={{ flex: 1 }} />
        <button type="button" className="ghost" onClick={onCancel}>Annulla</button>
        <button type="submit" disabled={!subject.trim() || saving}>{saving ? "…" : "Salva"}</button>
      </div>
    </form>
  );
}

function ExamPopover({ initial, subjects, onSave, onDelete, onCancel }) {
  const [subject, setSubject] = useState(initial?.subject || "");
  const [date, setDate] = useState(initial?.date || "");
  const [time, setTime] = useState(initial?.time || "");
  const [location, setLocation] = useState(initial?.location || "");
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!subject.trim() || !date || saving) return;
    setSaving(true);
    try {
      await onSave({
        id: initial?.id || crypto.randomUUID(),
        subject: subject.trim(),
        date,
        time: time || null,
        location: location.trim() || null,
        // Preservato esplicitamente: senza, modificare data/aula da qui
        // sovrascriveva l'esame intero e cancellava la checklist di
        // preparazione già segnata.
        topics: initial?.topics || [],
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="uni-popover" onSubmit={submit}>
      <input
        type="text"
        autoFocus
        list="uni-subjects"
        placeholder="Materia dell'esame"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
      />
      <datalist id="uni-subjects">
        {subjects.map((s) => <option value={s} key={s} />)}
      </datalist>
      <div className="uni-popover-row">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} title="Orario facoltativo" />
      </div>
      <input type="text" placeholder="Aula o luogo (facoltativo)" value={location} onChange={(e) => setLocation(e.target.value)} />
      <div className="uni-popover-actions">
        {initial && <button type="button" className="uni-popover-delete" onClick={() => onDelete(initial.id)}>Elimina</button>}
        <span style={{ flex: 1 }} />
        <button type="button" className="ghost" onClick={onCancel}>Annulla</button>
        <button type="submit" disabled={!subject.trim() || !date || saving}>{saving ? "…" : "Salva"}</button>
      </div>
    </form>
  );
}

// Checklist di preparazione per un esame — argomenti/capitoli da spuntare
// mano a mano, stesso schema della checklist bagagli in CardViaggi.js.
// Non un giudizio su quanto sai davvero: solo quanti punti ti sei dato ti
// resta da ripassare, a colpo d'occhio accanto al countdown.
function ExamTopics({ exam, onToggleItem, onAddItem, onRemoveItem }) {
  const [draft, setDraft] = useState("");
  const items = exam.topics || [];
  const done = items.filter((i) => i.done).length;

  function submit(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    onAddItem(draft.trim());
    setDraft("");
  }

  return (
    <div className="uni-exam-topics" onClick={(e) => e.stopPropagation()}>
      {items.length > 0 && (
        <div className="uni-exam-topics-progress">
          <span className="uni-exam-topics-bar"><span style={{ width: `${Math.round((done / items.length) * 100)}%` }} /></span>
          <span className="uni-exam-topics-count">{done}/{items.length}</span>
        </div>
      )}
      <div className="uni-exam-topics-items">
        {items.map((item) => (
          <label className={`uni-exam-topic-item${item.done ? " done" : ""}`} key={item.id}>
            <input type="checkbox" checked={item.done} onChange={() => onToggleItem(item.id)} />
            <span>{item.text}</span>
            <button type="button" onClick={() => onRemoveItem(item.id)} aria-label={`Togli «${item.text}»`}>✕</button>
          </label>
        ))}
      </div>
      <form className="uni-exam-topics-add" onSubmit={submit}>
        <input type="text" placeholder="+ argomento da preparare" value={draft} onChange={(e) => setDraft(e.target.value)} />
      </form>
    </div>
  );
}

export default function ScreenUniversita({ active }) {
  const viewport = useViewportSize();
  const [university, setUniversity] = useState(null);
  const [loading, setLoading] = useState(true);
  // caricamento fallito: niente pagina vuota (un salvataggio da lì cancellerebbe piano, orario ed esami), solo "Riprova"
  const [erroreCarica, setErroreCarica] = useState(false);
  const [avvisoSalva, setAvvisoSalva] = useState("");
  const [editingClass, setEditingClass] = useState(null); // null | "new" | oggetto lezione
  const [importa, setImporta] = useState(false);          // il riquadro "Importa da testo" (components/ImportaPiano.js)
  const tel = useTelefono();
  const mobile = useIsMobile();
  const pc3 = haFunzione("struttura2") && mobile === false;   // il computer: elenco a sinistra, dettaglio a destra (components/Pc3.js)
  const pcU = pcJarvis();   // il computer di Jarvis: Riepilogo rifatto da capo e una parte per volta
  const [uniVista, setUniVista] = useState(() => (pcJarvis() ? "riepilogo" : "piano"));
  const [editingExam, setEditingExam] = useState(null); // null | "new" | oggetto esame
  // Senza questo, su iPhone un dito che scorre sopra il popover fa
  // scorrere anche la pagina sotto (item trovato in audit mobile).
  useBodyScrollLock(Boolean(editingClass || editingExam || importa));
  const [expandedExamId, setExpandedExamId] = useState(null);

  useEffect(() => {
    if (!active) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  function load() {
    // profile intero, non ?light=1: university non è nelle colonne
    // leggere lette ogni 90s da mezza Home — questa scheda la chiede una
    // volta sola, quando la si apre davvero.
    setErroreCarica(false);
    cachedFetch("/api/profile", { ttlMs: 5 * 60 * 1000 })
      .then((d) => {
        if (!d || typeof d !== "object" || d.error) throw new Error("risposta non valida");
        setUniversity({ ...EMPTY_UNIVERSITY, ...(d.profile?.university || {}) });
      })
      .catch(() => { setUniversity(null); setErroreCarica(true); })
      .finally(() => setLoading(false));
  }

  // rilettura senza cache (dopo l'import del piano: lo scrive il server, questa schermata non lo sa)
  function ricaricaFresca() {
    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.profile) setUniversity({ ...EMPTY_UNIVERSITY, ...(d.profile.university || {}) }); })
      .catch(() => {});
  }

  // `aggiorna` (facoltativo): rifà la modifica sulla copia appena riletta dal server, così una spunta data da un altro
  // dispositivo nel frattempo non si perde (le spunte del piano di studio la usano).
  // `next` può essere anche una FUNZIONE (u) => nuova Università: allora la stessa modifica si rifà sopra la copia appena riletta.
  // Serve per gli elenchi (esami, orario, carte del ripasso): riscriverli interi dalla copia di questa schermata cancellava ciò che
  // era cambiato intanto altrove (un argomento spuntato dal telefono, una carta ripassata).
  async function persist(next, aggiorna = null) {
    if (typeof next === "function") { const cambia = next; next = cambia(university); aggiorna = cambia; }
    const previous = university;
    setUniversity(next);
    setAvvisoSalva("");
    try {
      // In fila (lib/scrittureInFila.js): con due spunte veloci la seconda rilegge DOPO che la prima ha scritto, e alla fine tutte
      // e due ricevono la copia finale (lo schermo non torna indietro a metà).
      const merged = await inFila("profilo:university", async () => {
      // Nello stesso campo del profilo vivono anche l'arredo della casa e le missioni, scritti da altre
      // parti: si rileggono adesso e si conservano, per non cancellarli con una copia vecchia.
      let latest = null;
      try {
        const pr = await fetch("/api/profile", { cache: "no-store" });
        if (pr.ok) {
          const body = await pr.json();
          if (body?.profile) latest = body.profile.university || {};
        }
      } catch {}
      if (aggiorna && !latest) throw new Error("piano non riletto");
      // si scrivono solo le parti cambiate, sopra la copia appena riletta (lib/universitaSalva.js): salvare un esame dal computer
      // non cancella più le spunte date intanto dal telefono, né l'arredo della casa o le missioni scritti da altre parti
      const merged = aggiorna ? aggiorna({ ...EMPTY_UNIVERSITY, ...latest }) : suCopiaFresca(previous, next, latest ? { ...EMPTY_UNIVERSITY, ...latest } : null);
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ university: merged }),
      });
      // fetch non lancia su un 4xx/5xx: senza questo controllo, un
      // salvataggio rifiutato dal server restava comunque "fatto" in
      // locale (e notifyCapture svuotava la cache condivisa come se lo
      // fosse davvero), senza nessun avviso né rollback.
      if (!res.ok) throw new Error("fallito");
      return merged;
      });
      setUniversity(merged);   // la schermata mostra la copia fresca (con le modifiche fatte altrove)
      notifyCapture();
      return true;
    } catch (e) {
      setUniversity(previous);
      // un errore scritto apposta da `aggiorna` (es. "la voce non c'è più") si mostra com'è; gli altri sono la connessione
      setAvvisoSalva(e?.perUtente ? `Non salvato: ${e.message}` : "Non salvato: controlla la connessione e riprova.");
      return false;
    }
  }

  async function saveClass({ color, ...cls }) {
    // Il colore è per materia, non per singola lezione — due orari della
    // stessa materia in giorni diversi restano dello stesso colore.
    const ok = await persist((u) => ({
      ...u,
      schedule: (u.schedule || []).some((c) => c.id === cls.id) ? u.schedule.map((c) => (c.id === cls.id ? cls : c)) : [...(u.schedule || []), cls],
      subjectColors: color ? { ...u.subjectColors, [cls.subject]: color } : u.subjectColors,
    }));
    if (ok) setEditingClass(null);
  }
  async function deleteClass(id) {
    const ok = await persist((u) => ({ ...u, schedule: (u.schedule || []).filter((c) => c.id !== id) }));
    if (ok) setEditingClass(null);
  }
  async function saveExam(exam) {
    const ok = await persist((u) => {
      // gli argomenti non si cambiano in questo riquadro: restano quelli appena riletti (aggiunti o spuntati intanto altrove)
      const lista = u.exams || [];
      const exams = lista.some((e) => e.id === exam.id) ? lista.map((e) => (e.id === exam.id ? { ...e, ...exam, topics: e.topics || [] } : e)) : [...lista, exam];
      return { ...u, exams: [...exams].sort((a, b) => a.date.localeCompare(b.date)) };
    });
    if (ok) setEditingExam(null);
  }
  async function deleteExam(id) {
    const ok = await persist((u) => ({ ...u, exams: (u.exams || []).filter((e) => e.id !== id) }));
    if (ok) setEditingExam(null);
  }
  function addExamTopic(examId, text) {
    const topic = { id: crypto.randomUUID(), text, done: false };
    persist((u) => ({ ...u, exams: (u.exams || []).map((e) => (e.id === examId ? { ...e, topics: [...(e.topics || []), topic] } : e)) }));
  }
  function toggleExamTopic(examId, topicId) {
    // il valore voluto si decide qui (quello che vedi, girato), non sulla copia fresca: due tocchi da due posti non si annullano
    const ora = (university.exams || []).find((e) => e.id === examId)?.topics?.find((t) => t.id === topicId)?.done;
    persist((u) => ({ ...u, exams: (u.exams || []).map((e) => (e.id === examId ? { ...e, topics: (e.topics || []).map((t) => (t.id === topicId ? { ...t, done: !ora } : t)) } : e)) }));
  }
  function removeExamTopic(examId, topicId) {
    persist((u) => ({ ...u, exams: (u.exams || []).map((e) => (e.id === examId ? { ...e, topics: (e.topics || []).filter((t) => t.id !== topicId) } : e)) }));
  }
  function saveRange(field, value) {
    persist({ ...university, [field]: value || null });
  }

  if (erroreCarica) {
    return (
      <section id="screen-universita" className={`screen${active ? " active" : ""}`}>
        <TitoloGrande>Università</TitoloGrande>
        <header className="corpo-testa"><h1 className="home-frase">{" "}</h1></header>
        <div className="grid">
          <div className="card c12" role="alert">
            <span className="dim">Non riesco a caricare Università. I tuoi dati sono al sicuro: riprova tra poco.</span>{" "}
            <button type="button" className="uni-add-btn" onClick={() => { setLoading(true); load(); }}>Riprova</button>
          </div>
        </div>
      </section>
    );
  }

  if (loading || !university) {
    return (
      <section id="screen-universita" className={`screen${active ? " active" : ""}`}>
        <TitoloGrande>Università</TitoloGrande>
        <header className="corpo-testa"><h1 className="home-frase">{" "}</h1></header>
        <div className="grid">
          <div className="card c12"><span className="dim">Carico…</span></div>
        </div>
      </section>
    );
  }

  const subjects = [...new Set(university.schedule.map((c) => c.subject))];
  const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => d < 5 || university.schedule.some((c) => c.day === d));
  const todayKey = getTodayKey();
  const todayDay = (new Date(`${todayKey}T12:00:00`).getDay() + 6) % 7; // JS: 0=dom..6=sab → 0=lun..6=dom
  const frase = fraseUni({ esami: university.exams, oggi: todayKey, lezioniOggi: orarioInCorso(university, todayKey).filter((c) => c.day === todayDay), ora: new Date().toTimeString().slice(0, 5), haOrario: university.schedule.length > 0 });

  const starts = university.schedule.map((c) => timeToMinutes(c.start)).filter(Number.isFinite);
  const ends = university.schedule.map((c) => timeToMinutes(c.end)).filter(Number.isFinite);
  const gridStart = Math.floor((Math.min(480, ...starts) - GRID_MARGIN_MIN) / 60) * 60;
  const gridEnd = Math.ceil((Math.max(1080, ...ends) + GRID_MARGIN_MIN) / 60) * 60;
  const gridHours = (gridEnd - gridStart) / 60;
  const pxPerHour = viewport && viewport.w > 900
    ? Math.max(40, Math.min(PX_PER_HOUR, Math.floor((viewport.h - DESKTOP_CHROME_PX) / gridHours)))
    : PX_PER_HOUR;
  const gridHeight = gridHours * pxPerHour;
  const hourMarks = [];
  for (let m = gridStart; m <= gridEnd; m += 60) hourMarks.push(m);

  const today = new Date();
  const upcomingExams = university.exams.filter((e) => new Date(`${e.date}T00:00:00`) >= new Date(today.getFullYear(), today.getMonth(), today.getDate()));

  const nasc = (v) => (tel || pc3 || pcU) && uniVista !== v;   // sul telefono e sul computer una sola parte per volta

  return (
    <section id="screen-universita" className={`screen${active ? " active" : ""}`}>
      <TitoloGrande>Università</TitoloGrande>
      <Pc3 attivo={pc3} indice={pc3 && (
        <>
          <p className="pc3-frase">{frase}</p>
          <div className="corpo-righe" role="list" aria-label="Le parti dell'Università">
            {[["piano", "Piano di studio", "#3b6fd6"], ["esami", "Esami", "#d9541e"], ["orario", "Orario", "#8a5cd1"], ["studio", "Ripasso", "#248a3d"]].map(([id, nome, colore]) => (
              <button key={id} type="button" role="listitem" className={`corpo-riga${uniVista === id ? " scelta" : ""}`} onClick={() => setUniVista(id)}>
                <span className="corpo-riga-icona" style={{ background: colore }} aria-hidden="true"><IconCap /></span>
                <span className="corpo-riga-testo"><b>{nome}</b></span>
                <span className="corpo-riga-freccia" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
          <div className="corpo-righe" role="list">
            <button type="button" role="listitem" className="corpo-riga" onClick={() => window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: "review" }))}>
              <span className="corpo-riga-icona" style={{ background: "#8944ab" }} aria-hidden="true"><IconClipboardCheck /></span>
              <span className="corpo-riga-testo"><b>Review della settimana</b></span>
              <span className="corpo-riga-freccia" aria-hidden="true">›</span>
            </button>
          </div>
        </>
      )}>
      {!pc3 && !pcU && <header className="corpo-testa"><h1 className="home-frase">{frase}</h1></header>}
      {pcU && (
        <>
          <div className="corpo-linguette" role="tablist" aria-label="Parti dell'Università">
            {[["riepilogo", "Riepilogo"], ["esami", "Esami"], ["piano", "Piano"], ["orario", "Orario"], ["studio", "Studio"]].map(([id, nome]) => (
              <button key={id} type="button" role="tab" aria-selected={uniVista === id} className={uniVista === id ? "on" : ""} onClick={() => setUniVista(id)}>{nome}</button>
            ))}
          </div>
          {uniVista === "riepilogo" && <RiepilogoUni university={university} vai={setUniVista} />}
        </>
      )}
      {/* (6 dic 2026, la barra Oggi · Task · Uni · Soldi · Vita) la revisione della settimana si apre da qui (e da Task) */}
      {haFunzione("struttura2") && !pc3 && (
        <div className="corpo-righe uni-review-riga" role="list">
          <button type="button" role="listitem" className="corpo-riga" onClick={() => window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: "review" }))}>
            <span className="corpo-riga-icona" style={{ background: "#8944ab" }} aria-hidden="true"><IconClipboardCheck /></span>
            <span className="corpo-riga-testo"><b>Review della settimana</b></span>
            <span className="corpo-riga-freccia" aria-hidden="true">›</span>
          </button>
        </div>
      )}
      {avvisoSalva && <div className="uni-avviso" role="alert">{avvisoSalva} <button type="button" className="ps-ghost" onClick={() => setAvvisoSalva("")}>ok</button></div>}
      {/* uni-schede, non uni-grid: quella è la griglia dell'orario, che sotto i 640 px si nasconde (e si portava via l'intera pagina) */}
      {tel && !pc3 && (
        <div className="uni-linguette" role="tablist" aria-label="Parti dell'Università">
          {[["piano", "Piano"], ["esami", "Esami"], ["orario", "Orario"], ["studio", "Ripasso"]].map(([id, nome]) => (
            <button key={id} type="button" role="tab" aria-selected={uniVista === id} className={uniVista === id ? "on" : ""} onClick={() => setUniVista(id)}>{nome}</button>
          ))}
        </div>
      )}
      <div className="grid uni-schede">
        <div className="card c12" id="card-uni-esami" hidden={nasc("esami")}>
          <div className="card-head">
            <h3 className="card-title">Esami</h3>
            <button type="button" className="uni-add-btn" onClick={() => setEditingExam("new")}>+ esame</button>
          </div>
          {upcomingExams.length === 0 ? (
            <span className="dim" style={{ fontSize: "12.5px" }}>Nessun esame in programma</span>
          ) : (
            <>
              {settimaneDiFuoco(upcomingExams, todayKey).map((f) => (
                <div className="uni-fuoco" key={f.dal} role="status">
                  <b>🔥 Settimana di fuoco · {f.traGiorni === 0 ? "inizia oggi" : f.traGiorni === 1 ? "inizia domani" : `tra ${f.traGiorni} giorni`} ({fmtDate(f.dal)}{f.al !== f.dal ? ` – ${fmtDate(f.al)}` : ""})</b>
                  <span>{f.etichetta} — conviene partire in anticipo.</span>
                </div>
              ))}
              <div className="uni-esami">
              {upcomingExams.map((e) => {
                const topics = e.topics || [];
                const topicsDone = topics.filter((t) => t.done).length;
                const expanded = expandedExamId === e.id;
                const g = giorniA(e.date, todayKey);
                return (
                  <div className={`uni-esame${expanded ? " aperto" : ""}`} key={e.id} style={{ "--bar-color": `var(${subjectColorVar(e.subject, subjects, university.subjectColors)})` }}>
                    <div className="uni-esame-testa" role="button" tabIndex={0} onClick={() => setEditingExam(e)} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); setEditingExam(e); } }}>
                      <span className="uni-esame-giorni">{g <= 0 ? "Oggi" : g === 1 ? "Domani" : <>{g}<small> giorni</small></>}</span>
                      <span className="uni-esame-materia"><i />{e.subject}</span>
                      <span className="uni-esame-quando">{fmtDate(e.date)}{e.time ? ` · ${e.time}` : ""}</span>
                      {e.location && <span className="uni-esame-quando"><Ico name="pin" emoji="📍" /> {e.location}</span>}
                    </div>
                    <button
                      type="button"
                      className="uni-esame-prep"
                      onClick={() => setExpandedExamId(expanded ? null : e.id)}
                      aria-expanded={expanded}
                    >
                      {topics.length > 0 ? (
                        <>
                          <span className="uni-esame-barra"><i style={{ width: `${(topicsDone / topics.length) * 100}%` }} /></span>
                          <span>{topicsDone} di {topics.length} argomenti</span>
                        </>
                      ) : <span>Prepara gli argomenti</span>}
                      <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                    </button>
                    {expanded && (
                      <ExamTopics
                        exam={e}
                        onToggleItem={(topicId) => toggleExamTopic(e.id, topicId)}
                        onAddItem={(text) => addExamTopic(e.id, text)}
                        onRemoveItem={(topicId) => removeExamTopic(e.id, topicId)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            </>
          )}
        </div>

        <div className="card c12" id="card-uni-orario" hidden={nasc("orario")}>
          <div className="card-head uni-head">
            <h3 className="card-title">Orario settimanale</h3>
            <div className="uni-range">
              <label>
                dal
                <input type="date" value={university.scheduleFrom || ""} onChange={(e) => saveRange("scheduleFrom", e.target.value)} />
              </label>
              <label>
                al
                <input type="date" value={university.scheduleTo || ""} onChange={(e) => saveRange("scheduleTo", e.target.value)} />
              </label>
            </div>
            <button type="button" className="uni-add-btn" onClick={() => setEditingClass("new")}>+ materia</button>
            <button type="button" className="uni-add-btn" onClick={() => setImporta(true)}>importa</button>
          </div>
          {university.schedule.length === 0 ? (
            <span className="dim" style={{ fontSize: "12.5px" }}>Nessuna lezione ancora — tocca "+ materia" per aggiungerne una</span>
          ) : (
            <>
            <div className="uni-agenda">
              {days.map((d) => {
                const items = university.schedule.filter((c) => c.day === d).slice().sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
                return (
                  <div className={`uni-agenda-day${d === todayDay ? " today" : ""}`} key={d}>
                    <div className="uni-agenda-dayname">{DAY_LABELS_FULL[d]}{d === todayDay ? " · oggi" : ""}</div>
                    {items.length === 0 ? (
                      <div className="uni-agenda-empty">Nessuna lezione</div>
                    ) : (
                      items.map((c, i) => {
                        // Tra una lezione e la successiva, da mezz'ora in su: "libero".
                        const prev = items[i - 1];
                        const gap = prev ? timeToMinutes(c.start) - timeToMinutes(prev.end) : 0;
                        const gapLabel = gap >= 30 ? `${Math.floor(gap / 60) > 0 ? `${Math.floor(gap / 60)} h ` : ""}${gap % 60 > 0 ? `${gap % 60} min` : ""}`.trim() : null;
                        return (
                          <div key={c.id}>
                            {gapLabel && (
                              <div className="uni-agenda-free">
                                <span className="uni-agenda-time">{prev.end}–{c.start}</span>
                                <span>Libero · {gapLabel}</span>
                              </div>
                            )}
                            <button
                              type="button"
                              className="uni-agenda-row"
                              style={{ "--bar-color": `var(${subjectColorVar(c.subject, subjects, university.subjectColors)})` }}
                              onClick={() => setEditingClass(c)}
                            >
                              <span className="uni-agenda-time">{c.start}–{c.end}</span>
                              <span className="uni-agenda-subject">{c.subject}</span>
                              {c.room && <span className="uni-agenda-room"><Ico name="pin" emoji="📍" /> aula {c.room}</span>}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
            <div className="uni-grid" style={{ "--uni-day-count": days.length }}>
              <div className="uni-grid-corner" />
              {days.map((d) => <div className={`uni-grid-daylabel${d === todayDay ? " today" : ""}`} key={d}>{DAY_LABELS[d]}</div>)}
              <div className="uni-grid-hours" style={{ height: gridHeight }}>
                {hourMarks.map((m) => (
                  <span className="uni-grid-hour-label" key={m} style={{ top: ((m - gridStart) / 60) * pxPerHour }}>
                    {String(Math.floor(m / 60)).padStart(2, "0")}:00
                  </span>
                ))}
              </div>
              {days.map((d) => (
                <div
                  className={`uni-grid-day${d === todayDay ? " today" : ""}`}
                  key={d}
                  style={{
                    height: gridHeight,
                    backgroundSize: `100% ${pxPerHour}px`,
                  }}
                >
                  {university.schedule.filter((c) => c.day === d).map((c) => {
                    const top = ((timeToMinutes(c.start) - gridStart) / 60) * pxPerHour;
                    const height = ((timeToMinutes(c.end) - timeToMinutes(c.start)) / 60) * pxPerHour;
                    return (
                      <button
                        type="button"
                        className="uni-grid-block"
                        key={c.id}
                        style={{ top, height, "--bar-color": `var(${subjectColorVar(c.subject, subjects, university.subjectColors)})` }}
                        onClick={() => setEditingClass(c)}
                        title={`${c.subject} · ${c.start}–${c.end}${c.room ? " · " + c.room : ""}`}
                      >
                        <span className="uni-grid-block-subject">{c.subject}</span>
                        {c.room && <span className="uni-grid-block-room"><Ico name="pin" emoji="📍" /> {c.room}</span>}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            </>
          )}
        </div>

        <div className="uni-parte" hidden={nasc("piano")}>
          <CardFocusRapido />
          <PianoStudioCard university={university} persist={persist} subjects={subjects} colorOf={(subject) => subjectColorVar(subject, subjects, university.subjectColors)} />
        </div>
        <div className="uni-parte" hidden={nasc("studio")}>
          <InterrogazioneCard university={university} persist={persist} subjects={subjects} />
          <CardLezioneAudio university={university} persist={persist} subjects={subjects} />
          <AppuntiCard university={university} persist={persist} subjects={subjects} />
          <RipassoCard university={university} persist={persist} subjects={subjects} />
          <CardLaboratorioFisica />
        </div>
      </div>
      </Pc3>
      {editingClass && (
        <div className="uni-popover-backdrop" onClick={() => setEditingClass(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <ClassPopover
              initial={editingClass === "new" ? null : editingClass}
              subjects={subjects}
              subjectColors={university.subjectColors}
              onSave={saveClass}
              onDelete={deleteClass}
              onCancel={() => setEditingClass(null)}
            />
          </div>
        </div>
      )}
      {importa && (
        <div className="uni-popover-backdrop" onClick={() => setImporta(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            {/* dopo il salvataggio si rilegge l'Università dal server (orario ed esami nuovi) */}
            <ImportaPiano onChiudi={() => setImporta(false)} onFatto={ricaricaFresca} />
          </div>
        </div>
      )}
      {editingExam && (
        <div className="uni-popover-backdrop" onClick={() => setEditingExam(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <ExamPopover
              initial={editingExam === "new" ? null : editingExam}
              subjects={subjects}
              onSave={saveExam}
              onDelete={deleteExam}
              onCancel={() => setEditingExam(null)}
            />
          </div>
        </div>
      )}
    </section>
  );
}

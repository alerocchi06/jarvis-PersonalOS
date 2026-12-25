"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useAutoRefresh, notifyCapture, notifyTasksDue } from "@/lib/useAutoRefresh";
import { bloccaTocchi } from "@/lib/toccoFantasma";
import { celebrate } from "@/lib/celebrate";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey, getDateKey } from "@/lib/date";
import { fraseTask } from "@/lib/taskFrase";
import { buildWhatsAppUrl } from "@/lib/booking";
import { fraseContatto } from "@/lib/messaggiMac";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import Ico from "./Ico";
import { FASCE, PERIODI, DRAG_THRESHOLD_PX, EDGE_SCROLL_ZONE_PX, EDGE_SCROLL_MAX_SPEED, VIEW_STORAGE_KEY, scrollTabIntoView, fmtClock, groupByPerson, lastActivityByPerson, fmtSilence, checklistItems, dependsOnFrom, noteWithDependsOn, timeInfoFrom, noteWithTimeInfo, daysUntilBirthday, birthdayLabel, groupByProject } from "@/lib/crmHelpers";
import { TaskCard, FocusMinutes, PersonField } from "./crmParts";
import { avvisaNonSalvato } from "@/lib/avviso";
import TitoloGrande from "./TitoloGrande";
import TaskRiquadri, { RIQUADRI } from "./TaskRiquadri";
import { useIsMobile } from "@/lib/useIsMobile";
import { IconUser, IconFolder, IconCalendar, IconLink, IconClipboardCheck } from "./icons";
import { haFunzione, pcJarvis } from "@/lib/app";

// Sotto-viste e pannelli pesanti di Task caricati a richiesta per velocizzare l'apertura su iPhone.
const RimandaScelta = dynamic(() => import("./RimandaScelta"), { ssr: false });
const CardListeCondivise = dynamic(() => import("./CardListeCondivise"), { ssr: false });
const CardPrestiti = dynamic(() => import("./CardPrestiti"), { ssr: false });
const CardPattiPersi = dynamic(() => import("./CardPattiPersi"), { ssr: false });
const TaskPannello = dynamic(() => import("./TaskPannello"), { ssr: false });
const TaskVistaPersone = dynamic(() => import("./TaskVistaPersone"), { ssr: false });
const Pc3 = dynamic(() => import("./Pc3"), { ssr: false });

export default function ScreenCRM({ active, focusTaskId, focusPerson }) {
  const [tasks, setTasks] = useState([]);
  const [tasksFetched, setTasksFetched] = useState(false);
  const [erroreTask, setErroreTask] = useState(false);
  const [view, setView] = useState("kanban");
  const [viewLoaded, setViewLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [rimanda, setRimanda] = useState(null);
  // nuova struttura (5 dic 2026, uguale al prototipo): Task a pagine come Promemoria. null = la pagina principale (riquadri, grafico,
  // le mie liste); "oggi" | "programmati" | "ritardo" = un elenco con i cerchi da spuntare; "tutti" | "persone" | "progetti" | "periodo" =
  // le viste complete di prima (Urgenza, Persona, Progetto, Periodo); "condivise" = le liste condivise. Ritoccare Task riporta all'inizio.
  const s2 = haFunzione("struttura2");
  const [pagina, setPagina] = useState(null);
  const mobile = useIsMobile();
  const pc3 = s2 && mobile === false;   // il computer: elenco a sinistra, dettaglio a destra (components/Pc3.js)
  useEffect(() => {
    if (!s2) return undefined;
    const ritocca = (e) => { if (e.detail === "crm") setPagina(null); };
    window.addEventListener("jarvis:ritocca", ritocca);
    return () => window.removeEventListener("jarvis:ritocca", ritocca);
  }, [s2]);   // il task di cui si sceglie il giorno (components/RimandaScelta.js)
  const [form, setForm] = useState(null);
  // Cronometro del pannello (item 35) — solo mentre lo tieni aperto, non
  // sopravvive a una ricarica: uno strumento leggero per capire se le tue
  // stime sono realistiche, non un tracker di presenza serio.
  const [timerStartedAt, setTimerStartedAt] = useState(null);
  const [timerTick, setTimerTick] = useState(0);
  useEffect(() => {
    if (!timerStartedAt) return undefined;
    const id = setInterval(() => setTimerTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [timerStartedAt]);
  function handleTimerStop() {
    if (!timerStartedAt) return;
    const minutes = Math.max(1, Math.round((Date.now() - timerStartedAt) / 60000));
    setTimerStartedAt(null);
    const prevInfo = timeInfoFrom(form?.note) || { estimate: 0, actual: 0 };
    const note = noteWithTimeInfo(form?.note, { estimate: prevInfo.estimate, actual: prevInfo.actual + minutes });
    saveForm({ note });
  }
  const [searchInput, setSearchInput] = useState("");
  const [searchResultIds, setSearchResultIds] = useState(null);
  const [searching, setSearching] = useState(false);
  const [tagFocused, setTagFocused] = useState(false);
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [focusSeconds, setFocusSeconds] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusImmersive, setFocusImmersive] = useState(false);
  // Coda seriale per le scritture del pannello dettaglio (item trovato in
  // audit): saveForm parte in modo indipendente da ogni campo (onBlur di
  // Titolo/Nota/..., onChange di Fascia/Tag/...) — due PATCH ravvicinate
  // leggono lo stesso stato server-side (updateState non ha un lock) e
  // l'ultima a scrivere sovrascrive tutta la riga, compreso il campo che
  // l'altra aveva appena cambiato. In coda, la seconda richiesta parte solo
  // dopo che la prima ha già ricevuto risposta (quindi il server ha già
  // scritto), stesso principio della coda già usata in CardAbitudini.js.
  const saveQueueRef = useRef(Promise.resolve());
  const panelRef = useRef(null);
  const sheetDragRef = useRef(null);
  const [highlightedPerson, setHighlightedPerson] = useState(null);
  const [people, setPeople] = useState([]);
  // Conversione in appuntamento — a scomparsa, non un campo del task: la
  // data non fa parte dello schema task (Parte 5.7, niente scadenze qui),
  // si chiede solo nel momento in cui serve davvero.
  const [schedulingAppointment, setSchedulingAppointment] = useState(false);
  const [appointmentDate, setAppointmentDate] = useState("");
  const [appointmentTime, setAppointmentTime] = useState("");
  const [convertingToAppointment, setConvertingToAppointment] = useState(false);
  // Trascinamento via Pointer Events invece del drag-and-drop nativo
  // dell'HTML (draggable/onDragStart/onDrop): quello non risponde al
  // dito su telefono (segnalato dall'utente) — i Pointer Events invece
  // sono lo stesso codice per mouse e tocco, un solo percorso da
  // mantenere. Il ghost e le evidenziazioni vivono nel DOM direttamente
  // (via ref, non stato React) per restare fluidi a ogni movimento del
  // dito; React interviene solo al rilascio, con reorderInto.
  const dragRef = useRef(null);
  const focusIntervalRef = useRef(null);
  // Un selectedId non ancora trovato in "tasks" (vedi i due effetti sotto
  // che gestiscono form/timer) — es. un collegamento diretto arrivato
  // prima del primo caricamento.
  const pendingSelectRef = useRef(null);

  useAutoRefresh(refreshTasks, 90000, active);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === "kanban" || saved === "persona" || saved === "periodo" || saved === "progetto") setView(saved);
    } catch {}
    setViewLoaded(true);
  }, []);

  useEffect(() => {
    cachedFetch("/api/people").then(setPeople).catch(() => {});
  }, []);

  async function saveBirthday(name, birthday) {
    const res = await fetch("/api/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, birthday }),
    }).catch(() => null);
    if (res?.ok) setPeople(await res.json());
    else avvisaNonSalvato("il compleanno");
  }

  async function savePhone(name, phone) {
    const res = await fetch("/api/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone }),
    }).catch(() => null);
    if (res?.ok) setPeople(await res.json());
    else avvisaNonSalvato("il numero di telefono");
  }

  useEffect(() => {
    // Non scrivere finché non abbiamo letto il valore salvato: altrimenti
    // il valore predefinito di questo render può sovrascrivere quello
    // salvato prima ancora che venga applicato.
    if (!viewLoaded) return;
    try { localStorage.setItem(VIEW_STORAGE_KEY, view); } catch {}
  }, [view, viewLoaded]);

  useEffect(() => {
    if (focusTaskId) setSelectedId(focusTaskId);
  }, [focusTaskId]);

  // Arrivo da un collegamento in Memoria — il tempo di rendere visibile
  // quale gruppo ha risposto alla richiesta, poi svanisce da solo.
  useEffect(() => {
    if (!focusPerson?.name) return;
    setView("persona");
    setHighlightedPerson(focusPerson.name);
    const t = setTimeout(() => setHighlightedPerson(null), 2500);
    return () => clearTimeout(t);
  }, [focusPerson]);

  useEffect(() => {
    // il cronometro è del task aperto: cambiando task si ferma, o i minuti finivano su quello sbagliato
    setTimerStartedAt(null);
    const task = tasks.find((t) => t.id === selectedId);
    if (task) {
      pendingSelectRef.current = null;
      setForm({ ...task, tagsText: (task.tags || []).join(", ") });
      // Timer di focus per-sessione, non salvato — cambiare task lo azzera.
      setFocusRunning(false);
      setFocusMinutes(25);
      setFocusSeconds(25 * 60);
      setSchedulingAppointment(false);
      setAppointmentDate("");
      setAppointmentTime("");
    } else if (selectedId == null) {
      pendingSelectRef.current = null;
      setForm(null);
    } else {
      // Un collegamento diretto (focusTaskId) può arrivare prima che
      // "tasks" abbia finito il primo caricamento — non c'è ancora nulla
      // da mostrare, ma non è detto sia sbagliato: l'effetto qui sotto
      // riprova appena "tasks" si aggiorna, senza toccare form/timer ad
      // ogni giro di polling come farebbe mettere "tasks" qui in mezzo.
      pendingSelectRef.current = selectedId;
      setForm(null);
    }
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Riprova solo se c'era una selezione in sospeso non ancora trovata in
  // "tasks" — non ad ogni refresh generico (il polling ogni 20s altrimenti
  // azzererebbe il timer di focus e sovrascriverebbe modifiche non ancora
  // salvate nel pannello già aperto).
  useEffect(() => {
    if (!pendingSelectRef.current) return;
    const task = tasks.find((t) => t.id === pendingSelectRef.current);
    if (!task) return;
    pendingSelectRef.current = null;
    setForm({ ...task, tagsText: (task.tags || []).join(", ") });
    setFocusRunning(false);
    setFocusMinutes(25);
    setFocusSeconds(25 * 60);
  }, [tasks]);

  useEffect(() => {
    if (!focusRunning) return;
    focusIntervalRef.current = setInterval(() => {
      setFocusSeconds((s) => {
        if (s <= 1) {
          setFocusRunning(false);
          // Sessione di focus finita: una festa piccola, come per la
          // striscia in Home.
          celebrate();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(focusIntervalRef.current);
  }, [focusRunning]);

  // Cambia la durata solo a timer fermo — modificarla a metà conto alla
  // rovescia ricomincerebbe da capo senza preavviso, confuso mentre stai
  // lavorando. Da 1 a 180 minuti, oltre non ha senso per una sessione sola.
  function setFocusDuration(minutes) {
    const clamped = Math.max(1, Math.min(180, Math.round(minutes) || 1));
    setFocusMinutes(clamped);
    setFocusSeconds(clamped * 60);
  }

  useEffect(() => {
    function onKey(e) {
      if (e.key !== "Escape") return;
      document.activeElement?.blur?.(); // prima salva il campo che si stava scrivendo
      setSelectedId(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  async function refreshTasks() {
    let data = await cachedFetch("/api/tasks").catch(() => null);
    if (!Array.isArray(data)) { setErroreTask(true); return; }
    setErroreTask(false);
    // i task appena fatti con "Annulla" ancora a schermo restano fatti qui, anche se il server non lo sa ancora
    const attesa = inAttesaRef.current;
    const eliminando = eliminandoRef.current;
    if (eliminando.size) data = data.filter((t) => !eliminando.has(t.id));
    setTasks(attesa.size ? data.map((t) => (attesa.has(t.id) ? { ...t, completedAt: attesa.get(t.id) } : t)) : data);
    setTasksFetched(true);
  }

  const activeTasks = tasks.filter((t) => !t.completedAt);
  // Conta anche i ritardi, indipendentemente dal filtro di ricerca o dalla vista.
  const urgenti = activeTasks.filter((t) => t.fascia === "oggi" || t.fascia === "in-ritardo");
  useEffect(() => {
    if (active && tasksFetched) notifyTasksDue(urgenti.length, "crm");
  }, [active, tasksFetched, urgenti.length]);
  const visibleTasks = searchResultIds ? activeTasks.filter((t) => searchResultIds.includes(t.id)) : activeTasks;
  const selectedTask = tasks.find((t) => t.id === selectedId) || null;
  // La frase in cima: cosa viene per primo oggi e quante ne hai chiuse (le colonne già contano il resto).
  const tasksLoaded = tasks.length > 0 || tasksFetched;
  const frase = fraseTask({
    oggi: urgenti.slice().sort((a, b) => a.position - b.position).map((t) => t.title),
    chiusiOggi: tasks.filter((t) => t.completedAt && getDateKey(new Date(t.completedAt)) === getTodayKey()).length,
    aperti: activeTasks.length,
  });
  // Senza questo, su iPhone un dito che scorre sopra il pannello fa
  // scorrere anche la pagina sotto (item trovato in audit mobile).
  useBodyScrollLock(Boolean(selectedTask && form));

  // "In ritardo" non ha una colonna sua: un task rimandato a un giorno passato (lib/rimanda.js) o arrivato in ritardo da un Jarvis
  // collegato sta in cima a "Oggi" (dic 2026: prima spariva dalla pagina Task, trovato provandolo nell'ambiente di prova).
  const stessaColonna = (t, fasciaId) => t.fascia === fasciaId || (fasciaId === "oggi" && t.fascia === "in-ritardo");
  function itemsFor(fasciaId) {
    return visibleTasks.filter((t) => stessaColonna(t, fasciaId)).sort((a, b) => (a.fascia === "in-ritardo") === (b.fascia === "in-ritardo") ? a.position - b.position : a.fascia === "in-ritardo" ? -1 : 1);
  }

  async function persistReorder(fascia, orderedIds, previousTasks) {
    const res = await fetch("/api/tasks/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fascia, orderedIds }),
    }).catch(() => null);
    if (!res?.ok) { setTasks(previousTasks); avvisaNonSalvato("il nuovo ordine dei task"); return; }
    notifyCapture();
  }

  function reorderInto(fasciaId, draggedId, beforeTaskId) {
    if (!draggedId) return;
    let toPersist = null;
    setTasks((prev) => {
      const dragged = prev.find((t) => t.id === draggedId);
      if (!dragged) return prev;

      const columnItems = prev
        .filter((t) => stessaColonna(t, fasciaId) && !t.completedAt && t.id !== draggedId)
        .sort((a, b) => a.position - b.position);

      let insertAt = columnItems.length;
      if (beforeTaskId) {
        const idx = columnItems.findIndex((t) => t.id === beforeTaskId);
        if (idx !== -1) insertAt = idx;
      }
      columnItems.splice(insertAt, 0, { ...dragged, fascia: fasciaId });
      const repositioned = columnItems.map((t, i) => ({ ...t, position: i }));
      toPersist = { ids: repositioned.map((t) => t.id), snapshot: prev };

      const byId = new Map(repositioned.map((t) => [t.id, t]));
      return prev.map((t) => byId.get(t.id) || t);
    });
    if (toPersist) persistReorder(fasciaId, toPersist.ids, toPersist.snapshot);
  }

  // Pulizia sicura se il componente viene smontato a metà trascinamento (es. cambio orientamento/finestra)
  useEffect(() => {
    return () => {
      const d = dragRef.current;
      if (!d) return;
      if (d.rafId) cancelAnimationFrame(d.rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      d.ghost?.remove();
      clearDragHighlights();
      dragRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function clearDragHighlights() {
    document.querySelectorAll(".kanban-cards.drag-over").forEach((el) => el.classList.remove("drag-over"));
    document.querySelectorAll(".crm-card.drag-over-before").forEach((el) => el.classList.remove("drag-over-before"));
  }

  function handleCardPointerDown(e, task) {
    // Solo il tasto sinistro per il mouse — un dito o una penna non hanno
    // questa distinzione, "button" è già 0 per loro.
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const cardEl = e.currentTarget;
    // Su telefono, senza questo il sistema può interpretare la pressione
    // prolungata come "seleziona testo" (il menu Copia/Cerca di iOS) prima
    // ancora che il nostro trascinamento parta — è la causa più probabile
    // di "seleziona invece di trascinare": accade solo con un vero dito,
    // per questo non si vedeva testando con eventi simulati da script.
    e.preventDefault();
    try {
      cardEl.setPointerCapture(e.pointerId);
    } catch {
      // Se il puntatore non è più valido non c'è nulla da catturare —
      // il trascinamento semplicemente non partirà.
    }
    const rect = cardEl.getBoundingClientRect();
    const ghost = cardEl.cloneNode(true);
    ghost.className = `${cardEl.className} crm-card-ghost`;
    Object.assign(ghost.style, {
      position: "fixed",
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
    });
    document.body.appendChild(ghost);

    dragRef.current = {
      id: task.id,
      pointerType: e.pointerType,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      scrollSpeedX: 0,
      scrollSpeedY: 0,
      rafId: null,
      sourceEl: cardEl,
      ghost,
      fasciaId: null,
      overTaskId: null,
      pointerId: e.pointerId,
    };
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    dragRef.current.rafId = requestAnimationFrame(autoScrollTick);
  }

  // Ghost e evidenziazioni della colonna/carta sotto il dito — richiamata
  // sia a ogni pointermove sia a ogni fotogramma di autoScrollTick, perché
  // durante lo scroll automatico il dito resta fermo ma ciò che ha sotto
  // cambia comunque, e va ricalcolato.
  function updateDragTargetsAt(clientX, clientY) {
    const d = dragRef.current;
    if (!d) return;
    d.ghost.style.left = `${clientX - d.offsetX}px`;
    d.ghost.style.top = `${clientY - d.offsetY}px`;

    // elementFromPoint deve saltare il ghost stesso, altrimenti trova
    // sempre lui — non la colonna o la carta sotto il dito.
    d.ghost.style.visibility = "hidden";
    const target = document.elementFromPoint(clientX, clientY);
    d.ghost.style.visibility = "";

    const columnEl = target?.closest(".kanban-cards");
    clearDragHighlights();
    if (!columnEl) {
      d.fasciaId = null;
      d.overTaskId = null;
      return;
    }
    columnEl.classList.add("drag-over");
    d.fasciaId = columnEl.dataset.fascia;

    const overCardEl = target.closest(".crm-card");
    if (overCardEl && overCardEl !== d.sourceEl && columnEl.contains(overCardEl)) {
      const overRect = overCardEl.getBoundingClientRect();
      const isAfter = clientY > overRect.top + overRect.height / 2;
      if (isAfter) {
        const next = overCardEl.nextElementSibling;
        d.overTaskId = next && next !== d.sourceEl ? next.dataset.taskId : null;
      } else {
        overCardEl.classList.add("drag-over-before");
        d.overTaskId = overCardEl.dataset.taskId;
      }
    } else {
      d.overTaskId = null;
    }
  }

  // Il lavoro pesante (elementFromPoint forza un hit-test, getBoundingClientRect
  // forza un layout) viveva in handlePointerMove — richiamato per ogni singolo
  // evento grezzo del dito, che su un telefono può arrivare a un ritmo ben più
  // alto di 60 volte al secondo. Ora vive solo qui, un fotogramma alla volta:
  // handlePointerMove si limita ad annotare l'ultima posizione (economico), il
  // ciclo a fotogramma la legge e fa il lavoro pesante al massimo 60 volte al
  // secondo — lo stesso ritmo a cui lo schermo può comunque disegnare qualcosa
  // di diverso, andare più veloce non si vedrebbe, solo scatterebbe di meno.
  function autoScrollTick() {
    const d = dragRef.current;
    if (!d) return;
    if (d.scrollSpeedX !== 0 || d.scrollSpeedY !== 0) window.scrollBy(d.scrollSpeedX, d.scrollSpeedY);
    if (d.moved) updateDragTargetsAt(d.lastClientX, d.lastClientY);
    d.rafId = requestAnimationFrame(autoScrollTick);
  }

  // Velocità di scroll su un solo asse: 0 lontano dal bordo, crescente
  // avvicinandosi, fino a EDGE_SCROLL_MAX_SPEED sul bordo stesso.
  function edgeScrollSpeed(pos, size) {
    if (pos < EDGE_SCROLL_ZONE_PX) {
      return -EDGE_SCROLL_MAX_SPEED * (1 - pos / EDGE_SCROLL_ZONE_PX);
    }
    if (pos > size - EDGE_SCROLL_ZONE_PX) {
      return EDGE_SCROLL_MAX_SPEED * ((pos - (size - EDGE_SCROLL_ZONE_PX)) / EDGE_SCROLL_ZONE_PX);
    }
    return 0;
  }

  function handlePointerMove(e) {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      d.moved = true;
      d.sourceEl.classList.add("crm-card-dragging-source");
    }
    d.lastClientX = e.clientX;
    d.lastClientY = e.clientY;

    d.scrollSpeedX = edgeScrollSpeed(e.clientX, window.innerWidth);
    d.scrollSpeedY = edgeScrollSpeed(e.clientY, window.innerHeight);
    // Il lavoro pesante non parte più da qui — vedi il commento su
    // autoScrollTick: lo fa lui, una volta a fotogramma.
  }

  function handlePointerUp(e) {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("pointercancel", handlePointerUp);
    if (d.rafId) cancelAnimationFrame(d.rafId);
    try {
      d.sourceEl.releasePointerCapture(d.pointerId);
    } catch {
      // Già rilasciata da sola (successo normale a fine gesto).
    }
    d.ghost.remove();
    d.sourceEl.classList.remove("crm-card-dragging-source");
    clearDragHighlights();
    dragRef.current = null;

    if (!d.moved) {
      // Non si è mai spostato abbastanza: era un tap, non un trascinamento.
      setSelectedId(d.id);
      return;
    }
    // Scorrimento col dito (dic 2026, idea 174): un gesto deciso in orizzontale e quasi niente in verticale non è un
    // trascinamento fra fasce (sul telefono le fasce sono una sotto l'altra) — a destra il task è fatto, a sinistra si
    // sceglie a che giorno rimandarlo. Col mouse resta tutto come prima (sul computer le fasce sono colonne affiancate).
    const sdx = d.lastClientX - d.startX;
    const sdy = d.lastClientY - d.startY;
    if (d.pointerType !== "mouse" && Math.abs(sdx) > 90 && Math.abs(sdy) < 50) {
      if (sdx > 0) completeById(d.id);
      else { const t = tasks.find((x) => x.id === d.id); if (t) setRimanda(t); }
      return;
    }
    if (d.fasciaId) reorderInto(d.fasciaId, d.id, d.overTaskId);
  }

  function toggleChecklist(lineIndex) {
    const lines = (form?.note || "").split("\n");
    const line = lines[lineIndex];
    if (line == null) return;
    const m = line.match(/^(\s*[-*]\s*)(\[( |x|X)\]\s*)?(.*)$/);
    if (!m) return;
    const wasDone = m[3] === "x" || m[3] === "X";
    lines[lineIndex] = `${m[1]}[${wasDone ? " " : "x"}] ${m[4]}`;
    const note = lines.join("\n");
    setForm((f) => (f ? { ...f, note } : f));
    saveForm({ note });
  }

  function saveForm(patch) {
    setForm((f) => (f ? { ...f, ...patch } : f));
    const id = selectedId;
    const run = async () => {
      const res = await fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }).catch(() => null);
      if (res?.ok) {
        const updated = await res.json();
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        notifyCapture();
      } else {
        // non salvato: il task torna quello vero del server (rilettura), e lo si dice
        avvisaNonSalvato("la modifica al task");
        refreshTasks();
      }
    };
    saveQueueRef.current = saveQueueRef.current.then(run, run);
    return saveQueueRef.current;
  }

  // Ottimistico: la colonna perde subito il task (activeTasks lo esclude
  // appena completedAt è valorizzato), la richiesta al server parte senza
  // aspettarla — prima si aspettava tutto il giro di rete e poi si
  // ricaricavano TUTTI i task da capo (un secondo giro) solo per vedere
  // sparire una card. Il prossimo controllo periodico (max 20s) corregge
  // da solo se mai il server rifiutasse la scrittura.
  function completeById(id) {
    // la scheda sparisce e la successiva sale sotto il dito: un secondo tocco rapido non deve completare anche quella
    bloccaTocchi();
    const now = new Date().toISOString();
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completedAt: now } : t)));
    if (selectedId === id) setSelectedId(null);
    // Un task ricorrente rigenera subito la copia successiva lato server
    // (vedi il commento in complete/route.js) — senza raccogliere
    // "regenerated" qui, quella copia restava invisibile finché non
    // arrivava il giro successivo di useAutoRefresh (fino a 90s), stesso
    // schema già corretto in skipById qui sotto.
    rimandaCompletamento(id);
  }

  // "Annulla" dopo un task fatto (27 nov 2026), stesso schema della cancellazione qui sotto: la scheda sparisce subito,
  // per cinque secondi c'è "Fatto · … Annulla", e il completamento vero parte allo scadere (o subito se si mette via
  // l'app, o se si completa un altro task). Il ref tiene gli id in attesa anche per il ricaricamento periodico, che
  // altrimenti li rimetterebbe "da fare" per qualche secondo.
  const [pendingComplete, setPendingComplete] = useState(null); // { id, title, timer } | null
  const inAttesaRef = useRef(new Map()); // id → completedAt mostrato
  const eliminandoRef = useRef(new Set()); // task eliminati con "Annulla" ancora a schermo o cancellazione in corso: un aggiornamento non deve riportarli
  function flushComplete({ id, timer }, keepalive = false) {
    clearTimeout(timer);
    inAttesaRef.current.delete(id);
    completaSulServer(id, keepalive);
    notifyCapture();
  }
  function rimandaCompletamento(id) {
    const task = tasks.find((t) => t.id === id);
    if (pendingComplete) flushComplete(pendingComplete);
    inAttesaRef.current.set(id, new Date().toISOString());
    const timer = setTimeout(() => {
      setPendingComplete((cur) => (cur?.id === id ? null : cur));
      flushComplete({ id });
    }, 5000);
    setPendingComplete({ id, title: task?.title || "", timer });
  }
  function undoComplete() {
    if (!pendingComplete) return;
    clearTimeout(pendingComplete.timer);
    const { id } = pendingComplete;
    inAttesaRef.current.delete(id);
    setPendingComplete(null);
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completedAt: null } : t)));
  }
  useEffect(() => {
    if (!pendingComplete) return;
    function onHide() {
      if (document.visibilityState !== "hidden") return;
      flushComplete(pendingComplete, true);
      setPendingComplete(null);
    }
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [pendingComplete]); // eslint-disable-line react-hooks/exhaustive-deps

  // Il completamento vero. Se il server non lo riceve, il task torna da fare (prima restava segnato fatto solo su questo schermo)
  // e lo si dice.
  function completaSulServer(id, keepalive = false) {
    fetch(`/api/tasks/${id}/complete`, { method: "POST", keepalive })
      .then((r) => { if (!r.ok) throw new Error("fallito"); return r.json(); })
      .then((fresh) => {
        if (fresh?.regenerated) setTasks((prev) => [...prev, fresh.regenerated]);
      })
      .catch(() => {
        setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completedAt: null } : t)));
        avvisaNonSalvato("il task fatto");
      });
  }

  // "Salta questa volta" (item 36) — solo per task ricorrenti: una copia
  // nuova prende il posto di questa, senza contare come fatta. Ottimistico
  // sull'id (un id temporaneo finché la risposta vera non torna) per non
  // far sparire la carta e riapparire un attimo dopo.
  function skipById(id) {
    const current = tasks.find((t) => t.id === id);
    if (!current?.recurrence) return;
    const tempId = `tmp-skip-${Date.now()}`;
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, id: tempId } : t)));
    if (selectedId === id) setSelectedId(null);
    fetch(`/api/tasks/${id}/skip`, { method: "POST" })
      .then((r) => { if (!r.ok) throw new Error("fallito"); return r.json(); })
      .then((fresh) => {
        if (fresh) setTasks((prev) => prev.map((t) => (t.id === tempId ? fresh : t)));
        // Mancava qui (a differenza di completeById/handleComplete/
        // saveForm/persistReorder): senza, altre schermate che leggono
        // /api/tasks dalla cache condivisa restavano con l'elenco vecchio
        // fino al prossimo giro periodico.
        notifyCapture();
      })
      .catch(() => {
        // non saltato: il task torna com'era
        setTasks((prev) => prev.map((t) => (t.id === tempId ? current : t)));
        avvisaNonSalvato("il salto di questa volta");
      });
  }

  function handleComplete() {
    const id = selectedId;
    const now = new Date().toISOString();
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completedAt: now } : t)));
    setSelectedId(null);
    rimandaCompletamento(id);
  }

  // Stesso schema della scheda Spese: niente "Sei sicuro?", il task sparisce
  // subito e per cinque secondi c'è "Annulla"; la cancellazione vera parte
  // allo scadere (o subito se si mette via l'app).
  const [pendingDelete, setPendingDelete] = useState(null); // { task, timer } | null
  function flushDelete({ task, timer }, keepalive = false) {
    clearTimeout(timer);
    fetch(`/api/tasks/${task.id}`, { method: "DELETE", keepalive })
      .then((r) => { if (!r.ok) throw new Error("fallito"); eliminandoRef.current.delete(task.id); })
      .catch(() => {
        eliminandoRef.current.delete(task.id);
        // non cancellato sul server: ricompare qui, invece di sparire solo su questo schermo
        setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
        avvisaNonSalvato("la cancellazione del task");
      });
  }
  function handleDelete() {
    const task = tasks.find((t) => t.id === selectedId);
    if (!task) return;
    if (pendingDelete) flushDelete(pendingDelete);
    eliminandoRef.current.add(task.id);
    setTasks((prev) => prev.filter((t) => t.id !== task.id));
    setSelectedId(null);
    const timer = setTimeout(() => {
      setPendingDelete((cur) => (cur?.task.id === task.id ? null : cur));
      flushDelete({ task });
      notifyCapture();
    }, 5000);
    setPendingDelete({ task, timer });
  }
  function undoDelete() {
    if (!pendingDelete) return;
    clearTimeout(pendingDelete.timer);
    const { task } = pendingDelete;
    eliminandoRef.current.delete(task.id);
    setPendingDelete(null);
    setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
  }
  useEffect(() => {
    if (!pendingDelete) return;
    function onHide() {
      if (document.visibilityState !== "hidden") return;
      flushDelete(pendingDelete, true);
      setPendingDelete(null);
    }
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [pendingDelete]);

  // Diventa un vero appuntamento con data e ora, non più un task: il task
  // originale sparisce per non avere lo stesso impegno in due posti — è
  // l'appuntamento a restare la fonte di verità da qui in avanti.
  async function convertToAppointment() {
    if (!appointmentDate || !appointmentTime || convertingToAppointment) return;
    setConvertingToAppointment(true);
    try {
      const start = new Date(`${appointmentDate}T${appointmentTime}:00`);
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: form.title, start: start.toISOString() }),
      });
      if (!res.ok) { avvisaNonSalvato("l'appuntamento"); return; }
      const delRes = await fetch(`/api/tasks/${selectedId}`, { method: "DELETE" });
      if (!delRes.ok) {
        // L'appuntamento è stato creato ma il task originale non è stato
        // tolto: meglio avvisare (rischio di duplicato: stesso impegno in
        // due posti) che chiudere il pannello come se fosse tutto ok.
        avvisaNonSalvato("la rimozione del task originale (appuntamento già salvato)");
      }
      setSelectedId(null);
      // notifyCapture() PRIMA di refreshTasks() (stesso ordine già
      // corretto altrove nel progetto): svuota la cache di lettura,
      // altrimenti refreshTasks() può restituire ancora il task appena
      // convertito.
      notifyCapture();
      refreshTasks();
    } finally {
      setConvertingToAppointment(false);
    }
  }

  async function runSearch() {
    const q = searchInput.trim();
    if (!q) {
      setSearchResultIds(null);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch("/api/crm/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      setSearchResultIds(data.ids || []);
    } catch {
      setSearchResultIds([]);
    } finally {
      setSearching(false);
    }
  }

  // Suggerimenti basati sui tag già usati altrove — nessuna chiamata,
  // solo un filtro sull'ultimo frammento scritto dopo l'ultima virgola.
  const allTags = [...new Set(tasks.flatMap((t) => t.tags || []))].sort((a, b) => a.localeCompare(b, "it"));

  function tagSuggestionsFor(text) {
    const parts = text.split(",");
    const current = (parts[parts.length - 1] || "").trim().toLowerCase();
    if (!current) return [];
    const already = parts.slice(0, -1).map((p) => p.trim().toLowerCase());
    return allTags.filter(
      (tag) => tag.toLowerCase().includes(current) && tag.toLowerCase() !== current && !already.includes(tag.toLowerCase())
    ).slice(0, 5);
  }

  function applyTagSuggestion(tag) {
    setForm((f) => {
      const parts = f.tagsText.split(",");
      parts[parts.length - 1] = ` ${tag}`;
      return { ...f, tagsText: parts.join(",") + ", " };
    });
  }

  function handleSearchKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      runSearch();
    }
  }

  const NOMI = { oggi: "Oggi", programmati: "Programmati", tutti: "Tutti", ritardo: "In ritardo", persone: "Persone", progetti: "Progetti", periodo: "Per periodo", condivise: "Liste condivise", review: "Review della settimana" };
  const VISTA_DI = { tutti: "kanban", persone: "persona", progetti: "progetto", periodo: "periodo" };
  function apriPagina(id) {
    if (id && VISTA_DI[id]) setView(VISTA_DI[id]);
    setPagina(id);
    if (!pc3) window.scrollTo({ top: 0 });
  }
  const radice = s2 && !pagina;
  const conViste = !s2 || Boolean(VISTA_DI[pagina]);
  // sul computer, senza una voce scelta, il dettaglio mostra il grafico e sotto i task di oggi
  const paginaElenco = pc3 && !pagina ? "oggi" : pagina;
  const elenco = s2 && ["oggi", "programmati", "ritardo"].includes(paginaElenco) ? tasks.filter((t) => !t.completedAt && RIQUADRI.find((r) => r.id === paginaElenco).conta(t)) : null;
  const LISTE = [
    { id: "persone", Icon: IconUser, colore: "#3b6fd6" },
    { id: "progetti", Icon: IconFolder, colore: "#8a5cd1" },
    { id: "periodo", Icon: IconCalendar, colore: "#e8622f" },
    { id: "condivise", Icon: IconLink, colore: "#248a3d" },
    { id: "review", Icon: IconClipboardCheck, colore: "#8944ab", fuori: true },   // la revisione della settimana è una schermata sua
  ];

  return (
    <section id="screen-crm" className={`screen${active ? " active" : ""}`}>
      <Pc3 attivo={pc3} indice={pc3 && (
        <>
          {tasksLoaded && <TaskRiquadri tasks={tasks} onApri={apriPagina} parte="riquadri" attiva={pagina} />}
          <h2 className="oggi2-sezione task-liste-titolo">Le mie liste</h2>
          <div className="corpo-righe" role="list" aria-label="Le mie liste">
            {LISTE.map((l) => (
              <button key={l.id} type="button" role="listitem" className={`corpo-riga${pagina === l.id ? " scelta" : ""}`} onClick={() => (l.fuori ? window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: l.id })) : apriPagina(pagina === l.id ? null : l.id))}>
                <span className="corpo-riga-icona" style={{ background: l.colore }} aria-hidden="true"><l.Icon /></span>
                <span className="corpo-riga-testo"><b>{NOMI[l.id]}</b></span>
                <span className="corpo-riga-freccia" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        </>
      )}>
      {s2 && pagina ? (
        <div className="corpo-pagina-testa">
          <button type="button" className="corpo-indietro" onClick={() => { setPagina(null); window.scrollTo({ top: 0 }); }}>‹ Task</button>
          <h2 className="corpo-pagina-titolo">{NOMI[pagina]}</h2>
        </div>
      ) : <TitoloGrande>Task</TitoloGrande>}
      {!s2 && (
        <header className="corpo-testa">
          <h1 className="home-frase">{tasksLoaded ? frase : " "}</h1>
        </header>
      )}
      {/* nuova struttura: i riquadri come Promemoria, il grafico dei task aperti e le mie liste */}
      {radice && tasksLoaded && <TaskRiquadri tasks={tasks} onApri={apriPagina} parte={pc3 ? "grafico" : "tutto"} />}
      {radice && !pc3 && (
        <>
          <h2 className="oggi2-sezione task-liste-titolo">Le mie liste</h2>
          <div className="corpo-righe" role="list" aria-label="Le mie liste">
            {LISTE.map((l) => (
              <button key={l.id} type="button" role="listitem" className="corpo-riga" onClick={() => (l.fuori ? window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: l.id })) : apriPagina(l.id))}>
                <span className="corpo-riga-icona" style={{ background: l.colore }} aria-hidden="true"><l.Icon /></span>
                <span className="corpo-riga-testo"><b>{NOMI[l.id]}</b></span>
                <span className="corpo-riga-freccia" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        </>
      )}
      {elenco && (<>
        {pc3 && !pagina && <h2 className="oggi2-sezione task-liste-titolo">Da fare oggi</h2>}
        <div className="oggi2-gruppo task-elenco" role="list" aria-label={NOMI[paginaElenco]}>
          {elenco.length === 0 ? <div className="oggi2-voce"><span className="oggi2-voce-testo oggi2-vuoto">{paginaElenco === "ritardo" ? "Niente in ritardo: bene così." : "Niente qui."}</span></div> : elenco.map((t) => (
            <div key={t.id} className="oggi2-voce" role="listitem">
              <button type="button" className="oggi2-cerchio" onClick={() => completeById(t.id)} aria-label={`Segna fatto: ${t.title}`}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><polyline points="5 12 10 17 19 8" /></svg></button>
              <button type="button" className={`task-elenco-titolo${t.fascia === "in-ritardo" ? " oggi2-ritardo" : ""}`} onClick={() => setSelectedId(t.id)}>{t.title}</button>
            </div>
          ))}
        </div>
      </>)}
      {s2 && pagina === "condivise" && <div className="grid lc-posto"><CardListeCondivise active={active} /></div>}
      {pendingComplete && !pendingDelete && (
        <div className="undo-toast crm-undo" role="status">
          <span>Fatto · «{pendingComplete.title}»</span>
          <button type="button" onClick={undoComplete}>Annulla</button>
        </div>
      )}
      {pendingDelete && (
        <div className="undo-toast crm-undo" role="status">
          <span>Task eliminato · «{pendingDelete.task.title}»</span>
          <button type="button" onClick={undoDelete}>Annulla</button>
        </div>
      )}
      {/* patti con te stesso persi (dic 2026, components/CardPattiPersi.js): compare solo se ce n'è uno */}
      {(!s2 || radice) && <CardPattiPersi tasks={tasks} setTasks={setTasks} />}
      {conViste && (<>
      <div className="crm-toolbar">
        <div className="view-switch">
          <button className={view === "kanban" ? "active" : ""} onClick={(e) => { setView("kanban"); scrollTabIntoView(e.currentTarget); }}>Urgenza</button>
          <button className={view === "persona" ? "active" : ""} onClick={(e) => { setView("persona"); scrollTabIntoView(e.currentTarget); }}>Persona</button>
          <button className={view === "progetto" ? "active" : ""} onClick={(e) => { setView("progetto"); scrollTabIntoView(e.currentTarget); }}>Progetto</button>
          <button className={view === "periodo" ? "active" : ""} onClick={(e) => { setView("periodo"); scrollTabIntoView(e.currentTarget); }}>Periodo</button>
        </div>
        <div className="crm-toolbar-right">
          {/* sul computer di Jarvis la Review non è più in barra laterale (6 dic 2026): si apre da qui e dai comandi (K) */}
          {pcJarvis() && <button type="button" className="crm-review" onClick={() => window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: "review" }))}>Review della settimana</button>}
          {searchResultIds && (
            <span className="crm-total-count">{`${visibleTasks.length} risultat${visibleTasks.length === 1 ? "o" : "i"}`}</span>
          )}
          <input
            className="crm-search"
            type="text"
            placeholder={searching ? "Cerco…" : "cosa posso chiudere in dieci minuti?"}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={handleSearchKeyDown}
          />
        </div>
      </div>

      {erroreTask && <div role="alert">Non riesco ad aggiornare i task. <button type="button" onClick={refreshTasks}>Riprova</button></div>}
      {view === "kanban" && !tasksFetched && !erroreTask && <p role="status">Carico i task…</p>}
      {view === "kanban" && tasksFetched && (
        <div className="kanban view-fade-in">
          {FASCE.map((f) => (
            <div className="kanban-col" key={f.id}>
              <div className="kanban-col-head">
                <span className={`kanban-col-title ${f.cls}`}>{f.label}</span>
                <span className="kanban-col-count">{itemsFor(f.id).length}</span>
              </div>
              <div className="kanban-cards" data-fascia={f.id}>
                {itemsFor(f.id).length === 0 && <div className="kanban-empty">Vuoto</div>}
                {itemsFor(f.id).map((t) => (
                  <TaskCard key={t.id} t={t} hide={["fascia"]} onPointerDown={handleCardPointerDown} onComplete={completeById} onSkip={skipById} allTasks={tasks} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {view === "persona" && <TaskVistaPersone completeById={completeById} highlightedPerson={highlightedPerson} people={people} saveBirthday={saveBirthday} savePhone={savePhone} setSelectedId={setSelectedId} skipById={skipById} tasks={tasks} visibleTasks={visibleTasks} />}

      {view === "progetto" && (
        <div className="view-fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {groupByProject(tasks, visibleTasks).map(([project, g]) => (
            <div key={project}>
              <div className="kanban-col-title" style={{ marginBottom: "8px" }}>
                {project} <span className="dim" style={{ fontWeight: 400 }}>— {g.done}/{g.total} fatti</span>
                {/* Barra di avanzamento del progetto: verde a progetto finito. */}
                <span className={`project-bar${g.total > 0 && g.done === g.total ? " done" : ""}`} aria-hidden="true">
                  <span style={{ width: `${g.total ? Math.round((g.done / g.total) * 100) : 0}%` }} />
                </span>
              </div>
              {g.open.length === 0 ? (
                <span className="dim" style={{ fontSize: "12px" }}>Tutto fatto</span>
              ) : (
                <div className="kanban" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
                  {g.open.map((t) => (
                    <TaskCard key={t.id} t={t} hide={["progetto"]} onClick={setSelectedId} onComplete={completeById} onSkip={skipById} allTasks={tasks} />
                  ))}
                </div>
              )}
            </div>
          ))}
          {groupByProject(tasks, visibleTasks).length === 0 && (
            /* Una schermata vuota senza via d'uscita: chi arriva qui (magari
               perché l'app ricorda l'ultima vista scelta) vede solo il nulla.
               Il modo per rivedere i task è a un tocco, non da cercare. */
            <div className="crm-empty">
              <span className="dim">Nessun task ha ancora un progetto — aggiungilo dal pannello di modifica</span>
              <button type="button" className="crm-empty-btn" onClick={() => setView("kanban")}>
                Vedi i task per urgenza
              </button>
            </div>
          )}
        </div>
      )}

      {view === "periodo" && (
        <div className="view-fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {PERIODI.map((p) => {
            const items = visibleTasks.filter((t) => t.periodo === p.id);
            return (
              <div key={p.id}>
                <div className="kanban-col-title" style={{ marginBottom: "8px" }}>{p.label}</div>
                {items.length === 0 ? (
                  <span className="dim" style={{ fontSize: "12px" }}>Nessun task</span>
                ) : (
                  <div className="kanban" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
                    {items.map((t) => (
                      <TaskCard key={t.id} t={t} onClick={setSelectedId} onComplete={completeById} onSkip={skipById} allTasks={tasks} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      </>)}

      </Pc3>

      {selectedTask && form && <TaskPannello applyTagSuggestion={applyTagSuggestion} appointmentDate={appointmentDate} appointmentTime={appointmentTime} convertToAppointment={convertToAppointment} convertingToAppointment={convertingToAppointment} focusMinutes={focusMinutes} focusRunning={focusRunning} focusSeconds={focusSeconds} form={form} handleComplete={handleComplete} handleDelete={handleDelete} handleTimerStop={handleTimerStop} panelRef={panelRef} saveForm={saveForm} schedulingAppointment={schedulingAppointment} selectedId={selectedId} setAppointmentDate={setAppointmentDate} setAppointmentTime={setAppointmentTime} setFocusDuration={setFocusDuration} setFocusImmersive={setFocusImmersive} setFocusRunning={setFocusRunning} setFocusSeconds={setFocusSeconds} setForm={setForm} setRimanda={setRimanda} setSchedulingAppointment={setSchedulingAppointment} setSelectedId={setSelectedId} setTagFocused={setTagFocused} setTimerStartedAt={setTimerStartedAt} sheetDragRef={sheetDragRef} tagFocused={tagFocused} tagSuggestionsFor={tagSuggestionsFor} tasks={tasks} timerStartedAt={timerStartedAt} toggleChecklist={toggleChecklist} />}

      {focusImmersive && (
        <div className="focus-immersive">
          <button type="button" className="focus-immersive-close" onClick={() => setFocusImmersive(false)} aria-label="Esci dallo schermo intero" title="Esci">
            ✕
          </button>
          {form?.title && <div className="focus-immersive-task">{form.title}</div>}
          <div className="focus-immersive-num">{fmtClock(focusSeconds)}</div>
          {focusSeconds === 0 && <div className="focus-immersive-done">Fatto 🎉</div>}
          {!focusRunning && (
            <FocusMinutes className="focus-immersive-minutes" minutes={focusMinutes} onChange={setFocusDuration} />
          )}
          <div className="focus-immersive-actions">
            {!focusRunning ? (
              <button type="button" onClick={() => setFocusRunning(true)} disabled={focusSeconds === 0}>▶ Avvia</button>
            ) : (
              <button type="button" onClick={() => setFocusRunning(false)}>⏸ Pausa</button>
            )}
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setFocusRunning(false);
                setFocusSeconds(focusMinutes * 60);
              }}
            >
              ↺ Riparti
            </button>
          </div>
        </div>
      )}
      {/* liste condivise con i Jarvis collegati (idea 28, components/CardListeCondivise.js) */}
      {/* sul computer di Jarvis stanno chiuse (7 dic 2026, "rendilo più nascosto"): un tocco le apre */}
      {!s2 && (pcJarvis()
        ? <details className="lc-nascoste"><summary>Liste condivise</summary><div className="grid lc-posto"><CardListeCondivise active={active} /></div></details>
        : <div className="grid lc-posto"><CardListeCondivise active={active} /></div>)}
      {/* chi ha le mie cose (dic 2026, components/CardPrestiti.js): compare solo se c'è qualcosa in prestito */}
      {(!s2 || radice) && <div className="grid lc-posto"><CardPrestiti active={active} /></div>}
      {rimanda && (
        <div className="uni-popover-backdrop" onClick={() => setRimanda(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <RimandaScelta
              task={rimanda}
              onChiudi={() => setRimanda(null)}
              onFatto={(nuovo) => {
                setRimanda(null);
                setTasks((prev) => prev.map((t) => (t.id === nuovo.id ? { ...t, tags: nuovo.tags, fascia: nuovo.fascia } : t)));
                setForm((f) => (f && f.id === nuovo.id ? { ...f, tags: nuovo.tags, fascia: nuovo.fascia, tagsText: (nuovo.tags || []).join(", ") } : f));
              }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

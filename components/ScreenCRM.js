"use client";

import { useEffect, useRef, useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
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

export default function ScreenCRM({ active, focusTaskId, focusPerson }) {
  const [tasks, setTasks] = useState([]);
  const [tasksFetched, setTasksFetched] = useState(false);
  const [view, setView] = useState("kanban");
  const [viewLoaded, setViewLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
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
    const saved = localStorage.getItem(VIEW_STORAGE_KEY);
    if (saved === "kanban" || saved === "persona" || saved === "periodo" || saved === "progetto") setView(saved);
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
    });
    if (res.ok) setPeople(await res.json());
  }

  async function savePhone(name, phone) {
    const res = await fetch("/api/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, phone }),
    });
    if (res.ok) setPeople(await res.json());
  }

  useEffect(() => {
    // Non scrivere finché non abbiamo letto il valore salvato: altrimenti
    // il valore predefinito di questo render può sovrascrivere quello
    // salvato prima ancora che venga applicato.
    if (!viewLoaded) return;
    localStorage.setItem(VIEW_STORAGE_KEY, view);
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
      if (e.key === "Escape") setSelectedId(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  async function refreshTasks() {
    const data = await cachedFetch("/api/tasks");
    setTasks(data);
    setTasksFetched(true);
  }

  const activeTasks = tasks.filter((t) => !t.completedAt);
  const visibleTasks = searchResultIds ? activeTasks.filter((t) => searchResultIds.includes(t.id)) : activeTasks;
  const selectedTask = tasks.find((t) => t.id === selectedId) || null;
  // La frase in cima: cosa viene per primo oggi e quante ne hai chiuse (le colonne già contano il resto).
  const tasksLoaded = tasks.length > 0 || tasksFetched;
  const frase = fraseTask({
    oggi: activeTasks.filter((t) => t.fascia === "oggi").sort((a, b) => a.position - b.position).map((t) => t.title),
    chiusiOggi: tasks.filter((t) => t.completedAt && getDateKey(new Date(t.completedAt)) === getTodayKey()).length,
    aperti: activeTasks.length,
  });
  // Senza questo, su iPhone un dito che scorre sopra il pannello fa
  // scorrere anche la pagina sotto (item trovato in audit mobile).
  useBodyScrollLock(Boolean(selectedTask && form));

  function itemsFor(fasciaId) {
    return visibleTasks.filter((t) => t.fascia === fasciaId).sort((a, b) => a.position - b.position);
  }

  async function persistReorder(fascia, orderedIds, previousTasks) {
    const res = await fetch("/api/tasks/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fascia, orderedIds }),
    });
    if (!res.ok) { setTasks(previousTasks); return; }
    notifyCapture();
  }

  function reorderInto(fasciaId, draggedId, beforeTaskId) {
    if (!draggedId) return;
    setTasks((prev) => {
      const dragged = prev.find((t) => t.id === draggedId);
      if (!dragged) return prev;

      const columnItems = prev
        .filter((t) => t.fascia === fasciaId && !t.completedAt && t.id !== draggedId)
        .sort((a, b) => a.position - b.position);

      let insertAt = columnItems.length;
      if (beforeTaskId) {
        const idx = columnItems.findIndex((t) => t.id === beforeTaskId);
        if (idx !== -1) insertAt = idx;
      }
      columnItems.splice(insertAt, 0, { ...dragged, fascia: fasciaId });
      const repositioned = columnItems.map((t, i) => ({ ...t, position: i }));

      persistReorder(fasciaId, repositioned.map((t) => t.id), prev);

      const byId = new Map(repositioned.map((t) => [t.id, t]));
      return prev.map((t) => byId.get(t.id) || t);
    });
  }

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
      });
      if (res.ok) {
        const updated = await res.json();
        setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        notifyCapture();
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
    const now = new Date().toISOString();
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completedAt: now } : t)));
    if (selectedId === id) setSelectedId(null);
    // Un task ricorrente rigenera subito la copia successiva lato server
    // (vedi il commento in complete/route.js) — senza raccogliere
    // "regenerated" qui, quella copia restava invisibile finché non
    // arrivava il giro successivo di useAutoRefresh (fino a 90s), stesso
    // schema già corretto in skipById qui sotto.
    fetch(`/api/tasks/${id}/complete`, { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((fresh) => {
        if (fresh?.regenerated) setTasks((prev) => [...prev, fresh.regenerated]);
      })
      .catch(() => {});
    notifyCapture();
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
      .then((r) => (r.ok ? r.json() : null))
      .then((fresh) => {
        if (fresh) setTasks((prev) => prev.map((t) => (t.id === tempId ? fresh : t)));
        // Mancava qui (a differenza di completeById/handleComplete/
        // saveForm/persistReorder): senza, altre schermate che leggono
        // /api/tasks dalla cache condivisa restavano con l'elenco vecchio
        // fino al prossimo giro periodico.
        notifyCapture();
      })
      .catch(() => {});
  }

  function handleComplete() {
    const id = selectedId;
    const now = new Date().toISOString();
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completedAt: now } : t)));
    setSelectedId(null);
    fetch(`/api/tasks/${id}/complete`, { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((fresh) => {
        if (fresh?.regenerated) setTasks((prev) => [...prev, fresh.regenerated]);
      })
      .catch(() => {});
    notifyCapture();
  }

  // Stesso schema della scheda Spese: niente "Sei sicuro?", il task sparisce
  // subito e per cinque secondi c'è "Annulla"; la cancellazione vera parte
  // allo scadere (o subito se si mette via l'app).
  const [pendingDelete, setPendingDelete] = useState(null); // { task, timer } | null
  function flushDelete({ task, timer }, keepalive = false) {
    clearTimeout(timer);
    fetch(`/api/tasks/${task.id}`, { method: "DELETE", keepalive }).catch(() => {});
  }
  function handleDelete() {
    const task = tasks.find((t) => t.id === selectedId);
    if (!task) return;
    if (pendingDelete) flushDelete(pendingDelete);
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
      if (!res.ok) return;
      const delRes = await fetch(`/api/tasks/${selectedId}`, { method: "DELETE" });
      if (!delRes.ok) {
        // L'appuntamento è stato creato ma il task originale non è stato
        // tolto: meglio avvisare (rischio di duplicato: stesso impegno in
        // due posti) che chiudere il pannello come se fosse tutto ok.
        window.alert("Appuntamento creato, ma non sono riuscito a togliere il task originale — toglilo a mano.");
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

  return (
    <section id="screen-crm" className={`screen${active ? " active" : ""}`}>
      <header className="corpo-testa">
        <h1 className="home-frase">{tasksLoaded ? frase : " "}</h1>
      </header>
      {pendingDelete && (
        <div className="undo-toast crm-undo" role="status">
          <span>Task eliminato · «{pendingDelete.task.title}»</span>
          <button type="button" onClick={undoDelete}>Annulla</button>
        </div>
      )}
      <div className="crm-toolbar">
        <div className="view-switch">
          <button className={view === "kanban" ? "active" : ""} onClick={(e) => { setView("kanban"); scrollTabIntoView(e.currentTarget); }}>Urgenza</button>
          <button className={view === "persona" ? "active" : ""} onClick={(e) => { setView("persona"); scrollTabIntoView(e.currentTarget); }}>Persona</button>
          <button className={view === "progetto" ? "active" : ""} onClick={(e) => { setView("progetto"); scrollTabIntoView(e.currentTarget); }}>Progetto</button>
          <button className={view === "periodo" ? "active" : ""} onClick={(e) => { setView("periodo"); scrollTabIntoView(e.currentTarget); }}>Periodo</button>
        </div>
        <div className="crm-toolbar-right">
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

      {view === "kanban" && (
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

      {view === "persona" && (
        <div className="view-fade-in" style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Prossimi compleanni (entro 60 giorni) in cima alla vista per
              persona: un colpo d'occhio invece di scorrere ogni nome. */}
          {(() => {
            const upcoming = people
              .filter((p) => p.birthday)
              .map((p) => ({ ...p, days: daysUntilBirthday(p.birthday) }))
              .filter((p) => p.days != null && p.days <= 60)
              .sort((a, b) => a.days - b.days);
            if (upcoming.length === 0) return null;
            return (
              <div className="crm-birthdays">
                <span className="crm-birthdays-label"><Ico name="cake" emoji="🎂" /> Prossimi compleanni</span>
                {upcoming.map((p) => (
                  <span key={p.name} className={`crm-birthday${p.days === 0 ? " today" : p.days <= 7 ? " soon" : ""}`}>
                    {p.name} · {p.days === 0 ? "oggi!" : p.days === 1 ? "domani" : `tra ${p.days} giorni`}
                  </span>
                ))}
              </div>
            );
          })()}
          {(() => {
            const activity = lastActivityByPerson(tasks);
            // Da chi non senti da più tempo a chi hai sentito ieri — "—"
            // (nessuna persona assegnata) resta sempre in fondo.
            const groups = groupByPerson(visibleTasks).sort((a, b) => {
              if (a[0] === "—") return 1;
              if (b[0] === "—") return -1;
              const aTs = activity.get(a[0]) || "";
              const bTs = activity.get(b[0]) || "";
              return aTs.localeCompare(bTs);
            });
            return groups.map(([person, items]) => {
              const p = person !== "—" ? people.find((x) => x.name === person) : null;
              const birthdayToday = p?.birthday && daysUntilBirthday(p.birthday) === 0;
              return (
              <div key={person} className={person === highlightedPerson ? "crm-person-highlight" : undefined}>
                <div className="kanban-col-title" style={{ marginBottom: "8px" }}>
                  {person}
                  {person !== "—" && activity.get(person) && (
                    <span className="dim" style={{ fontWeight: 400, fontSize: "11px" }}> — ultima attività {fmtSilence(activity.get(person))}</span>
                  )}
                  {person !== "—" && (
                    <PersonField
                      name={person}
                      value={p?.birthday}
                      onSave={saveBirthday}
                      type="date"
                      icon={<Ico name="cake" emoji="🎂" />}
                      addLabel="+ compleanno"
                      editTitle="Cambia il compleanno"
                      format={birthdayLabel}
                    />
                  )}
                  {person !== "—" && (
                    <PersonField
                      name={person}
                      value={p?.phone}
                      onSave={savePhone}
                      type="tel"
                      placeholder="+39 333 1234567"
                      icon={<Ico name="phone" emoji="📱" />}
                      addLabel="+ telefono"
                      editTitle="Cambia il numero"
                    />
                  )}
                  {person !== "—" && p?.messaggi && (
                    <span className="dim" style={{ fontWeight: 400, fontSize: "11px", marginLeft: "8px" }} title="Dai Messaggi del tuo Mac: solo orari e numeri, mai il testo">💬 {fraseContatto(p.messaggi)}</span>
                  )}
                  {birthdayToday && p?.phone && (
                    <a
                      className="crm-birthday-wa"
                      href={buildWhatsAppUrl(p.phone, `Buon compleanno ${person}! 🎉`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      🎉 Auguri
                    </a>
                  )}
                </div>
                <div className="kanban" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
                  {items.map((t) => (
                    <TaskCard key={t.id} t={t} hide={["persona"]} onClick={setSelectedId} onComplete={completeById} onSkip={skipById} allTasks={tasks} />
                  ))}
                </div>
              </div>
              );
            });
          })()}
          {visibleTasks.length === 0 && <span className="dim">Nessun elemento</span>}
        </div>
      )}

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

      {selectedTask && form && (
        <>
          <div className="crm-panel-backdrop" onClick={() => setSelectedId(null)} />
          <div
            className="crm-panel"
            onClick={(e) => e.stopPropagation()}
            ref={panelRef}
            // Su telefono il foglio si chiude anche trascinandolo verso il
            // basso (dalla maniglia o dall'intestazione, quando la lista
            // dentro è in cima): segue il dito e, oltre i 90px, se ne va.
            onTouchStart={(e) => {
              const el = panelRef.current;
              if (!el || el.scrollTop > 0) return;
              sheetDragRef.current = { y: e.touches[0].clientY, moved: 0 };
            }}
            onTouchMove={(e) => {
              const d = sheetDragRef.current;
              const el = panelRef.current;
              if (!d || !el) return;
              const dy = e.touches[0].clientY - d.y;
              if (dy <= 0) return;
              d.moved = dy;
              el.style.transform = `translateY(${dy}px)`;
              el.style.transition = "none";
            }}
            onTouchEnd={() => {
              const d = sheetDragRef.current;
              const el = panelRef.current;
              sheetDragRef.current = null;
              if (!d || !el) return;
              if (d.moved > 90) {
                setSelectedId(null);
              } else {
                el.style.transition = "transform 0.2s ease";
                el.style.transform = "";
              }
            }}
          >
            <div className="crm-panel-head">
              <h3 className="card-title">Modifica</h3>
              <button className="crm-panel-close" onClick={() => setSelectedId(null)} aria-label="Chiudi" title="Chiudi">✕</button>
            </div>

            <div className="focus-timer">
              <span className="focus-timer-num">{fmtClock(focusSeconds)}</span>
              {!focusRunning && (
                <FocusMinutes className="focus-timer-minutes" minutes={focusMinutes} onChange={setFocusDuration} />
              )}
              <div className="focus-timer-actions">
                {!focusRunning ? (
                  <button type="button" onClick={() => setFocusRunning(true)} disabled={focusSeconds === 0}>▶ Focus</button>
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
                  aria-label="Riparti da capo"
                  title="Riparti da capo"
                >
                  ↺
                </button>
                <button type="button" className="ghost" onClick={() => setFocusImmersive(true)} aria-label="Schermo intero" title="Schermo intero">
                  ⛶
                </button>
              </div>
            </div>

            <div className="crm-field crm-field-stack">
              <label>Titolo</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                onBlur={() => saveForm({ title: form.title })}
              />
            </div>

            <div className="crm-field crm-field-stack">
              <label>Nota</label>
              <textarea
                value={form.note || ""}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                onBlur={() => saveForm({ note: form.note })}
                placeholder="Righe con «- » diventano una lista da spuntare"
              />
              {/* Checklist dentro la nota: ogni riga "- cosa" o "- [ ] cosa"
                  diventa una casella; spuntarla scrive "[x]" nella riga
                  stessa. Nessun campo nuovo: la nota resta testo semplice,
                  leggibile ovunque (Telegram compreso). */}
              {checklistItems(form.note).length > 0 && (
                <div className="crm-checklist">
                  {checklistItems(form.note).map((item) => (
                    <label key={item.line} className={`crm-check${item.done ? " done" : ""}`}>
                      <input type="checkbox" checked={item.done} onChange={() => toggleChecklist(item.line)} />
                      <span>{item.text}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="crm-field-group">
              <div className="crm-field">
                <label>Fascia</label>
                <select value={form.fascia} onChange={(e) => saveForm({ fascia: e.target.value })}>
                  {FASCE.map((f) => (
                    <option key={f.id} value={f.id}>{f.label}</option>
                  ))}
                </select>
              </div>

              <div className="crm-field">
                <label>Temperatura</label>
                <select value={form.temperatura} onChange={(e) => saveForm({ temperatura: e.target.value })}>
                  <option value="caldo">Caldo</option>
                  <option value="tiepido">Tiepido</option>
                  <option value="freddo">Freddo</option>
                </select>
              </div>

              <div className="crm-field">
                <label>Periodo</label>
                <select
                  value={form.periodo || ""}
                  onChange={(e) => saveForm({ periodo: e.target.value || null })}
                >
                  <option value="">Nessuno</option>
                  {PERIODI.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </div>

              <div className="crm-field">
                <label>Persona</label>
                <input
                  type="text"
                  value={form.persona || ""}
                  onChange={(e) => setForm((f) => ({ ...f, persona: e.target.value }))}
                  onBlur={() => saveForm({ persona: form.persona || null })}
                />
              </div>

              <div className="crm-field">
                <label>Progetto</label>
                <input
                  type="text"
                  placeholder="es. Viaggio Milano"
                  value={form.progetto || ""}
                  onChange={(e) => setForm((f) => ({ ...f, progetto: e.target.value }))}
                  onBlur={() => saveForm({ progetto: form.progetto || null })}
                />
              </div>

              <div className="crm-field">
                <label>Dipende da</label>
                <input
                  type="text"
                  list="crm-depends-on-list"
                  placeholder="es. Prenotare il volo (testo libero — se combacia con un task vero, il bollino segue il suo stato)"
                  value={dependsOnFrom(form.note)}
                  onChange={(e) => setForm((f) => (f ? { ...f, note: noteWithDependsOn(f.note, e.target.value) } : f))}
                  onBlur={() => saveForm({ note: form.note })}
                />
                <datalist id="crm-depends-on-list">
                  {tasks.filter((o) => o.id !== selectedId && !o.completedAt).map((o) => <option value={o.title} key={o.id} />)}
                </datalist>
              </div>

              <div className="crm-field">
                <label>Tempo — stima e cronometro</label>
                <div className="crm-time-row">
                  <input
                    type="number"
                    min="1"
                    className="crm-time-estimate"
                    placeholder="stima min"
                    value={timeInfoFrom(form.note)?.estimate || ""}
                    onChange={(e) => {
                      const est = Math.max(0, parseInt(e.target.value, 10) || 0);
                      const prev = timeInfoFrom(form.note) || { actual: 0 };
                      setForm((f) => (f ? { ...f, note: noteWithTimeInfo(f.note, { estimate: est, actual: prev.actual }) } : f));
                    }}
                    onBlur={() => saveForm({ note: form.note })}
                  />
                  {timerStartedAt ? (
                    <button type="button" className="crm-time-btn crm-time-stop" onClick={handleTimerStop}>
                      ⏸ Ferma ({Math.floor((Date.now() - timerStartedAt) / 60000)}:{String(Math.floor(((Date.now() - timerStartedAt) / 1000) % 60)).padStart(2, "0")})
                    </button>
                  ) : (
                    <button type="button" className="crm-time-btn" onClick={() => setTimerStartedAt(Date.now())}>▶ Avvia</button>
                  )}
                  {timeInfoFrom(form.note)?.actual > 0 && (
                    <span className="crm-time-actual">{timeInfoFrom(form.note).actual} min già segnati</span>
                  )}
                </div>
              </div>

              <div className="crm-field">
                <label>Ricorrenza</label>
                <select
                  value={form.recurrence || ""}
                  onChange={(e) => saveForm({ recurrence: e.target.value || null })}
                >
                  <option value="">Nessuna</option>
                  <option value="daily">Ogni giorno</option>
                  <option value="weekly">Ogni settimana</option>
                  <option value="monthly">Ogni mese</option>
                </select>
              </div>
            </div>

            <div className="crm-field crm-field-stack" style={{ position: "relative" }}>
              <label>Tag (separati da virgola)</label>
              <input
                type="text"
                value={form.tagsText}
                onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
                onFocus={() => setTagFocused(true)}
                onBlur={() => {
                  setTagFocused(false);
                  saveForm({ tags: form.tagsText.split(",").map((t) => t.trim()).filter(Boolean) });
                }}
              />
              {tagFocused && tagSuggestionsFor(form.tagsText).length > 0 && (
                <div className="tag-suggestions">
                  {tagSuggestionsFor(form.tagsText).map((tag) => (
                    <button
                      type="button"
                      key={tag}
                      className="tag-suggestion"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyTagSuggestion(tag);
                      }}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="crm-field crm-field-stack">
              <span className="crm-schedule-toggle" onClick={() => setSchedulingAppointment((s) => !s)}>
                {schedulingAppointment ? "▾" : "▸"} Trasforma in appuntamento
              </span>
              {schedulingAppointment && (
                <div className="crm-appointment-form">
                  <input type="date" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} />
                  <input type="time" value={appointmentTime} onChange={(e) => setAppointmentTime(e.target.value)} />
                  <button
                    type="button"
                    onClick={convertToAppointment}
                    disabled={!appointmentDate || !appointmentTime || convertingToAppointment}
                  >
                    {convertingToAppointment ? "…" : "Conferma"}
                  </button>
                </div>
              )}
            </div>

            <div className="crm-panel-actions">
              <button className="btn-complete" onClick={handleComplete}>Completa</button>
              <button className="btn-delete" onClick={handleDelete}>Elimina</button>
            </div>
          </div>
        </>
      )}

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
    </section>
  );
}

"use client";

import { useState } from "react";
import { notifyCapture, useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { isHabitDone } from "@/lib/habits";
import { avvisaNonSalvato } from "@/lib/avviso";
import { bloccaTocchi } from "@/lib/toccoFantasma";
import { cosaPortare } from "@/lib/miseEnPlace";
import { titoloBreve } from "@/lib/titoloBreve";

export const MOODS = [
  { value: 1, emoji: "😞", label: "Pessima" },
  { value: 2, emoji: "😕", label: "Così così" },
  { value: 3, emoji: "😐", label: "Normale" },
  { value: 4, emoji: "🙂", label: "Bene" },
  { value: 5, emoji: "😄", label: "Ottima" },
];

// Frase di chiusura diversa ogni sera (item 64): scelta dal giorno
// dell'anno, non a caso a ogni apertura — la stessa frase resta tutto il
// giorno, cambia da sola alla mezzanotte. Nessuna chiamata al modello,
// solo un indice su un elenco fisso.
const CLOSING_PHRASES = [
  "Un riepilogo di fine giornata: cosa hai chiuso, cosa è rimasto indietro.",
  "Anche oggi è quasi finita — vediamo com'è andata.",
  "Cinque minuti per mettere ordine prima di staccare.",
  "Che giornata è stata? Guardiamola insieme.",
  "Domani si riparte — ma prima, un bilancio di oggi.",
  "Piccoli passi contano: vediamo quelli di oggi.",
  "Una giornata in più, un rituale in più prima di chiudere.",
  "Fermati un attimo: cosa ti porti via da oggi?",
  "Il giorno è quasi finito — degno di un ultimo sguardo.",
  "Non serve che sia stata perfetta: vediamo com'è andata davvero.",
];
function closingPhraseFor(date) {
  const start = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date - start) / 86400000);
  return CLOSING_PHRASES[dayOfYear % CLOSING_PHRASES.length];
}

// Un rituale che apri tu, quando vuoi — mai un pop-up automatico. Non
// legge/scrive niente finché non lo apri: coerente con "nessuna chiamata
// al caricamento di una pagina" (qui non è nemmeno IA, ma vale lo stesso
// principio di partire solo da un'azione esplicita).
export default function CardChiudiGiornata({ active = true }) {
  // Il giorno in una riga anche a scheda chiusa (abitudini, calorie,
  // spesi oggi): letture piccole e già in cache altrove, ogni 5 minuti
  // solo mentre Review è aperta.
  const [glance, setGlance] = useState(null);
  useAutoRefresh(() => {
    Promise.all([
      cachedFetch("/api/profile?light=1").catch(() => null),
      cachedFetch("/api/habits").catch(() => null),
      cachedFetch("/api/nutrition").catch(() => null),
      cachedFetch("/api/expenses").catch(() => null),
    ]).then(([p, h, n, e]) => {
      const defs = p?.profile?.habits || [];
      const done = defs.filter((d) => isHabitDone(d, h?.habits?.[d.id])).length;
      const kcal = (n?.meals || []).reduce((sum, m) => sum + (m.calories || 0), 0);
      setGlance({ done, total: defs.length, kcal, spent: e?.totals?.today ?? null });
    });
  }, 5 * 60 * 1000, active);

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [habitDefs, setHabitDefs] = useState([]);
  const [habitValues, setHabitValues] = useState({});
  // Umore del giorno (1-5), letto all'apertura e salvato a ogni tocco.
  const [mood, setMood] = useState(null);
  // Gli impegni di domani, per andare a dormire sapendo cosa c'è: dalla
  // stessa risposta del calendario (cachedFetch, condivisa se è fresca).
  const [tomorrow, setTomorrow] = useState(null);
  // Mise en place (5 dic 2026): le cose da portare domani spuntate, ricordate su questo dispositivo per la data di domani
  const [pronte, setPronte] = useState(() => new Set());
  const chiaveDomani = () => { const d = new Date(); d.setDate(d.getDate() + 1); return `jarvis:mise:${d.toDateString()}`; };
  function spunta(id) {
    setPronte((prima) => {
      const s = new Set(prima);
      if (s.has(id)) s.delete(id); else s.add(id);
      try { localStorage.setItem(chiaveDomani(), JSON.stringify([...s])); } catch {}
      return s;
    });
  }

  async function handleOpen() {
    setOpen(true);
    try { setPronte(new Set(JSON.parse(localStorage.getItem(chiaveDomani()) || "[]"))); } catch {}
    setLoading(true);
    setLoadError(false);
    try {
      const [allTasks, profileData, habitsData, moodData] = await Promise.all([
        cachedFetch("/api/tasks"),
        cachedFetch("/api/profile?light=1"),
        cachedFetch("/api/habits"),
        cachedFetch("/api/health/mood").catch(() => ({ mood: null })),
      ]);
      setMood(moodData?.mood ?? null);
      cachedFetch("/api/calendar")
        .then((cal) => {
          const d = new Date();
          d.setDate(d.getDate() + 1);
          const key = d.toDateString();
          setTomorrow((cal.events || []).filter((e) => new Date(e.start).toDateString() === key).sort((a, b) => a.start.localeCompare(b.start)));
        })
        .catch(() => setTomorrow([]));
      setTasks(
        (allTasks || []).filter((t) => !t.completedAt && (t.fascia === "oggi" || t.fascia === "in-ritardo"))
      );
      setHabitDefs(profileData.profile?.habits || []);
      setHabitValues(habitsData.habits || {});
    } catch {
      // Senza questo, un caricamento fallito mostrava liste vuote — cioè
      // "niente rimasto aperto, bel lavoro", che è falso.
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  async function completeTask(id) {
    // la scheda sparisce e la successiva sale sotto il dito: un secondo tocco rapido non deve spuntare anche quella
    bloccaTocchi();
    const removed = tasks.find((t) => t.id === id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      const res = await fetch(`/api/tasks/${id}/complete`, { method: "POST" });
      if (!res.ok) throw new Error("fallito");
      notifyCapture();
    } catch {
      if (removed) setTasks((prev) => (prev.some((t) => t.id === id) ? prev : [...prev, removed]));
      avvisaNonSalvato("il task");
    }
  }

  // Non esiste una fascia "domani" nel modello dati — la più vicina è
  // "questa settimana", la stessa in cui finiscono i task senza scadenza
  // stretta. Rimane una semplificazione onesta finché i task non avranno
  // una data propria.
  async function moveAllTomorrow() {
    const originalTasks = tasks;
    const ids = originalTasks.map((t) => t.id);
    setTasks([]);
    // Una alla volta, non Promise.all: PATCH /api/tasks/[id] calcola la
    // posizione del task nella fascia di destinazione contando quelli già
    // lì (letti all'inizio della SUA richiesta) — lanciate tutte insieme,
    // ognuna leggeva lo stesso stato di partenza e finivano con la
    // STESSA posizione nella stessa fascia (dati sporchi, non solo uno
    // spreco). In sequenza, ognuna vede la posizione lasciata dalla
    // precedente.
    const failedIds = [];
    for (const id of ids) {
      const res = await fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fascia: "questa-settimana" }),
      }).catch(() => null);
      if (!res?.ok) failedIds.push(id);
    }
    if (failedIds.length > 0) {
      avvisaNonSalvato(failedIds.length === 1 ? "un task spostato" : `${failedIds.length} task spostati`);
      // Rimette in vista solo quelli che non sono davvero stati spostati —
      // senza, restavano "spariti" in locale anche se il server li aveva
      // rifiutati.
      setTasks((prev) => [...prev, ...originalTasks.filter((t) => failedIds.includes(t.id))]);
    }
    notifyCapture();
  }

  async function moveTomorrow(id) {
    // anche qui la scheda sparisce sotto il dito
    bloccaTocchi();
    const removed = tasks.find((t) => t.id === id);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      const res = await fetch(`/api/tasks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fascia: "questa-settimana" }),
      });
      if (!res.ok) throw new Error("fallito");
      notifyCapture();
    } catch {
      if (removed) setTasks((prev) => (prev.some((t) => t.id === id) ? prev : [...prev, removed]));
      avvisaNonSalvato("il task");
    }
  }

  const habitsDone = habitDefs.filter((h) => isHabitDone(h, habitValues[h.id])).length;

  function saveMood(value) {
    const previous = mood;
    setMood(value);
    fetch("/api/health/mood", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mood: value }),
    }).then((res) => {
      if (!res.ok) { setMood(previous); avvisaNonSalvato("l'umore"); }
    }).catch(() => { setMood(previous); avvisaNonSalvato("l'umore"); });
  }

  return (
    <div className="card c12" id="card-chiudi-giornata">
      <div className="card-head">
        <h3 className="card-title">Chiudi la giornata</h3>
        {!open && (
          <button className="refresh-btn" onClick={handleOpen} type="button">Apri</button>
        )}
        {open && (
          <button className="refresh-btn" onClick={() => setOpen(false)} type="button">chiudi</button>
        )}
      </div>
      {!open && glance && (
        <div className="closeday-glance">
          <span><b>{glance.done}/{glance.total}</b> abitudini</span>
          <span><b>{glance.kcal}</b> kcal</span>
          {glance.spent != null && <span><b>€ {glance.spent.toLocaleString("it-IT", { maximumFractionDigits: 2 })}</b> oggi</span>}
        </div>
      )}
      {!open && (
        <span className="dim" style={{ fontSize: "12px" }}>
          {closingPhraseFor(new Date())}
        </span>
      )}
      {open && loading && <span className="dim" style={{ fontSize: "12px" }}>Guardo…</span>}
      {open && !loading && loadError && (
        <span className="whatsapp-error">Non sono riuscito a leggere la giornata — <button type="button" className="refresh-btn" onClick={handleOpen}>riprova</button></span>
      )}
      {open && !loading && !loadError && (
        <div className="closeday">
          <div className="closeday-section">
            <div className="closeday-label">Task di oggi ({tasks.length})</div>
            {tasks.length === 0 && (
              <span className="dim" style={{ fontSize: "12px" }}>Niente rimasto aperto — bel lavoro</span>
            )}
            {/* Tutti in una volta: quando restano più task e si sa già che
                oggi non si chiudono, è un tocco invece di N. */}
            {tasks.length > 1 && (
              <button type="button" className="refresh-btn closeday-move-all" onClick={moveAllTomorrow}>
                → sposta tutti a domani
              </button>
            )}
            {tasks.map((t) => (
              <div className={`closeday-task${t.fascia === "in-ritardo" ? " late" : ""}`} key={t.id}>
                <span className="closeday-task-title">{t.title}</span>
                <div className="closeday-task-actions">
                  <button type="button" onClick={() => completeTask(t.id)}>✓ Completa</button>
                  <button type="button" className="ghost" onClick={() => moveTomorrow(t.id)}>→ domani</button>
                </div>
              </div>
            ))}
          </div>
          {tomorrow && (
            <div className="closeday-section">
              <div className="closeday-label">Domani ({tomorrow.length})</div>
              {tomorrow.length === 0 && <span className="dim" style={{ fontSize: "12px" }}>Nessun impegno in calendario</span>}
              {tomorrow.map((e, i) => (
                <div className="closeday-tomorrow" key={i}>
                  <span className="closeday-tomorrow-time">
                    {e.allDay ? "tutto il giorno" : new Date(e.start).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span>{titoloBreve(e.title)}</span>
                </div>
              ))}
              {(() => {
                const lista = cosaPortare(tomorrow);
                if (!lista.length) return null;
                const tutte = lista.flatMap((x) => x.cose);
                const fatte = tutte.filter((c) => pronte.has(c.id)).length;
                return (
                  <div className="closeday-mise">
                    <div className="closeday-label">Da preparare ({fatte}/{tutte.length})</div>
                    {lista.map((x) => (
                      <div key={x.chiave} className="closeday-mise-gruppo">
                        <div className="dim closeday-mise-per">{x.titolo}</div>
                        {x.cose.map((c) => (
                          <label key={c.id} className={`closeday-mise-voce${pronte.has(c.id) ? " pronta" : ""}`}>
                            <input type="checkbox" checked={pronte.has(c.id)} onChange={() => spunta(c.id)} />
                            <span>{c.testo}</span>
                          </label>
                        ))}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}
          <div className="closeday-section">
            <div className="closeday-label">Com'è andata oggi?</div>
            <div className="closeday-mood" role="radiogroup" aria-label="Umore di oggi">
              {MOODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={mood === m.value}
                  className={`closeday-mood-btn${mood === m.value ? " active" : ""}`}
                  title={m.label}
                  onClick={() => saveMood(m.value)}
                >
                  {m.emoji}
                </button>
              ))}
            </div>
          </div>
          <div className="closeday-section">
            <div className="closeday-label">Abitudini ({habitsDone}/{habitDefs.length})</div>
            <div className="closeday-habits">
              {habitDefs.map((h) => (
                <span key={h.id} className={`closeday-habit${isHabitDone(h, habitValues[h.id]) ? " done" : ""}`}>
                  {isHabitDone(h, habitValues[h.id]) ? "✓" : "○"} {h.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

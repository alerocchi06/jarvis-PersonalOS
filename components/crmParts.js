"use client";

import { useState } from "react";
import { FASCE, checklistItems, dependsOnFrom, timeInfoFrom, cardClassName } from "@/lib/crmHelpers";
import Ico from "./Ico";
import { giornoDi, etichetteVisibili } from "@/lib/rimanda";

// I pezzi di interfaccia della schermata Persone/Task (la card di un task, i
// minuti del focus, il campo di una persona), staccati da ScreenCRM.js.

// Una sola card per tutte e quattro le viste, invece di quattro versioni
// leggermente diverse — ognuna nasconde solo il campo già raccontato dal
// gruppo che la contiene (la vista "Per persona" non ripete la persona,
// ecc.), il resto del contesto (persona/progetto/fascia) resta visibile
// ovunque non sia già ovvio da dove la card si trova.
export const RECURRENCE_LABELS = { daily: "ogni giorno", weekly: "ogni settimana", monthly: "ogni mese" };


export function TaskCard({ t, hide = [], onPointerDown, onClick, onComplete, onSkip, allTasks = [] }) {
  const showPersona = !hide.includes("persona") && t.persona;
  const showProgetto = !hide.includes("progetto") && t.progetto;
  const showFascia = !hide.includes("fascia");
  const fasciaLabel = FASCE.find((f) => f.id === t.fascia)?.label;
  const checks = checklistItems(t.note);
  const checksDone = checks.filter((c) => c.done).length;
  const dependsOn = dependsOnFrom(t.note);
  // "Dipende da" resta testo libero (può riferirsi a qualcosa che non è
  // un task, es. "prenotare il volo" fatto altrove) — ma quando il testo
  // combacia con il titolo di un task vero (a meno di maiuscole/spazi), il
  // bollino mostra lo stato vero invece di restare muto per sempre.
  const dependsOnTask = dependsOn
    ? allTasks.find((o) => o.id !== t.id && (o.title || "").trim().toLowerCase() === dependsOn.trim().toLowerCase())
    : null;
  const dependsOnDone = dependsOnTask ? Boolean(dependsOnTask.completedAt) : null;
  const timeInfo = timeInfoFrom(t.note);
  return (
    <div
      className={cardClassName(t)}
      data-task-id={t.id}
      onPointerDown={onPointerDown ? (e) => onPointerDown(e, t) : undefined}
      onClick={onClick ? () => onClick(t.id) : undefined}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(t.id); } } : undefined}
    >
      <div className="ctitle-row">
        {/* Cerchietto ✓: chiude il task da qui, senza aprire il pannello.
            pointerdown fermato perché la carta non parta a trascinarsi. */}
        {onComplete && (
          <button
            type="button"
            className="crm-card-done"
            aria-label={`Completa «${t.title}»`}
            title="Completa"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onComplete(t.id);
            }}
          >
            ✓
          </button>
        )}
        <div className="ctitle">{t.title}</div>
      </div>
      {(showPersona || showProgetto || showFascia || checks.length > 0 || t.recurrence || dependsOn || timeInfo || (t.tags || []).length > 0 || t.fascia === "in-ritardo") && (
        <div className="ctags">
          {checks.length > 0 && (
            <span className={`cchecks${checksDone === checks.length ? " all" : ""}`} title="Voci della checklist nella nota"><Ico name="checklist" emoji="☑" /> {checksDone}/{checks.length}</span>
          )}
          {showPersona && <span className="cperson">{t.persona}</span>}
          {showProgetto && <span className="cproject">{t.progetto}</span>}
          {showFascia && <span className="cfascia">{fasciaLabel}</span>}
          {/* Ricorrente: si vede sulla carta, non solo aprendo il pannello. */}
          {t.recurrence && (
            <span className="crecurrence" title={`Si ripresenta ${RECURRENCE_LABELS[t.recurrence] || t.recurrence}`}>
              ↻ {RECURRENCE_LABELS[t.recurrence] || t.recurrence}
            </span>
          )}
          {dependsOn && (
            <span
              className={`cdepends${dependsOnDone === true ? " resolved" : ""}`}
              title={
                dependsOnDone === true
                  ? `«${dependsOn}» è già completato — puoi andare avanti`
                  : dependsOnDone === false
                  ? `Ancora aperto: «${dependsOn}»`
                  : `Va fatto dopo «${dependsOn}»`
              }
            >
              {dependsOnDone === true ? "✓" : <Ico name="link" emoji="⛓" />} dopo: {dependsOn}
            </span>
          )}
          {timeInfo && (
            <span className="ctime" title="Tempo reale / stimato"><Ico name="clock" emoji="⏱" /> {timeInfo.actual}/{timeInfo.estimate} min</span>
          )}
          {/* Etichette libere (item 58): esistevano già (autocompletamento
              nel pannello di modifica), ma non si vedevano sulla carta
              senza aprirlo — ora un piccolo bollino per tag. */}
          {/* rimandato a un giorno preciso (idea 26, lib/rimanda.js): un bollino con il giorno al posto dell'etichetta tecnica */}
          {t.fascia === "in-ritardo" && !t.completedAt && <span className="critardo">in ritardo</span>}
          {giornoDi(t) && (
            <span className="cgiorno" title="Rimandato a questo giorno">📅 {new Date(`${giornoDi(t)}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric" })}</span>
          )}
          {etichetteVisibili(t.tags).map((tag) => (
            <span className="ctag" key={tag}>#{tag}</span>
          ))}
          {t.recurrence && onSkip && (
            <button
              type="button"
              className="cskip"
              title="Salta questa volta — non conta come fatto, ma non resta bloccato"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); onSkip(t.id); }}
            >
              ⏭ salta
            </button>
          )}
        </div>
      )}
    </div>
  );
}


// I due −/+ per i minuti, identici nel pannello e a schermo intero: cambia
// solo la classe del contenitore, che li dispone diversamente.
export function FocusMinutes({ className, minutes, onChange }) {
  return (
    <div className={className}>
      <button type="button" onClick={() => onChange(minutes - 5)} aria-label="Togli 5 minuti">−</button>
      <input
        type="number"
        min="1"
        max="180"
        value={minutes}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="dim">min</span>
      <button type="button" onClick={() => onChange(minutes + 5)} aria-label="Aggiungi 5 minuti">+</button>
    </div>
  );
}


// Un dato della persona che si modifica sul posto: chiuso mostra il valore,
// un clic lo apre, ✓ salva e ✕ annulla. Sempre e solo su richiesta — il
// telefono in particolare serve ad aprire WhatsApp con un messaggio già
// scritto (auguri, un debito da ricordare), mai a inviare da solo: preme
// invia la persona.
export function PersonField({ name, value, onSave, type, placeholder, icon, addLabel, editTitle, format }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || "");
  const [saving, setSaving] = useState(false);
  // la bozza si riempie all'apertura: il valore arriva dopo il primo disegno, e un ✓ sul campo vuoto cancellava il dato
  function apri() { setDraft(value || ""); setEditing(true); }

  if (editing) {
    return (
      <span className="crm-person-chip-edit" onClick={(e) => e.stopPropagation()}>
        <input
          type={type}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          autoFocus
        />
        <button
          type="button"
          disabled={saving}
          aria-label="Salva"
          onClick={async () => {
            setSaving(true);
            await onSave(name, draft || null);
            setSaving(false);
            setEditing(false);
          }}
        >
          ✓
        </button>
        <button type="button" onClick={() => setEditing(false)} aria-label="Annulla">✕</button>
      </span>
    );
  }

  if (value) {
    return (
      <span
        className="crm-person-chip"
        role="button"
        tabIndex={0}
        onClick={apri}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); apri(); } }}
        title={editTitle}
      >
        {icon} {format ? format(value) : value}
      </span>
    );
  }

  return (
    <span
      className="crm-person-chip-add"
      role="button"
      tabIndex={0}
      onClick={() => setEditing(true)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setEditing(true); } }}
    >
      {addLabel}
    </span>
  );
}

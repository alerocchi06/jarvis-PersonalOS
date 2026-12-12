"use client";

import { FocusMinutes } from "./crmParts";
import PattoTask from "./PattoTask";
import { FASCE, PERIODI, checklistItems, dependsOnFrom, fmtClock, noteWithDependsOn, noteWithTimeInfo, timeInfoFrom } from "@/lib/crmHelpers";

// Il pannello di dettaglio di un task (titolo, nota con i passi, fascia, persona, progetto, dipendenze, tempo, etichette). Solo la parte che si vede: stato e azioni restano in components/ScreenCRM.js e arrivano come props
// (spostata il 4 dic 2026, step "spezzare la pagina Task": il file era di 1.290 righe).
export default function TaskPannello({ applyTagSuggestion, appointmentDate, appointmentTime, convertToAppointment, convertingToAppointment, focusMinutes, focusRunning, focusSeconds, form, handleComplete, handleDelete, handleTimerStop, panelRef, saveForm, schedulingAppointment, selectedId, setAppointmentDate, setAppointmentTime, setFocusDuration, setFocusImmersive, setFocusRunning, setFocusSeconds, setForm, setRimanda, setSchedulingAppointment, setSelectedId, setTagFocused, setTimerStartedAt, sheetDragRef, tagFocused, tagSuggestionsFor, tasks, timerStartedAt, toggleChecklist }) {
  return (
    <>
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
              // lo scorrimento non toglie il cursore dal campo: senza questo il testo appena scritto non veniva salvato
              document.activeElement?.blur?.();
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
            {/* Sotto-task (idea 16): un passo nuovo senza dover sapere il trucco del trattino nella nota */}
            <form className="crm-passo-nuovo" onSubmit={(e) => {
              e.preventDefault();
              const campo = e.currentTarget.elements.passo;
              const testo = campo.value.trim();
              if (!testo) return;
              const note = `${(form.note || "").replace(/\s+$/, "")}${form.note?.trim() ? "\n" : ""}- [ ] ${testo}`;
              campo.value = "";
              saveForm({ note });
            }}>
              <input name="passo" type="text" placeholder="+ aggiungi un passo" aria-label="Aggiungi un passo al task" />
            </form>
          </div>

          {/* Rimanda furbo (idea 26): propone il giorno meno pieno dei prossimi sette */}
          {!form.completedAt && (
            <button type="button" className="crm-rimanda-btn" onClick={() => setRimanda(form)}>⏩ Rimanda a un giorno…</button>
          )}
          {/* Patto con te stesso (dic 2026, components/PattoTask.js): serve un giorno */}
          <PattoTask form={form} saveForm={saveForm} setForm={setForm} />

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
    </>
  );
}

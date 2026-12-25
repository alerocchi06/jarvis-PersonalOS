"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey } from "@/lib/date";
import { fraseReview } from "@/lib/reviewFrase";
import CardChiudiGiornata from "./CardChiudiGiornata";
import CardSettimana from "./CardSettimana";
import Ico from "./Ico";
import { haFunzione } from "@/lib/app";
import { avvisaNonSalvato } from "@/lib/avviso";
import TitoloGrande from "./TitoloGrande";

const CardBilancioOre = dynamic(() => import("./CardBilancioOre"), { ssr: false });
const CardLetture = dynamic(() => import("./CardLetture"), { ssr: false });
const CardViaggi = dynamic(() => import("./CardViaggi"), { ssr: false });
const CardDocumenti = dynamic(() => import("./CardDocumenti"), { ssr: false });

// Etichette libere su una nota (item 58) — stessa convenzione già usata
// per i task (dependsOn, timeInfo in ScreenCRM.js): una riga finale nel
// testo stesso, "🏷️ tag1, tag2", niente colonna nuova (vedi il commento
// su updateMemoryText in lib/store.js).
const TAGS_RE = /^🏷️ (.+)$/m;
function tagsFrom(text) {
  const m = (text || "").match(TAGS_RE);
  return m ? m[1].split(",").map((t) => t.trim()).filter(Boolean) : [];
}
function textWithoutTags(text) {
  return (text || "").split("\n").filter((l) => !TAGS_RE.test(l)).join("\n").trim();
}
function noteWithTags(text, tags) {
  const lines = textWithoutTags(text).split("\n");
  const clean = [...new Set(tags.map((t) => t.trim()).filter(Boolean))];
  if (clean.length) lines.push(`🏷️ ${clean.join(", ")}`);
  return lines.join("\n").trim();
}

function formatWhen(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("it-IT", { day: "2-digit", month: "short" }) + " · " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}

// Una nota in Memoria che nomina una persona già nota altrove (un task o un
// saldo in Debiti e crediti) non deve restare sepolta — ma il collegamento
// resta un'evidenziazione cliccabile, aperta da te, non un salto automatico
// da qualche parte. Solo il primo nome noto trovato in ogni nota, per non
// affollare il testo di link.
function highlightKnownPerson(text, knownPeople, onOpenPerson) {
  for (const name of knownPeople) {
    const idx = text.toLowerCase().indexOf(name.toLowerCase());
    if (idx === -1) continue;
    return [
      text.slice(0, idx),
      <span
        key="match"
        className="memoria-person-tag"
        role="button"
        tabIndex={0}
        onClick={() => onOpenPerson(name)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpenPerson(name); } }}
        title={`Vedi tutto quello che riguarda ${name}`}
      >
        {text.slice(idx, idx + name.length)}
      </span>,
      text.slice(idx + name.length),
    ];
  }
  return text;
}

// Review si è ridotta a quello che serve davvero: il rituale di fine
// giornata e le note libere in memoria. Completati/in ritardo/priorità
// della settimana e gli osservazioni/suggerimenti del modello (dietro
// pulsante, mai da soli) sono stati tolti perché non venivano più usati —
// via anche le rotte che li servivano (api/review, api/insights,
// api/suggestions) e i moduli dietro (lib/insights.js, lib/suggestions.js).
export default function ScreenReview({ active, onOpenPerson }) {
  const [memory, setMemory] = useState([]);
  const [memoryLoading, setMemoryLoading] = useState(true);
  const [knownPeople, setKnownPeople] = useState([]);
  const [filter, setFilter] = useState("");
  const [week, setWeek] = useState(null);

  useAutoRefresh(() => {
    // la stessa lettura della scheda "La tua settimana" (cache condivisa): serve solo alla frase in cima
    cachedFetch("/api/review/week", { ttlMs: 60000 }).then(setWeek).catch(() => {});
    cachedFetch("/api/memoria", { ttlMs: 90000 })
      .then(setMemory)
      .catch(() => {})
      .finally(() => setMemoryLoading(false));
    // Nomi già noti a Jarvis altrove — solo per riconoscere una menzione
    // in una nota, mai per andarli a cercare da soli.
    Promise.all([
      cachedFetch("/api/tasks").catch(() => []),
      cachedFetch("/api/debts").catch(() => []),
    ]).then(([tasks, debts]) => {
      const names = [...new Set([...(tasks || []).map((t) => t.persona), ...(debts || []).map((d) => d.persona)])]
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);
      setKnownPeople(names);
    });
  }, 90000, active);

  // Come per spese e task: la nota sparisce subito, "Annulla" per cinque
  // secondi, la cancellazione vera parte allo scadere (o se si mette via
  // l'app).
  const [pendingDelete, setPendingDelete] = useState(null); // { note, timer } | null
  function flushDelete({ note, timer }, keepalive = false) {
    clearTimeout(timer);
    fetch(`/api/memoria/${note.id}`, { method: "DELETE", keepalive })
      .then((res) => { if (!res.ok) throw new Error("fallito"); })
      .catch(() => {
        // non cancellata sul server: ricompare qui, invece di sparire solo su questo schermo
        setMemory((prev) => (prev.some((m) => m.id === note.id) ? prev : [note, ...prev]));
        avvisaNonSalvato("la nota cancellata");
      });
  }
  function removeNote(note) {
    if (pendingDelete) flushDelete(pendingDelete);
    setMemory((prev) => prev.filter((m) => m.id !== note.id));
    const timer = setTimeout(() => {
      setPendingDelete((cur) => (cur?.note.id === note.id ? null : cur));
      flushDelete({ note });
    }, 5000);
    setPendingDelete({ note, timer });
  }
  function undoDelete() {
    if (!pendingDelete) return;
    clearTimeout(pendingDelete.timer);
    const { note } = pendingDelete;
    setPendingDelete(null);
    setMemory((prev) => (prev.some((m) => m.id === note.id) ? prev : [note, ...prev].sort((a, b) => b.createdAt.localeCompare(a.createdAt))));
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

  // Etichette libere: un tocco sulla riga apre un campo di testo con le
  // etichette attuali (separate da virgola), Invio o blur riscrive la
  // nota via PATCH — ottimistico, come il resto della scheda.
  const [editingTagsId, setEditingTagsId] = useState(null);
  const [tagsDraft, setTagsDraft] = useState("");
  function startTagsEdit(note) {
    setTagsDraft(tagsFrom(note.text).join(", "));
    setEditingTagsId(note.id);
  }
  async function saveTags(note) {
    setEditingTagsId(null);
    const tags = tagsDraft.split(",").map((t) => t.trim()).filter(Boolean);
    const nextText = noteWithTags(note.text, tags);
    if (nextText === note.text) return;
    const previous = note.text;
    setMemory((prev) => prev.map((m) => (m.id === note.id ? { ...m, text: nextText } : m)));
    const res = await fetch(`/api/memoria/${note.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: nextText }),
    }).catch(() => null);
    if (!res || !res.ok) {
      setMemory((prev) => prev.map((m) => (m.id === note.id ? { ...m, text: previous } : m)));
      avvisaNonSalvato("le etichette della nota");
    }
  }

  const visibleMemory = filter.trim()
    ? memory.filter((m) => (m.text || "").toLowerCase().includes(filter.trim().toLowerCase()))
    : memory;

  return (
    <section id="screen-review" className={`screen${active ? " active" : ""}`}>
      <TitoloGrande>Review</TitoloGrande>
      <header className="corpo-testa">
        <h1 className="home-frase">{memoryLoading ? " " : fraseReview(memory, getTodayKey(), week)}</h1>
      </header>
      <div className="grid review-grid">
        <CardChiudiGiornata active={active} />
        <CardSettimana active={active} />
        <CardBilancioOre active={active} />
        <CardLetture active={active} />
        <CardViaggi active={active} />
        {haFunzione("documenti") && <CardDocumenti />}
        <div className="card c12" id="card-note-idee">
          <div className="card-head">
            <h3 className="card-title">Note e idee</h3>
            {/* Filtro locale: scrive solo su quello che è già stato letto,
                nessuna chiamata al server mentre si digita. */}
            {memory.length > 2 && (
              <input
                className="review-filter"
                type="text"
                placeholder="Filtra…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            )}
          </div>
          {pendingDelete && (
            <div className="undo-toast" role="status">
              <span>Nota eliminata</span>
              <button type="button" onClick={undoDelete}>Annulla</button>
            </div>
          )}
          <div className="review-list">
            {!memoryLoading && memory.length === 0 && (
              <span className="dim" style={{ fontSize: "12px" }}>Nessuna nota catturata di recente</span>
            )}
            {filter.trim() && visibleMemory.length === 0 && (
              <span className="dim" style={{ fontSize: "12px" }}>Nessuna nota con «{filter.trim()}»</span>
            )}
            {visibleMemory.map((m) => {
              const displayText = textWithoutTags(m.text);
              const tags = tagsFrom(m.text);
              return (
                <div className="review-item" key={m.id}>
                  <div>
                    <Ico name="note" emoji="💭" /> {onOpenPerson ? highlightKnownPerson(displayText, knownPeople, onOpenPerson) : displayText}
                    <span className="dim" style={{ fontSize: "11px", marginLeft: "8px" }}>{formatWhen(m.createdAt)}</span>
                    <button type="button" className="review-item-remove" onClick={() => removeNote(m)} aria-label="Elimina nota" title="Elimina nota">✕</button>
                  </div>
                  {editingTagsId === m.id ? (
                    <input
                      autoFocus
                      className="review-tags-input"
                      value={tagsDraft}
                      onChange={(e) => setTagsDraft(e.target.value)}
                      onBlur={() => saveTags(m)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); saveTags(m); }
                        if (e.key === "Escape") setEditingTagsId(null);
                      }}
                      placeholder="etichette separate da virgola"
                    />
                  ) : (
                    <div
                      className="review-tags-row"
                      role="button"
                      tabIndex={0}
                      onClick={() => startTagsEdit(m)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); startTagsEdit(m); } }}
                    >
                      {tags.map((t) => <span className="review-tag" key={t}>#{t}</span>)}
                      <span className="review-tags-add">{tags.length ? "modifica" : "+ etichetta"}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

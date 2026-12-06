"use client";

import { useEffect, useMemo, useRef, useState } from "react";

// La palette dei comandi sul computer (6 dic 2026, brainstorming "il PC da miliardi": il comando rapido che FA le cose, come Raycast).
// Si apre con ⌘K (o cliccando la ricerca): scrivi e trovi, nella stessa lista, i comandi (vai a una sezione, nuovo task, segna una spesa,
// chiedi a un agente…) e i risultati della ricerca di sempre. Frecce per scegliere, Invio per eseguire, Esc per chiudere.
// Riceve già tutto da TopBar.js: nessuna lettura sua, nessuna chiamata al modello.
const parole = (t) => String(t || "").toLowerCase().split(/\s+/).filter(Boolean);
const combacia = (c, q) => { const hay = `${c.etichetta} ${c.gruppo} ${c.chiavi || ""}`.toLowerCase(); return parole(q).every((p) => hay.includes(p)); };

export default function PaletteComandi({ aperta, onChiudi, comandi, query, setQuery, risultati, onRisultato, icona, evidenzia, sem, onSignificato }) {
  const [indice, setIndice] = useState(0);
  const inputRef = useRef(null);
  const q = query.trim();
  const trovati = useMemo(() => (q ? comandi.filter((c) => combacia(c, q)) : comandi.slice(0, 9)), [comandi, q]);
  const voci = useMemo(() => [...trovati.map((c) => ({ tipo: "comando", c })), ...(q.length >= 2 ? risultati.map((r) => ({ tipo: "risultato", r })) : [])], [trovati, risultati, q]);
  useEffect(() => { setIndice(0); }, [query]);
  useEffect(() => { if (aperta) setTimeout(() => inputRef.current?.focus(), 0); }, [aperta]);
  useEffect(() => { document.getElementById("palette-voce-attiva")?.scrollIntoView({ block: "nearest" }); }, [indice]);
  if (!aperta) return null;

  function esegui(v) {
    if (!v) return;
    onChiudi();
    if (v.tipo === "comando") v.c.esegui(); else onRisultato(v.r);
  }
  function tasto(e) {
    if (e.key === "Escape") { e.preventDefault(); onChiudi(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setIndice((i) => (voci.length ? (i + 1) % voci.length : 0)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndice((i) => (voci.length ? (i - 1 + voci.length) % voci.length : 0)); }
    else if (e.key === "Enter") { e.preventDefault(); esegui(voci[Math.min(indice, voci.length - 1)]); }
  }
  let ultimoGruppo = null;
  return (
    <div className="palette-fondo" onMouseDown={onChiudi} role="presentation">
      <div className="palette" role="dialog" aria-modal="true" aria-label="Comandi e ricerca" onMouseDown={(e) => e.stopPropagation()}>
        <input ref={inputRef} className="palette-input" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={tasto} placeholder="Cosa vuoi fare? Cerca, vai a, chiedi a un agente…" aria-label="Cosa vuoi fare" autoComplete="off" spellCheck={false} />
        <div className="palette-lista" role="listbox">
          {voci.length === 0 && <div className="palette-vuoto">Niente trovato per «{q}»{q.length >= 3 ? "." : ""}</div>}
          {voci.map((v, i) => {
            const gruppo = v.tipo === "comando" ? v.c.gruppo : "Risultati";
            const titolo = gruppo !== ultimoGruppo ? <div className="palette-gruppo" key={`g-${gruppo}-${i}`}>{gruppo}</div> : null;
            ultimoGruppo = gruppo;
            const attiva = i === Math.min(indice, voci.length - 1);
            return (
              <div key={v.tipo === "comando" ? `c-${v.c.id}` : `r-${i}`} style={{ display: "contents" }}>
                {titolo}
                <button type="button" role="option" aria-selected={attiva} id={attiva ? "palette-voce-attiva" : undefined} className={`palette-voce${attiva ? " attiva" : ""}`} onMouseMove={() => setIndice(i)} onClick={() => esegui(v)}>
                  <span className="palette-icona" aria-hidden="true">{v.tipo === "comando" ? v.c.icona : icona(v.r)}</span>
                  <span className="palette-testo">
                    <span className="palette-titolo">{v.tipo === "comando" ? v.c.etichetta : evidenzia(v.r.title, q)}</span>
                    {v.tipo === "risultato" && v.r.subtitle && <small>{evidenzia(v.r.subtitle, q)}</small>}
                  </span>
                  {v.tipo === "comando" && v.c.hint && <span className="palette-hint">{v.c.hint}</span>}
                </button>
              </div>
            );
          })}
          {q.length >= 3 && (
            <div className="palette-sem">
              <button type="button" onClick={onSignificato} disabled={sem?.stato === "lavoro"}>{sem?.stato === "lavoro" ? "Cerco…" : "Cerca per significato"}</button>
              {sem?.testo && <span>{sem.testo}</span>}
            </div>
          )}
        </div>
        <div className="palette-piede"><span><kbd>↑</kbd><kbd>↓</kbd> scegli</span><span><kbd>↵</kbd> esegui</span><span><kbd>esc</kbd> chiudi</span></div>
      </div>
    </div>
  );
}

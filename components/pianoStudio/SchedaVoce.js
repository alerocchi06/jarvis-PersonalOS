"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { giornoScritto, intervalloDelTesto, partiDelTesto, elencoDelTesto, partiDellElenco, puoSpostare } from "@/lib/pianoStudioModifica";

// La scheda di una voce (la matita): fatto a metà con un cursore da trascinare, sposta a una data (anche da tastiera), cambia il
// testo, togli. Ogni scelta va nelle "modifiche non salvate": si salvano tutte insieme col pulsante Salva.
export default function SchedaVoce({ voce, giorno, ctx, aggiungi, onChiudi }) {
  const base = { da: giornoScritto(voce, giorno), materia: voce.materia, testo: voce.testo };
  const r = intervalloDelTesto(voce.testo);
  const el = r ? null : elencoDelTesto(voce.testo);   // "Sett. 9, 10 e 11": una spunta per ciascuna
  const meta0 = r ? Math.floor((r.s + r.e - 1) / 2) : 0;
  const [fino, setFino] = useState(meta0);
  const [numeri, setNumeri] = useState([]);
  const partiEl = el ? partiDellElenco(voce.testo, numeri) : null;
  const [quando, setQuando] = useState(giorno);
  const [fascia, setFascia] = useState(voce.fascia || "");
  const [testo, setTesto] = useState(voce.testo);
  const [nota, setNota] = useState(voce.nota || "");
  const [errore, setErrore] = useState("");
  const fatta = voce.stato === "fatto";
  const parti = r ? partiDelTesto(voce.testo, fino) : null;
  const stessoPosto = quando === giorno && (fascia || null) === (voce.fascia || null);
  const motivo = stessoPosto ? "È già qui" : puoSpostare(voce, quando, ctx);
  const prova = (op) => { const e = aggiungi(op); if (e) setErrore(e); else onChiudi(); };
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onChiudi(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);
  // disegnata direttamente nel <body>: la card del piano ha un transform, e un elemento "fixed" dentro di lei starebbe
  // fermo rispetto alla card invece che allo schermo
  return createPortal(
    <div className="ps-scheda-fondo" onClick={onChiudi}>
      <div className="ps-scheda" role="dialog" aria-modal="true" aria-label={`Modifica ${voce.materia} ${voce.testo}`} onClick={(e) => e.stopPropagation()}>
        <div className="ps-scheda-testa">
          <span><b>{voce.materia}</b> {voce.testo}</span>
          <button type="button" className="ps-x" aria-label="Chiudi" onClick={onChiudi}>×</button>
        </div>
        {errore && <p className="dz-bozza-errore" role="alert">{errore}</p>}
        {r && !fatta && (
          <section className="ps-scheda-parte">
            <h4>Fatto a metà</h4>
            <p className="dim">Trascina il cursore fin dove sei arrivato: quella parte diventa fatta, il resto resta da fare e scorre con le altre voci.</p>
            <input type="range" className="ps-meta-cursore" min={r.s} max={r.e - 1} value={fino} onChange={(e) => setFino(Number(e.target.value))} aria-label="Fin dove sei arrivato" aria-valuetext={parti ? `fatto ${parti.fatta}, resta ${parti.resto}` : undefined} />
            <div className="ps-meta-esito" aria-live="polite"><span className="ps-meta-fatta">✓ {parti?.fatta}</span><span className="ps-meta-resto">resta {parti?.resto}</span></div>
            <div className="dz-bozza-azioni">
              <button type="button" onClick={() => setFino(meta0)}>Ricomincia</button>
              <button type="button" className="primario" onClick={() => prova({ tipo: "meta", ...base, fino })}>Fatto fino a {fino}</button>
            </div>
          </section>
        )}
        {el && !fatta && (
          <section className="ps-scheda-parte">
            <h4>Fatto a metà</h4>
            <p className="dim">Spunta le parti che hai fatto: diventano fatte, le altre restano da fare e scorrono con le altre voci.</p>
            <div className="ps-scheda-riga" role="group" aria-label="Parti fatte">
              {el.numeri.map((n) => (
                <label key={n} className="ps-elenco-voce"><input type="checkbox" checked={numeri.includes(n)} onChange={() => setNumeri((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n]))} /> {n}</label>
              ))}
            </div>
            <div className="ps-meta-esito" aria-live="polite">{partiEl ? <><span className="ps-meta-fatta">✓ {partiEl.fatta}</span><span className="ps-meta-resto">resta {partiEl.resto}</span></> : <span className="dim">Scegli almeno una parte, non tutte.</span>}</div>
            <div className="dz-bozza-azioni">
              <button type="button" onClick={() => setNumeri([])}>Ricomincia</button>
              <button type="button" className="primario" disabled={!partiEl} onClick={() => prova({ tipo: "meta", ...base, numeri })}>Segna fatte</button>
            </div>
          </section>
        )}
        {!fatta && (
          <section className="ps-scheda-parte">
            <h4>Sposta</h4>
            <p className="dim">Oppure trascina la voce sul giorno che vuoi, nel calendario.</p>
            <div className="ps-scheda-riga">
              <input type="date" value={quando} min={ctx.oggi} max={ctx.fine || undefined} onChange={(e) => setQuando(e.target.value)} aria-label="Nuovo giorno" />
              <select value={fascia} onChange={(e) => setFascia(e.target.value)} aria-label="Momento della giornata">
                <option value="">come prima</option>
                <option value="mattina">mattina</option>
                <option value="pomeriggio">pomeriggio</option>
              </select>
              <button type="button" className="primario" disabled={motivo !== true} onClick={() => prova({ tipo: "sposta", ...base, a: quando, fascia: fascia || null })}>Sposta</button>
            </div>
            {motivo !== true && !stessoPosto && <p className="dz-bozza-errore">{motivo}</p>}
          </section>
        )}
        <section className="ps-scheda-parte">
          <h4>Testo</h4>
          <div className="ps-scheda-riga">
            <input type="text" value={testo} maxLength={120} onChange={(e) => setTesto(e.target.value)} aria-label="Testo della voce" />
            <button type="button" disabled={!testo.trim() || testo.trim() === voce.testo} onClick={() => prova({ tipo: "testo", ...base, nuovo: testo })}>Cambia</button>
          </div>
        </section>
        <section className="ps-scheda-parte">
          <h4>Nota</h4>
          <div className="ps-scheda-riga">
            <input type="text" value={nota} maxLength={120} placeholder="es. pag. 50 difficile" onChange={(e) => setNota(e.target.value)} aria-label="Nota breve sulla voce" />
            <button type="button" disabled={nota.trim() === (voce.nota || "").trim()} onClick={() => prova({ tipo: "nota", ...base, nota })}>
              {nota.trim() ? "Salva" : "Togli"}
            </button>
          </div>
        </section>
        <section className="ps-scheda-parte ps-scheda-fondo-azioni">
          {voce.fisso && !fatta && <button type="button" className="ps-scheda-fila" onClick={() => prova({ tipo: "fila", ...base })}>Rimettila in fila (torna a scorrere con le altre)</button>}
          <button type="button" className="ps-scheda-togli" onClick={() => prova({ tipo: "togli", ...base })}>Togli dal piano</button>
        </section>
      </div>
    </div>,
    document.body,
  );
}

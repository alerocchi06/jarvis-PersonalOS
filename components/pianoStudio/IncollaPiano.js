"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { leggiPianoScritto } from "@/lib/pianoScritto";
import { applicaOperazioni, importaPiano } from "@/lib/pianoStudioModifica";
import { useDueTocchi } from "@/lib/dueTocchi";

const CHIAVE = "jarvis:incolla-piano";
const giorno = k => k.split("-").reverse().join("/");
const pulsante = { minHeight: 40, minWidth: 40 };
const quantita = n => n === 1 ? "1 voce" : n + " voci";

export default function IncollaPiano({ plan, ops, ctx, aggiungiTutte, onChiudi, onCrea }) {
  const [testo, setTesto] = useState(() => {
    try { return localStorage.getItem(CHIAVE) || ""; } catch { return ""; }
  });
  const [modo, setModo] = useState("aggiungi");
  const [errore, setErrore] = useState("");
  const [memoria, setMemoria] = useState(true);
  const conferma = useDueTocchi(6000);
  useEffect(() => {
    const esc = e => { if (e.key === "Escape") onChiudi(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);

  function scrivi(valore) {
    setTesto(valore);
    setErrore("");
    try {
      if (valore) localStorage.setItem(CHIAVE, valore);
      else localStorage.removeItem(CHIAVE);
      setMemoria(true);
    } catch { setMemoria(false); }
  }

  const mancaPiano = !plan?.materie?.length;
  const anteprima = useMemo(() => {
    if (mancaPiano) return null;
    const { voci, scartate } = leggiPianoScritto(testo, plan);
    const base = applicaOperazioni(plan, ops, ctx);
    const risultato = base.errore ? base : importaPiano(base.plan, { modo, voci }, ctx);
    return { ...risultato, voci, scartate };
  }, [testo, plan, ops, ctx, modo, mancaPiano]);

  const pronto = anteprima?.op && !anteprima.scartate.length;
  const sostituisce = modo !== "aggiungi";
  function prepara() {
    if (!pronto || (sostituisce && !conferma.chiedi(anteprima))) return;
    const err = aggiungiTutte([anteprima.op]);
    if (err) { setErrore(err); return; }
    scrivi("");
    onChiudi();
  }

  return createPortal(
    <div className="ps-scheda-fondo" onClick={onChiudi}>
      <div className="ps-scheda ps-incolla" role="dialog" aria-modal="true" aria-label="Incolla un piano scritto"
        style={{ overflowWrap: "anywhere" }} onClick={e => e.stopPropagation()}>
        <div className="ps-scheda-testa" style={{ alignItems: "center" }}>
          <b>Incolla un piano scritto</b>
          <button type="button" className="ps-ghost" style={pulsante} aria-label="Chiudi" onClick={onChiudi}>×</button>
        </div>
        {mancaPiano ? (
          <div>
            <p>Prima crea il piano con le date e le materie da importare. Poi riapri Incolla.</p>
            <button type="button" className="ps-ghost" style={pulsante} onClick={onCrea}>Crea il piano</button>
          </div>
        ) : (
          <>
            <select aria-label="Come importare" value={modo} onChange={e => { setModo(e.target.value); setErrore(""); }}
              style={{ width: "100%", minHeight: 44, padding: 8, fontSize: 16, color: "var(--text)", background: "var(--bg-card)", borderRadius: 10 }}>
              <option value="aggiungi">Aggiungi al piano</option>
              <option value="giorni">Sostituisci i giorni indicati</option>
              <option value="tutto">Sostituisci tutto il piano</option>
            </select>
            <p style={{ marginBlock: 8 }}>{modo === "tutto" ? "Tutte le attività e le spunte saranno sostituite. Restano date, materie e giorni liberi."
              : modo === "giorni" ? "Cambiano solo le date scritte nel testo, comprese le relative spunte."
              : "Le attività esistenti restano nel piano."}
              {!Object.keys(plan.manuali || {}).length && " Il calendario passerà alla modalità manuale."}</p>
            <p className="dim">Dal {giorno(plan.da)} al {giorno(ctx.fine || plan.a)} · {plan.materie.map(m => m.nome).join(", ")}</p>
            <textarea value={testo} onChange={e => scrivi(e.target.value)} rows={5} style={{ fontSize: 16 }}
              placeholder={"19 dicembre\nFisica: Ottica (mattina)\n20/12 Analisi 1: Integrali"} aria-label="Piano da incollare" />
            {!memoria && <p role="alert">Non posso conservare il testo su questo dispositivo. Copialo prima di chiudere.</p>}
            {memoria && testo && <p className="dim">Se chiudi, ritrovi il testo su questo dispositivo.</p>}
            {testo.trim() && <>
              <p role="status" style={{ marginBlock: 8 }}>
                {pronto ? quantita(anteprima.voci.length) + " da inserire" : "Importazione bloccata. Correggi le righe segnalate."}
              </p>
              <ul className="ps-incolla-anteprima">
                {anteprima.scartate.map((r,i) => <li key={"s"+i} className="no">✗ Verifica data, materia e formato · {r}</li>)}
                {anteprima.voci.map((v,i) => {
                  const e = anteprima.errori?.[i];
                  return <li key={i} className={e ? "no" : "si"}>{e ? "✗" : "✓"} {giorno(v.a)} · <b>{v.materia}</b> {v.testo}{v.fascia && " (" + v.fascia + ")"}{e && " — " + e}</li>;
                })}
              </ul>
              {!anteprima.scartate.length && !anteprima.errori && anteprima.errore && <p role="alert">{anteprima.errore}</p>}
              {pronto && sostituisce && <details>
                <summary style={{ minHeight: 40, cursor: "pointer" }}>{quantita(anteprima.rimosse.length)} da rimuovere</summary>
                <ul className="ps-incolla-anteprima">{anteprima.rimosse.map((v,i) => <li key={i}>{giorno(v.a)} · {v.materia} · {v.testo}</li>)}</ul>
              </details>}
            </>}
            {errore && <p role="alert">{errore}</p>}
            <p style={{ marginBlock: 8 }}>Controlla la bozza nel calendario. Solo «Salva» modifica il piano e conserva la versione precedente.</p>
            <div className="dz-bozza-azioni" style={{ flexWrap: "wrap" }}>
              <button type="button" style={pulsante} disabled={!testo} onClick={() => { if (conferma.chiedi("svuota")) scrivi(""); }}>
                {conferma.armato === "svuota" ? "Svuotare?" : "Svuota"}
              </button>
              <button type="button" className="primario" style={pulsante} disabled={!pronto} onClick={prepara}>
                {conferma.armato === anteprima ? "Conferma sostituzione" : "Prepara bozza"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>, document.body,
  );
}

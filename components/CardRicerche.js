"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { avanzamento, azioniPronte } from "@/lib/ricercaApprofondita";
import { IconSearch } from "./icons";
import { APP } from "@/lib/app";
import { togliIncarico } from "@/lib/togliIncarico";

// La ricerca approfondita (nov 2026): descrivi una pratica ("trovare un dentista vicino al Centrale con posto questa
// settimana"), Jarvis prepara un piano di domande, le cerca sul web una alla volta e alla fine ti dà un rapporto con i
// contatti pronti (chiama, apri il sito, scrivi). Cerca e riassume: NON invia, NON prenota e NON paga niente da solo.
// Dopo che la avvii tu, va avanti da sola anche a pagina chiusa: il database (Supabase, pg_cron) dà un colpetto a /api/cron/ricerche
// ogni minuto e la rotta fa un passo alla volta (supabase/cron_ricerche.sql). Non avvia mai ricerche nuove. "Continua adesso" resta
// per chi non vuole aspettare il colpetto.
const SIMBOLO = { "da-fare": "○", fatto: "✓", "non-riuscito": "✕" };

export default function CardRicerche({ active }) {
  const [lista, setLista] = useState(null);
  const [obiettivo, setObiettivo] = useState("");
  const [stato, setStato] = useState({ avvio: false, errore: null });
  const [inCorso, setInCorso] = useState(null);          // id della ricerca che sto facendo avanzare ora
  const attivo = useRef(true);

  const carica = useCallback(() => {
    fetch("/api/ricerche", { cache: "no-store" }).then((r) => r.json()).then((d) => setLista(d.ricerche || [])).catch(() => setLista([]));
  }, []);
  useEffect(() => { if (active) carica(); }, [active, carica]);
  useEffect(() => () => { attivo.current = false; }, []);

  // Fa avanzare UNA ricerca finché non è finita (un passo per richiesta). Si ferma se lasci la pagina o c'è un errore.
  const portaAvanti = useCallback(async (id) => {
    setInCorso(id);
    try {
      for (let giro = 0; giro < 12 && attivo.current; giro++) {
        const res = await fetch(`/api/ricerche/${id}/avanza`, { method: "POST" });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) { setStato((s) => ({ ...s, errore: d.error || "Passo non riuscito." })); break; }
        setLista((l) => (l || []).map((x) => (x.id === id ? { ...x, ...d.ricerca, stato: d.stato || x.stato } : x)));
        if (d.stato === "done" || d.occupata) break;
      }
    } finally { setInCorso(null); }
  }, []);

  async function avvia(ev) {
    ev.preventDefault();
    if (obiettivo.trim().length < 8 || stato.avvio) return;
    setStato({ avvio: true, errore: null });
    try {
      const res = await fetch("/api/ricerche", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ obiettivo }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "avvio non riuscito");
      setObiettivo("");
      setLista((l) => [d.ricerca, ...(l || [])]);
      setStato({ avvio: false, errore: null });
      portaAvanti(d.ricerca.id);          // l'hai appena avviata tu: va avanti subito
    } catch (e) { setStato({ avvio: false, errore: e.message }); }
  }

  async function togli(id) {
    const prima = lista;
    setLista((l) => (l || []).filter((x) => x.id !== id));
    await togliIncarico(id, () => setLista(prima), "la ricerca tolta");
  }

  return (
    <div className="card c12 ricerche" id="card-ricerche">
      <div className="card-head"><h3 className="incarichi-group-title"><IconSearch className="settings-title-icon" aria-hidden="true" /> Ricerca approfondita</h3></div>
      <div className="settings-note"><span className="settings-note-body">Per una pratica o una scelta che richiede più ricerche: {APP.nome} fa un piano di domande, le cerca sul web una alla volta e ti lascia un rapporto con i contatti pronti. Non invia, non prenota e non paga niente da solo. Una volta avviata va avanti anche se chiudi la pagina. Ogni passo è una ricerca web, di solito gratuita (solo se non risponde costa pochi centesimi).</span></div>

      <form className="ric-form" onSubmit={avvia}>
        <input type="text" value={obiettivo} maxLength={240} placeholder="es. trovare un dentista vicino al Centrale con posto questa settimana" onChange={(e) => setObiettivo(e.target.value)} disabled={stato.avvio} />
        <button type="submit" disabled={stato.avvio || obiettivo.trim().length < 8}>{stato.avvio ? "Preparo il piano…" : "Avvia la ricerca"}</button>
      </form>
      {stato.errore && <span className="ric-errore">{stato.errore}</span>}

      {lista && lista.length > 0 && (
        <ul className="ric-lista">
          {lista.map((r) => {
            const av = avanzamento(r);
            const azioni = r.stato === "done" ? azioniPronte(r) : [];
            return (
              <li key={r.id} className={r.stato === "done" ? "finita" : ""}>
                <div className="ric-testa">
                  <b>{r.obiettivo}</b>
                  <span className="ric-stato">{r.stato === "done" ? "Finita" : inCorso === r.id ? "Cerco…" : `In corso · ${av.fatti} di ${av.totale}`}</span>
                  <button type="button" className="ric-x" onClick={() => togli(r.id)} aria-label={`Togli la ricerca «${r.obiettivo}»`} title="Togli">✕</button>
                </div>
                {r.stato !== "done" && <div className="ric-barra" role="progressbar" aria-valuenow={av.perc} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${av.perc}%` }} /></div>}
                <ol className="ric-passi">
                  {r.passi.map((p) => (
                    <li key={p.id} className={p.stato}>
                      <span className="ric-simbolo" aria-hidden="true">{SIMBOLO[p.stato]}</span>
                      <div>
                        <span>{p.domanda}</span>
                        {p.risultato?.sintesi && <em>{p.risultato.sintesi}</em>}
                        {p.risultato?.opzioni?.length > 0 && <ul>{p.risultato.opzioni.map((o, i) => <li key={i}>{o}</li>)}</ul>}
                        {p.stato === "non-riuscito" && <em>Non ho trovato niente di utile per questa domanda.</em>}
                      </div>
                    </li>
                  ))}
                </ol>
                {r.rapporto && (
                  <div className="ric-rapporto">
                    <b>Il rapporto</b>
                    {r.rapporto.sintesi && <p>{r.rapporto.sintesi}</p>}
                    {r.rapporto.consigli?.length > 0 && <ul>{r.rapporto.consigli.map((c, i) => <li key={i}>{c}</li>)}</ul>}
                  </div>
                )}
                {azioni.length > 0 && (
                  <div className="ric-azioni" role="group" aria-label="Azioni pronte">
                    {azioni.map((a, i) => a.href
                      ? <a key={i} href={a.href} {...(a.tipo === "sito" ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{a.etichetta}</a>
                      : <a key={i} href={`mailto:${a.valore}`}>{a.etichetta}</a>)}
                    <span className="dim">Parte solo quando tocchi: io non ho chiamato né scritto a nessuno.</span>
                  </div>
                )}
                {r.stato !== "done" && inCorso !== r.id && <button type="button" className="ric-continua" onClick={() => portaAvanti(r.id)}>Continua adesso</button>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

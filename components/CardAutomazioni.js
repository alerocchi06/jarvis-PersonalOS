"use client";

import { useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { cachedFetch, clearFetchCache } from "@/lib/fetchCache";
import { EVENTI, CONDIZIONI, AZIONI, MAX_REGOLE, validaRegola } from "@/lib/automazioni";
import { IconBolt } from "./icons";
import { APP } from "@/lib/app";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { unisciElenco } from "@/lib/unisciElenco";

// Le tue regole "se… allora…" (nov 2026): quando succede una cosa nell'app (una spesa, un task chiuso, un'abitudine fatta,
// il peso o il sonno registrati) ne succede un'altra: un task per oggi o una nota in memoria. Niente notifiche, niente
// messaggi, niente modello: lavorano da sole dentro Jarvis (vedi lib/automazioni.js e lib/automazioniEsegui.js).
const VUOTA = { nome: "", quando: "spesa", seTipo: "qualsiasi", seValore: "", azione: "crea_task", testo: "" };

function frase(r) {
  const cond = r.se.tipo === "qualsiasi" ? "" : `, ${CONDIZIONI[r.se.tipo].etichetta} «${r.se.valore}»`;
  return `Quando ${EVENTI[r.quando].etichetta.toLowerCase()}${cond}: ${AZIONI[r.allora.azione].etichetta.toLowerCase()} «${r.allora.testo}»`;
}

export default function CardAutomazioni({ active }) {
  const [regole, setRegole] = useState(null);
  const [aperto, setAperto] = useState(false);
  const [f, setF] = useState(VUOTA);
  const [stato, setStato] = useState({ salvo: false, errore: null });

  useAutoRefresh(() => {
    cachedFetch("/api/profile").then((d) => setRegole(d.profile?.automationRules || [])).catch(() => {});
  }, 10 * 60 * 1000, active);

  async function salvaElenco(prossimo) {
    setStato({ salvo: true, errore: null });
    try {
      // solo le differenze (regole tolte, accese/spente, nuove) sopra l'elenco appena riletto (lib/unisciElenco.js): una regola
      // cambiata da un altro dispositivo non si perde
      const prima = regole || [];
      setRegole(await salvaCampoProfilo("automationRules", (fresche) => unisciElenco(prima, prossimo, Array.isArray(fresche) ? fresche : [])));
      clearFetchCache();
      setStato({ salvo: false, errore: null });
      return true;
    } catch (e) {
      setStato({ salvo: false, errore: `${e.message}. Se resta così, esegui la migrazione 060 su Supabase.` });
      return false;
    }
  }

  async function aggiungi(ev) {
    ev.preventDefault();
    const v = validaRegola({ id: crypto.randomUUID(), nome: f.nome, quando: f.quando, se: { tipo: f.seTipo, valore: f.seValore }, allora: { azione: f.azione, testo: f.testo }, attiva: true });
    if (!v.ok) { setStato({ salvo: false, errore: v.errore }); return; }
    if ((regole || []).length >= MAX_REGOLE) { setStato({ salvo: false, errore: `Al massimo ${MAX_REGOLE} regole.` }); return; }
    if (await salvaElenco([...(regole || []), v.regola])) { setF(VUOTA); setAperto(false); }
  }

  const condizioniEvento = ["qualsiasi", ...EVENTI[f.quando].condizioni];
  const cond = CONDIZIONI[f.seTipo];

  return (
    <div className="card c12 automazioni-regole" id="card-automazioni-regole">
      <div className="card-head">
        <h3 className="card-title"><IconBolt className="settings-title-icon" aria-hidden="true" />Le tue regole «se… allora…»</h3>
        <button type="button" className="refresh-btn" onClick={() => setAperto((v) => !v)} aria-expanded={aperto}>{aperto ? "Chiudi" : "+ Nuova regola"}</button>
      </div>
      <div className="settings-note"><span className="settings-note-body">Quando succede una cosa in {APP.nome}, ne succede un'altra: un task per oggi o una nota in memoria. Lavorano da sole, senza notifiche.</span></div>

      {regole && regole.length === 0 && !aperto && <span className="dim aut-nota">Nessuna regola ancora. Un esempio: quando registro una spesa sopra 100 €, crea un task «Controllare il budget».</span>}
      {regole && regole.length > 0 && (
        <ul className="aut-lista">
          {regole.map((r) => (
            <li key={r.id} className={r.attiva === false ? "spenta" : ""}>
              <div><b>{r.nome}</b><span>{frase(r)}</span></div>
              <div className="aut-azioni">
                <button type="button" onClick={() => salvaElenco(regole.map((x) => (x.id === r.id ? { ...x, attiva: x.attiva === false } : x)))} disabled={stato.salvo}>{r.attiva === false ? "Accendi" : "Spegni"}</button>
                <button type="button" onClick={() => salvaElenco(regole.filter((x) => x.id !== r.id))} disabled={stato.salvo} aria-label={`Elimina la regola ${r.nome}`}>Elimina</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {aperto && (
        <form className="aut-form" onSubmit={aggiungi}>
          <label><span>Come la chiami</span><input type="text" value={f.nome} maxLength={60} placeholder="es. Spesa grossa" onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
          <label><span>Quando</span>
            <select value={f.quando} onChange={(e) => setF({ ...f, quando: e.target.value, seTipo: "qualsiasi", seValore: "" })}>
              {Object.entries(EVENTI).map(([k, v]) => <option key={k} value={k}>{v.etichetta}</option>)}
            </select>
          </label>
          <label><span>E solo se</span>
            <select value={f.seTipo} onChange={(e) => setF({ ...f, seTipo: e.target.value, seValore: "" })}>
              {condizioniEvento.map((k) => <option key={k} value={k}>{CONDIZIONI[k].etichetta}</option>)}
            </select>
          </label>
          {cond.conValore && <label><span>Valore</span><input type="text" inputMode={cond.numerico ? "decimal" : "text"} value={f.seValore} maxLength={60} onChange={(e) => setF({ ...f, seValore: e.target.value })} /></label>}
          <label><span>Allora</span>
            <select value={f.azione} onChange={(e) => setF({ ...f, azione: e.target.value })}>
              {Object.entries(AZIONI).map(([k, v]) => <option key={k} value={k}>{v.etichetta}</option>)}
            </select>
          </label>
          <label className="aut-largo"><span>Testo (puoi usare {"{testo}"}, {"{importo}"}, {"{categoria}"}, {"{valore}"})</span><input type="text" value={f.testo} maxLength={200} placeholder="es. Controllare il budget dopo {testo}" onChange={(e) => setF({ ...f, testo: e.target.value })} /></label>
          <div className="aut-azioni"><button type="submit" className="aut-primario" disabled={stato.salvo}>{stato.salvo ? "…" : "Salva la regola"}</button></div>
        </form>
      )}
      {stato.errore && <span className="aut-errore">{stato.errore}</span>}
    </div>
  );
}

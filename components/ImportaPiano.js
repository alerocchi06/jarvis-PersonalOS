"use client";

import { useState } from "react";
import { GIORNI } from "@/lib/importaPiano";

// Importa il piano di studi da un testo incollato (dic 2026). Due passi: "Leggi" chiede all'AI di capire il testo e mostra
// un'ANTEPRIMA; "Aggiungi" salva solo le voci rimaste spuntate. Niente si scrive senza l'anteprima (lib/importaPiano.js).
// Chi lo usa: components/ScreenUniversita.js (pulsante "importa" nella scheda Orario settimanale).
const fmtData = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export default function ImportaPiano({ onChiudi, onFatto }) {
  const [testo, setTesto] = useState("");
  const [fase, setFase] = useState("scrivi");          // scrivi | leggo | anteprima | salvo | fatto
  const [anteprima, setAnteprima] = useState(null);
  const [tolte, setTolte] = useState(() => new Set());  // chiavi "tipo:indice" tolte dall'utente
  const [errore, setErrore] = useState("");
  const [esito, setEsito] = useState(null);

  async function leggi() {
    if (testo.trim().length < 10 || fase === "leggo") return;
    setFase("leggo");
    setErrore("");
    try {
      const r = await fetch("/api/importa-piano", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ testo }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "lettura non riuscita");
      setAnteprima(d);
      setTolte(new Set());
      setFase("anteprima");
    } catch (e) {
      setErrore(e.message || "lettura non riuscita");
      setFase("scrivi");
    }
  }

  const tenute = (tipo) => (anteprima?.[tipo] || []).filter((_, i) => !tolte.has(`${tipo}:${i}`));
  const quante = anteprima ? tenute("lezioni").length + tenute("esami").length + tenute("eventi").length : 0;

  async function salva() {
    if (!quante || fase === "salvo") return;
    setFase("salvo");
    setErrore("");
    try {
      const r = await fetch("/api/importa-piano/salva", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lezioni: tenute("lezioni"), esami: tenute("esami"), eventi: tenute("eventi") }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || "salvataggio non riuscito");
      setEsito(d);
      setFase("fatto");
      onFatto?.();
    } catch (e) {
      setErrore(e.message || "salvataggio non riuscito");
      setFase("anteprima");
    }
  }

  function cambia(chiave) {
    setTolte((prev) => { const s = new Set(prev); if (s.has(chiave)) s.delete(chiave); else s.add(chiave); return s; });
  }

  // una riga dell'anteprima con la sua casella (funzione, non componente: niente rimontaggi a ogni tocco)
  const voce = (tipo, i, contenuto) => {
    const k = `${tipo}:${i}`;
    return (
      <label key={k} className={`imp-voce${tolte.has(k) ? " tolta" : ""}`}>
        <input type="checkbox" checked={!tolte.has(k)} onChange={() => cambia(k)} />
        <span>{contenuto}</span>
      </label>
    );
  };

  return (
    <div className="uni-popover imp-piano" role="dialog" aria-label="Importa il piano di studi">
      <h3 className="card-title">Importa da testo</h3>

      {(fase === "scrivi" || fase === "leggo") && (
        <>
          <p className="imp-nota">Incolla l&apos;orario o il piano di studi così com&apos;è: una tabella copiata dal Portale, il testo di un PDF, un elenco scritto a mano. Prima di salvare vedrai cosa ho capito.</p>
          <textarea
            className="imp-testo"
            autoFocus
            rows={9}
            placeholder={"Es.\nAnalisi I — lun e mer 8:30–10:00, aula 7T\nFisica — mar 10–11:30\nEsame Algebra 20/01 ore 9"}
            value={testo}
            onChange={(e) => setTesto(e.target.value)}
            disabled={fase === "leggo"}
          />
          {errore && <p className="imp-errore" role="alert">{errore}</p>}
          <div className="uni-popover-actions">
            <button type="button" onClick={leggi} disabled={testo.trim().length < 10 || fase === "leggo"}>{fase === "leggo" ? "Leggo…" : "Leggi"}</button>
            <button type="button" className="ghost" onClick={onChiudi}>Annulla</button>
          </div>
        </>
      )}

      {(fase === "anteprima" || fase === "salvo") && anteprima && (
        <>
          <div className="imp-lista">
            {anteprima.lezioni.length > 0 && <h4>Lezioni ogni settimana ({anteprima.lezioni.length})</h4>}
            {anteprima.lezioni.map((l, i) => voce("lezioni", i, <>
              <b>{l.materia}</b> · {GIORNI[l.giorno]} {l.inizio}–{l.fine}{l.aula ? ` · ${l.aula}` : ""}{l.dal ? ` · dal ${fmtData(l.dal)}` : ""}{l.al ? ` al ${fmtData(l.al)}` : ""}
            </>))}
            {anteprima.esami.length > 0 && <h4>Esami ({anteprima.esami.length})</h4>}
            {anteprima.esami.map((e, i) => voce("esami", i, <>
              <b>{e.materia}</b> · {fmtData(e.data)}{e.ora ? ` ore ${e.ora}` : ""}{e.luogo ? ` · ${e.luogo}` : ""}
            </>))}
            {anteprima.eventi.length > 0 && <h4>Eventi nel calendario ({anteprima.eventi.length})</h4>}
            {anteprima.eventi.map((e, i) => voce("eventi", i, <>
              <b>{e.titolo}</b> · {fmtData(e.data)}{e.inizio ? ` ${e.inizio}${e.fine ? `–${e.fine}` : ""}` : " · tutto il giorno"}{e.luogo ? ` · ${e.luogo}` : ""}
            </>))}
            {!anteprima.lezioni.length && !anteprima.esami.length && !anteprima.eventi.length && <p className="imp-nota">Non ho trovato lezioni, esami o eventi in questo testo.</p>}
          </div>
          {anteprima.dubbi?.length > 0 && (
            <ul className="imp-dubbi">{anteprima.dubbi.map((d, i) => <li key={i}>{d}</li>)}</ul>
          )}
          {anteprima.lezioni.length > 0 && <p className="imp-nota">Le lezioni importate prima con questo strumento vengono sostituite da queste; quelle scritte a mano o di Ateneo restano.</p>}
          {errore && <p className="imp-errore" role="alert">{errore}</p>}
          <div className="uni-popover-actions">
            <button type="button" onClick={salva} disabled={!quante || fase === "salvo"}>{fase === "salvo" ? "Salvo…" : `Aggiungi ${quante}`}</button>
            <button type="button" className="ghost" onClick={() => setFase("scrivi")} disabled={fase === "salvo"}>Modifica il testo</button>
          </div>
        </>
      )}

      {fase === "fatto" && esito && (
        <>
          <p className="imp-nota">Fatto: {[
            esito.lezioni ? `${esito.lezioni} ${esito.lezioni === 1 ? "lezione" : "lezioni"} nell'orario` : null,
            esito.esami ? `${esito.esami} ${esito.esami === 1 ? "esame" : "esami"}` : null,
            esito.eventi ? `${esito.eventi} ${esito.eventi === 1 ? "evento" : "eventi"} nel calendario` : null,
          ].filter(Boolean).join(", ") || "niente di nuovo (c'era già tutto)"}.</p>
          <div className="uni-popover-actions">
            <button type="button" onClick={onChiudi}>Chiudi</button>
          </div>
        </>
      )}
    </div>
  );
}

"use client";

// "Incolla un piano scritto" (area A4): il testo diventa voci con un'anteprima riga per riga (✓ entra, ✗ e il motivo); con
// "Aggiungi" entrano tutte quelle valide nelle modifiche non salvate. Lettura con regole, niente AI: lib/pianoScritto.js.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { leggiPianoScritto } from "@/lib/pianoScritto";
import { applicaOperazioni } from "@/lib/pianoStudioModifica";

const ESEMPIO = "25/11 Fisica: File 3; Analisi: pp. 10–20 (pomeriggio)\n27/11\n- Algebra: Sett. 4 (mattina)";

export default function IncollaPiano({ plan, ops, ctx, aggiungiTutte, onChiudi }) {
  const [testo, setTesto] = useState("");
  const [errore, setErrore] = useState("");
  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onChiudi(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);
  // ogni voce si prova sopra la bozza e sopra le voci precedenti dello stesso testo: così l'anteprima dice la verità
  const anteprima = useMemo(() => {
    const { voci, scartate } = leggiPianoScritto(testo, plan);
    const buone = [];
    const righe = voci.map((v) => {
      const op = { tipo: "aggiungi", ...v };
      const r = applicaOperazioni(plan, [...ops, ...buone, op], ctx);
      if (!r.errore) buone.push(op);
      return { v, errore: r.errore || null };
    });
    return { righe, scartate, buone };
  }, [testo, plan, ops, ctx]);
  function conferma() {
    const err = aggiungiTutte(anteprima.buone);
    if (err) setErrore(err); else onChiudi();
  }
  const giorno = (k) => new Date(`${k}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return createPortal(
    <div className="ps-scheda-fondo" onClick={onChiudi}>
      <div className="ps-scheda ps-incolla" role="dialog" aria-modal="true" aria-label="Incolla un piano scritto" onClick={(e) => e.stopPropagation()}>
        <div className="ps-scheda-testa"><b>Incolla un piano scritto</b><button type="button" className="ps-x" aria-label="Chiudi" onClick={onChiudi}>×</button></div>
        <p className="dim">Una data per riga (gg/mm), poi le voci come «Materia: cosa» separate da «;». Fra parentesi mattina o pomeriggio.</p>
        <textarea value={testo} onChange={(e) => setTesto(e.target.value)} rows={7} placeholder={ESEMPIO} aria-label="Piano da incollare" />
        {errore && <p className="dz-bozza-errore" role="alert">{errore}</p>}
        {(anteprima.righe.length > 0 || anteprima.scartate.length > 0) && (
          <ul className="ps-incolla-anteprima" aria-live="polite">
            {anteprima.righe.map(({ v, errore: e }, i) => (
              <li key={i} className={e ? "no" : "si"}>{e ? "✗" : "✓"} {giorno(v.a)} · <b>{v.materia}</b> {v.testo}{v.fascia ? ` (${v.fascia})` : ""}{e ? ` — ${e}` : ""}</li>
            ))}
            {anteprima.scartate.map((r, i) => <li key={`s${i}`} className="no">✗ non capita: «{r}»</li>)}
          </ul>
        )}
        <div className="dz-bozza-azioni">
          <button type="button" onClick={() => setTesto("")}>Ricomincia</button>
          <button type="button" className="primario" disabled={!anteprima.buone.length} onClick={conferma}>Aggiungi {anteprima.buone.length || ""} {anteprima.buone.length === 1 ? "voce" : "voci"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

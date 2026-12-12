"use client";

// Sposta tutte le voci da fare di un giorno su un altro giorno in una mossa sola (operazione "spostaGiorno" in
// lib/pianoStudioModifica.js). Va nelle modifiche non salvate come le altre; si salva col pulsante Salva.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { puoSpostare } from "@/lib/pianoStudioModifica";
import { giornoPiu, shortDate } from "./date";

export default function SpostaGiorno({ giorno, voci, ctx, aggiungi, onChiudi }) {
  const prossimo = giornoPiu(giorno, 1);
  const [quando, setQuando] = useState(ctx.fine && prossimo > ctx.fine ? giorno : prossimo);
  const [errore, setErrore] = useState("");
  const motivo = quando === giorno
    ? "Scegli un altro giorno"
    : (() => {
      const base = puoSpostare({ materia: "" }, quando, ctx);
      if (base !== true) return base;
      for (const v of voci) {
        const ok = puoSpostare(v, quando, ctx);
        if (ok !== true) return `${v.materia}: ${ok.toLowerCase()}`;
      }
      return true;
    })();

  useEffect(() => {
    const esc = (e) => { if (e.key === "Escape") onChiudi(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onChiudi]);

  function conferma(e) {
    e.preventDefault();
    const err = aggiungi({ tipo: "spostaGiorno", da: giorno, a: quando });
    if (err) setErrore(err); else onChiudi();
  }

  return createPortal(
    <div className="ps-scheda-fondo" onClick={onChiudi}>
      <form className="ps-scheda" role="dialog" aria-modal="true" aria-label={`Sposta il giorno ${shortDate(giorno)}`} onClick={(e) => e.stopPropagation()} onSubmit={conferma}>
        <div className="ps-scheda-testa">
          <span><b>Sposta giorno</b> · {shortDate(giorno)}</span>
          <button type="button" className="ps-x" aria-label="Chiudi" onClick={onChiudi}>×</button>
        </div>
        {errore && <p className="dz-bozza-errore" role="alert">{errore}</p>}
        <section className="ps-scheda-parte">
          <p className="dim">{voci.length === 1 ? "La voce da fare" : `Tutte le ${voci.length} voci da fare`} di questo giorno passano a quello nuovo. Le altre giornate restano ferme.</p>
          <ul className="ps-sposta-lista">
            {voci.map((v, i) => <li key={i}><b>{v.materia}</b> {v.testo}</li>)}
          </ul>
          <div className="ps-scheda-riga">
            <input type="date" value={quando} min={ctx.oggi} max={ctx.fine || undefined} onChange={(e) => { setQuando(e.target.value); setErrore(""); }} aria-label="Nuovo giorno" />
            <button type="submit" className="primario" disabled={motivo !== true}>Sposta tutto</button>
          </div>
          {motivo !== true && quando !== giorno && <p className="dz-bozza-errore">{motivo}</p>}
        </section>
      </form>
    </div>,
    document.body,
  );
}

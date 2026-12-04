"use client";

// Avanzamento per materia (area A3): una riga per materia con fatte / totali, una barra, i giorni all'esame e, se sei indietro,
// quante cose ci sono da recuperare (prima stava in un riquadro a parte, "Sei un po' indietro"). Toccare una materia
// filtra il calendario su di lei (area A2); toccarla di nuovo toglie il filtro.
import { avanzamentoPerMateria } from "@/lib/pianoAvanzamento";

export default function Avanzamento({ piano, esami, oggi, colorOf, filtro, onFiltro, ritardi = {} }) {
  const righe = avanzamentoPerMateria(piano, esami, oggi);
  if (!righe.length) return null;
  return (
    <div className="ps-avanzamento" role="group" aria-label="Avanzamento per materia (tocca per vedere solo quella materia)">
      {righe.map((r) => (
        <button type="button" key={r.materia} className={`ps-av${filtro === r.materia ? " on" : ""}`} style={{ "--bar-color": `var(${colorOf(r.materia)})` }} aria-pressed={filtro === r.materia} onClick={() => onFiltro(filtro === r.materia ? "" : r.materia)}>
          <span className="ps-av-testa"><b>{r.materia}</b> <span>{r.fatte}/{r.totale}</span></span>
          <span className="ps-av-barra" aria-hidden="true"><i style={{ width: `${r.percento}%` }} /></span>
          <span className="ps-av-sotto">{r.giorniAllEsame != null ? (r.giorniAllEsame > 0 ? `esame tra ${r.giorniAllEsame} g` : r.giorniAllEsame === 0 ? "esame oggi" : "esame passato") : "senza esame"}{r.nonCiStanno ? ` · ${r.nonCiStanno} senza posto` : ""}</span>
          {ritardi[r.materia] > 0 && <span className="ps-av-sotto ps-av-ritardo">{ritardi[r.materia]} da recuperare</span>}
        </button>
      ))}
    </div>
  );
}

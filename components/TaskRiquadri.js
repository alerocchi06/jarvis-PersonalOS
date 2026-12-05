"use client";

import { useMemo } from "react";
import { GraficoLinea } from "./Grafici";
import { apertiPerGiorno, ultimiGiorni, iniziale } from "@/lib/grafici";
import { getTodayKey } from "@/lib/date";

// Task come Promemoria (5 dic 2026, tappa 3 della nuova struttura): quattro riquadri con il numero (Oggi, Questa settimana, Più avanti,
// In ritardo) e, sotto, quanti task erano aperti ogni giorno dell'ultima settimana. Un tocco su un riquadro porta alla sua colonna.
// Riceve i task che la schermata ha già: nessuna lettura in più.
const RIQUADRI = [
  { id: "oggi", nome: "Oggi", colore: "#c4421a", colonna: "oggi", conta: (t) => t.fascia === "oggi" || t.fascia === "in-ritardo" },
  { id: "settimana", nome: "Questa settimana", colore: "#0062cc", colonna: "questa-settimana", conta: (t) => t.fascia === "questa-settimana" },
  { id: "avanti", nome: "Più avanti", colore: "#636366", colonna: "più-avanti", conta: (t) => t.fascia === "più-avanti" },
  { id: "ritardo", nome: "In ritardo", colore: "#d70015", colonna: "oggi", conta: (t) => t.fascia === "in-ritardo" },
];

export default function TaskRiquadri({ tasks }) {
  const aperti = useMemo(() => (tasks || []).filter((t) => !t.completedAt), [tasks]);
  const oggi = getTodayKey();
  const serie = useMemo(() => apertiPerGiorno(tasks, oggi, 7), [tasks, oggi]);
  const giorni = ultimiGiorni(oggi, 7).map((k, i, a) => (i === a.length - 1 ? "oggi" : iniziale(k)));
  const vai = (colonna) => document.querySelector(`#screen-crm [data-fascia="${colonna}"]`)?.closest(".kanban-col")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div className="task-riquadri">
      <div className="task-griglia">
        {RIQUADRI.map((r) => (
          <button key={r.id} type="button" className="task-tile" onClick={() => vai(r.colonna)}>
            <span className="task-tile-alto"><i style={{ background: r.colore }} aria-hidden="true" /><b>{aperti.filter(r.conta).length}</b></span>
            <span className="task-tile-nome">{r.nome}</span>
          </button>
        ))}
      </div>
      {tasks?.length > 0 && (
        <div className="graf-scheda">
          <h2 className="graf-titolo">Task aperti</h2>
          <p className="graf-grande">{serie.at(-1)} <small>{serie[0] === serie.at(-1) ? "come una settimana fa" : `da ${serie[0]} una settimana fa`}</small></p>
          <GraficoLinea titolo="Task aperti negli ultimi 7 giorni" etichette={giorni} valori={serie} unita="aperti" />
        </div>
      )}
    </div>
  );
}

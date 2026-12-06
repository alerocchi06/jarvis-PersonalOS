"use client";

import { useMemo } from "react";
import { GraficoLinea } from "./Grafici";
import { apertiPerGiorno, ultimiGiorni, iniziale } from "@/lib/grafici";
import { getTodayKey } from "@/lib/date";
import { IconChecklist, IconCalendar } from "./icons";

// Task come Promemoria (5 dic 2026, nuova struttura uguale al prototipo): quattro riquadri con il numero (Oggi, Programmati, Tutti,
// In ritardo) e, sotto, quanti task erano aperti ogni giorno dell'ultima settimana. Un tocco su un riquadro apre la sua pagina
// (ScreenCRM.js, onApri). Riceve i task che la schermata ha già: nessuna lettura in più.
const Freccia = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 6 15 12 9 18" /></svg>;
const Avviso = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="8.5" /><line x1="12" y1="7.5" x2="12" y2="13" /><line x1="12" y1="16.3" x2="12" y2="16.4" /></svg>;
export const RIQUADRI = [
  { id: "oggi", nome: "Oggi", colore: "#e8622f", Icona: Freccia, conta: (t) => t.fascia === "oggi" || t.fascia === "in-ritardo" },
  { id: "programmati", nome: "Programmati", colore: "#3b6fd6", Icona: IconCalendar, conta: (t) => t.fascia === "questa-settimana" || t.fascia === "più-avanti" },
  { id: "tutti", nome: "Tutti", colore: "#8e8e93", Icona: IconChecklist, conta: () => true },
  { id: "ritardo", nome: "In ritardo", colore: "#d70015", Icona: Avviso, conta: (t) => t.fascia === "in-ritardo" },
];

// parte: "tutto" (telefono e tablet), "riquadri" (l'elenco a sinistra sul computer) o "grafico" (il dettaglio); attiva = il riquadro scelto
export default function TaskRiquadri({ tasks, onApri, parte = "tutto", attiva = null }) {
  const aperti = useMemo(() => (tasks || []).filter((t) => !t.completedAt), [tasks]);
  const oggi = getTodayKey();
  const serie = useMemo(() => apertiPerGiorno(tasks, oggi, 7), [tasks, oggi]);
  const giorni = ultimiGiorni(oggi, 7).map((k, i, a) => (i === a.length - 1 ? "oggi" : iniziale(k)));
  return (
    <div className="task-riquadri">
      {parte !== "grafico" && <div className="task-griglia">
        {RIQUADRI.map((r) => (
          <button key={r.id} type="button" className={`task-tile${attiva === r.id ? " scelta" : ""}`} onClick={() => onApri?.(attiva === r.id ? null : r.id)}>
            <span className="task-tile-alto"><i style={{ background: r.colore }} aria-hidden="true"><r.Icona /></i><b>{aperti.filter(r.conta).length}</b></span>
            <span className="task-tile-nome">{r.nome}</span>
          </button>
        ))}
      </div>}
      {parte !== "riquadri" && tasks?.length > 0 && (
        <div className="graf-scheda">
          <h2 className="graf-titolo">Task aperti</h2>
          <p className="graf-grande">{serie.at(-1)} <small>{serie[0] === serie.at(-1) ? "come una settimana fa" : `da ${serie[0]} una settimana fa`}</small></p>
          <GraficoLinea titolo="Task aperti negli ultimi 7 giorni" etichette={giorni} valori={serie} unita="aperti" />
        </div>
      )}
    </div>
  );
}

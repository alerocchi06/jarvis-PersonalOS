"use client";

import { useCallback, useState } from "react";
import { useAutoRefresh } from "@/lib/useAutoRefresh";
import { giorniDa } from "@/lib/prestiti";
import { useDueTocchi } from "@/lib/dueTocchi";
import { avvisaNonSalvato } from "@/lib/avviso";

// Chi ha le mie cose (5 dic 2026, lib/prestiti.js): gli oggetti prestati e quelli che hai in prestito, con da quanti giorni.
// Si aggiungono dalla barra ("ho prestato il caricatore a Giulia", "Marco mi ha prestato la bici"); qui si chiudono con "restituito".
// Pagina Task (components/ScreenCRM.js). Se non c'è niente in prestito la scheda non compare.
export default function CardPrestiti({ active = true }) {
  const [prestiti, setPrestiti] = useState(null);
  const dueTocchi = useDueTocchi();
  const carica = useCallback(() => fetch("/api/prestiti").then((r) => (r.ok ? r.json() : null)).then((d) => d && setPrestiti(d.prestiti || [])), []);
  useAutoRefresh(carica, 5 * 60000, active);

  async function restituito(id) {
    if (!dueTocchi.chiedi(id)) return;
    const prima = prestiti;
    setPrestiti((p) => p.filter((x) => x.id !== id));
    const r = await fetch("/api/prestiti", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (!r?.ok) { setPrestiti(prima); avvisaNonSalvato("il prestito restituito"); }
  }

  if (!prestiti?.length) return null;
  const adesso = Date.now();
  const riga = (x) => {
    const g = giorniDa(x.da, adesso);
    const quando = g == null ? "" : g === 0 ? "da oggi" : g === 1 ? "da ieri" : `da ${g} giorni`;
    return (
      <li key={x.id}>
        <span className="prestiti-testo">
          <b>{x.cosa}</b> · {x.tipo === "dato" ? "a" : "di"} {x.chi}
          {quando && <span className="dim"> · {quando}</span>}
        </span>
        <button type="button" className={`prestiti-reso${dueTocchi.armato === x.id ? " in-conferma" : ""}`} onClick={() => restituito(x.id)}>
          {dueTocchi.armato === x.id ? "Conferma?" : "restituito"}
        </button>
      </li>
    );
  };
  const dati = prestiti.filter((x) => x.tipo === "dato");
  const presi = prestiti.filter((x) => x.tipo === "preso");
  return (
    <div className="card c12" id="card-prestiti">
      <div className="card-head"><h3 className="card-title">In prestito</h3></div>
      {dati.length > 0 && <><div className="dim prestiti-sotto">Prestati da te</div><ul className="prestiti-lista">{dati.map(riga)}</ul></>}
      {presi.length > 0 && <><div className="dim prestiti-sotto">Da restituire</div><ul className="prestiti-lista">{presi.map(riga)}</ul></>}
    </div>
  );
}

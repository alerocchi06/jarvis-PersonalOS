import React from "react";

/** Etichetta piccola in maiuscolo: `late` (in ritardo, rosso), `today` (oggi, arancione), `accent` (blu), `green`, `record` (🏆). */
export function Badge({ tone = "accent", children }) {
  return <span className={`jv-badge jv-badge-${tone}`}>{children}</span>;
}

import React from "react";

/** Pillola-suggerimento (gli spunti rapidi sopra la barra di cattura). Più chip vanno dentro `ChipRow`. */
export function Chip({ children, ...rest }) {
  return <button type="button" className="jv-chip" {...rest}>{children}</button>;
}

export function ChipRow({ children }) {
  return <div className="jv-chip-row">{children}</div>;
}

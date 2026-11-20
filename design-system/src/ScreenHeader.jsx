import React from "react";

/** Titolo enorme di una schermata con l'occhiello sopra («Dove sei» / «Finanze»). */
export function ScreenHeader({ eyebrow, title }) {
  return (
    <div className="jv-screen-header">
      {eyebrow && <span className="jv-screen-header-eyebrow">{eyebrow}</span>}
      <h2>{title}</h2>
    </div>
  );
}

import React from "react";

/** Bottone. `variant`: primary (blu), success (verde, «Completa»), danger (rosso tenue, «Elimina»), ghost (grigio con bordo), pill (pillola piccola, «↻ aggiorna»), outline (tratteggiato blu, «✨ Suggerisci»), big (accesso). */
export function Button({ variant = "primary", type = "button", children, ...rest }) {
  return (
    <button type={type} className={`jv-btn jv-btn-${variant}`} {...rest}>
      {children}
    </button>
  );
}

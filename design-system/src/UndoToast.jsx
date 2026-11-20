import React from "react";

/** Avviso dopo una cancellazione: «Spesa eliminata · Annulla», con la barra del tempo che si consuma in cinque secondi. */
export function UndoToast({ children, onUndo, undoLabel = "Annulla" }) {
  return (
    <div className="jv-undo" role="status">
      <span>{children}</span>
      <button type="button" onClick={onUndo}>{undoLabel}</button>
    </div>
  );
}

import React from "react";
import { Badge } from "./Badge.jsx";

/** Riga di un task nel saluto: cerchietto ✓ per completare, etichetta di fascia, titolo, persona. */
export function TaskRow({ title, person, fascia = "oggi", onComplete, onClick }) {
  return (
    <div className="jv-task-row" onClick={onClick}>
      <button type="button" className="jv-task-row-done" aria-label={`Completa «${title}»`} onClick={(e) => { e.stopPropagation(); onComplete?.(); }}>✓</button>
      <Badge tone={fascia === "in-ritardo" ? "late" : "today"}>{fascia === "in-ritardo" ? "In ritardo" : "Oggi"}</Badge>
      <span className="jv-task-title">{title}</span>
      <span className="jv-task-person">{person || "—"}</span>
    </div>
  );
}

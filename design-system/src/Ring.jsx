import React from "react";

/** Anello di avanzamento con la percentuale dentro; accanto un numero grande (kcal, abitudini). `color` è una variabile del tema (es. "var(--green)"). */
export function Ring({ pct = 0, color = "var(--accent)", label, big, unit }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="jv-ring-row">
      <div className="jv-ring" style={{ "--pct": `${p}%`, "--ring-color": color }}>
        <span>{label ?? `${p}%`}</span>
      </div>
      {big != null && (
        <div className="jv-big-num">
          {big}
          {unit && <small>{unit}</small>}
        </div>
      )}
    </div>
  );
}

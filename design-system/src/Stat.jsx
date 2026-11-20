import React from "react";

/** Tessera con numero grande, etichetta e differenza («La tua settimana»). `delta` positivo = verde, negativo = rosso, 0 = «=». Più tessere vanno dentro `StatGrid`. */
export function Stat({ value, label, delta, deltaLabel }) {
  const cls = delta == null || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  return (
    <div className="jv-stat">
      <span className="jv-stat-num">{value}</span>
      <span className="jv-stat-label">{label}</span>
      <span className={`jv-stat-delta ${cls}`}>
        {delta == null || delta === 0 ? "=" : `${delta > 0 ? "▲" : "▼"} ${deltaLabel ?? Math.abs(delta)}`}
      </span>
    </div>
  );
}

export function StatGrid({ children }) {
  return <div className="jv-stat-grid">{children}</div>;
}

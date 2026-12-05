"use client";

import { useState } from "react";

// I grafici della nuova struttura (5 dic 2026, tappa 3), disegnati in SVG senza librerie. Regole (guida dataviz): una serie sola =
// oggi in vermiglio, gli altri giorni grigio caldo; niente doppio asse; linea tratteggiata per l'obiettivo; tocco su una barra o un punto
// = il suo valore scritto sopra; la ciambella ha la legenda con i valori (il colore non è mai l'unica informazione). Stile in look-apple.css.
const fmt = (n) => Number(n).toLocaleString("it-IT", { maximumFractionDigits: 1 });

export function GraficoBarre({ titolo, etichette, nomi, valori, unita = "", obiettivo = null }) {
  const [scelta, setScelta] = useState(null);
  const W = 320, H = 120, basso = 18, alto = 8;
  const max = Math.max(1, ...valori.map((v) => v || 0), obiettivo || 0) * 1.08;
  const pass = W / valori.length, larg = Math.min(26, pass * 0.56);
  const y = (v) => H - basso - (v / max) * (H - basso - alto);
  const nota = scelta == null ? "Tocca una barra" : `${(nomi || etichette)[scelta]} · ${valori[scelta] == null ? "nessun dato" : `${fmt(valori[scelta])} ${unita}`}`;
  return (
    <div className="graf">
      <p className="graf-nota" aria-live="polite">{nota}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${titolo}: ${valori.map((v, i) => `${etichette[i]} ${v == null ? "—" : fmt(v)}`).join(", ")}`}>
        {[0.5, 1].map((f) => <line key={f} x1="0" x2={W} y1={y((max / 1.08) * f)} y2={y((max / 1.08) * f)} className="graf-griglia" />)}
        {valori.map((v, i) => {
          const oggi = i === valori.length - 1, x = i * pass + (pass - larg) / 2;
          const top = v ? y(v) : H - basso, h = Math.max(v ? 2 : 0, H - basso - top), r = Math.min(4, h / 2);
          return (
            <g key={i} onClick={() => setScelta(i)} className="graf-colonna">
              <rect x={i * pass} y="0" width={pass} height={H - basso} fill="transparent" />
              {h > 0 && <path d={`M${x},${H - basso} V${top + r} Q${x},${top} ${x + r},${top} H${x + larg - r} Q${x + larg},${top} ${x + larg},${top + r} V${H - basso} Z`} className={`graf-barra${oggi ? " oggi" : ""}${scelta === i ? " scelta" : ""}`} />}
              <text x={x + larg / 2} y={H - 4} textAnchor="middle" className={oggi ? "graf-et oggi" : "graf-et"}>{etichette[i]}</text>
            </g>
          );
        })}
        {obiettivo ? (
          <>
            <line x1="0" x2={W} y1={y(obiettivo)} y2={y(obiettivo)} className="graf-obiettivo" />
            <text x={W} y={y(obiettivo) - 4} textAnchor="end" className="graf-et">obiettivo {fmt(obiettivo)} {unita}</text>
          </>
        ) : null}
      </svg>
    </div>
  );
}

export function GraficoLinea({ titolo, etichette, valori, unita = "" }) {
  const [scelta, setScelta] = useState(null);
  const W = 320, H = 110, basso = 18, alto = 10;
  const lo = Math.min(...valori), hi = Math.max(...valori), pad = Math.max(1, (hi - lo) * 0.15);
  const x = (i) => 10 + (i * (W - 20)) / Math.max(1, valori.length - 1);
  const y = (v) => H - basso - ((v - (lo - pad)) / (hi + pad - (lo - pad))) * (H - basso - alto);
  const punti = valori.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const nota = scelta == null ? "Tocca un punto" : `${etichette[scelta]} · ${fmt(valori[scelta])} ${unita}`;
  return (
    <div className="graf">
      <p className="graf-nota" aria-live="polite">{nota}</p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${titolo}: ${valori.map((v, i) => `${etichette[i]} ${fmt(v)}`).join(", ")}`}>
        <path d={`M${x(0)},${H - basso} L${punti.replaceAll(" ", " L")} L${x(valori.length - 1)},${H - basso} Z`} className="graf-area" />
        <polyline points={punti} className="graf-linea" />
        {valori.map((v, i) => (
          <g key={i} onClick={() => setScelta(i)} className="graf-colonna">
            <circle cx={x(i)} cy={y(v)} r="14" fill="transparent" />
            <circle cx={x(i)} cy={y(v)} r={i === valori.length - 1 ? 5 : 3.5} className={`graf-punto${i === valori.length - 1 ? " oggi" : ""}${scelta === i ? " scelta" : ""}`} />
            <text x={x(i)} y={H - 4} textAnchor="middle" className={i === valori.length - 1 ? "graf-et oggi" : "graf-et"}>{etichette[i]}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

// fette: [{ nome, valore }] (al massimo 5: lib/grafici.js, fetteCiambella). Colori verificati per il daltonismo sul fondo scuro.
export function Ciambella({ titolo, fette, formato = (v) => fmt(v), centro, sotto }) {
  const tot = fette.reduce((s, f) => s + f.valore, 0);
  if (!tot) return null;
  const R = 50, r = 34, stacco = 0.035;
  let a0 = -Math.PI / 2;
  const p = (rad, a) => `${60 + rad * Math.cos(a)},${60 + rad * Math.sin(a)}`;
  return (
    <div className="graf-ciambella">
      <svg viewBox="0 0 120 120" role="img" aria-label={`${titolo}: ${fette.map((f) => `${f.nome} ${formato(f.valore)}`).join(", ")}`}>
        {fette.map((f, i) => {
          const a1 = a0 + (f.valore / tot) * Math.PI * 2;
          const s = a0 + stacco / 2, e = Math.max(s + 0.001, a1 - stacco / 2), big = e - s > Math.PI ? 1 : 0;
          a0 = a1;
          return <path key={f.nome} d={`M${p(R, s)} A${R},${R} 0 ${big} 1 ${p(R, e)} L${p(r, e)} A${r},${r} 0 ${big} 0 ${p(r, s)} Z`} className={`graf-fetta f${i + 1}`}><title>{`${f.nome}: ${formato(f.valore)}`}</title></path>;
        })}
        <text x="60" y="58" textAnchor="middle" className="graf-centro">{centro}</text>
        <text x="60" y="74" textAnchor="middle" className="graf-et">{sotto}</text>
      </svg>
      <ul className="graf-legenda">
        {fette.map((f, i) => <li key={f.nome}><i className={`f${i + 1}`} aria-hidden="true" />{f.nome}<b className="privacy-sensitive">{formato(f.valore)}</b></li>)}
      </ul>
    </div>
  );
}

// La lineetta di un andamento (5 dic 2026, righe di Corpo come il prototipo): gli ultimi valori, l'ultimo con un pallino.
// Solo decorazione accanto al numero scritto: aria-hidden. Con meno di due valori non disegna niente.
export function Sparkline({ valori }) {
  const v = (valori || []).filter((x) => x != null && Number.isFinite(Number(x))).map(Number);
  if (v.length < 2) return null;
  const W = 64, H = 22, lo = Math.min(...v), hi = Math.max(...v), d = hi - lo || 1;
  const x = (i) => 2 + (i * (W - 6)) / (v.length - 1);
  const y = (n) => H - 3 - ((n - lo) / d) * (H - 6);
  return (
    <svg className="graf-spark" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      <polyline points={v.map((n, i) => `${x(i)},${y(n)}`).join(" ")} />
      <circle cx={x(v.length - 1)} cy={y(v.at(-1))} r="2.6" />
    </svg>
  );
}

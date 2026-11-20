"use client";

import { useEffect, useState } from "react";

// Decorazione ai margini della Home su PC — tracce blu ad angolo retto,
// come circuiti stampati, ispirate ai bordi dell'interfaccia nel
// riferimento, dello stesso blu dell'anello (Profilo3 non è arancione).
// Puramente ornamentale (aria-hidden), niente dati, nascosta sotto una
// certa larghezza dove non c'è spazio per lei.
//
// Le tracce sono casuali: generarle a livello di modulo le calcolerebbe
// anche lato server, con un risultato diverso da quello del client (il
// server e il browser hanno semi diversi per Math.random) — React vede due
// alberi diversi e segna un errore di hydration. Si generano invece dopo il
// montaggio, solo nel browser.

const W = 220;
const H = 900;
const TRACE_COUNT = 9;

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function makeTrace(side) {
  const fromEdge = side === "left" ? 0 : W;
  const sign = side === "left" ? 1 : -1;
  let x = fromEdge;
  let y = randRange(20, H - 20);
  const points = [[x, y]];
  const segments = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < segments; i++) {
    if (i % 2 === 0) {
      x += sign * randRange(24, 70);
      x = side === "left" ? Math.min(x, W - 10) : Math.max(x, 10);
    } else {
      y += Math.random() < 0.5 ? randRange(20, 90) : -randRange(20, 90);
      y = Math.max(10, Math.min(H - 10, y));
    }
    points.push([x, y]);
  }
  return points;
}

function Traces({ traces }) {
  return traces.map((pts, i) => {
    const last = pts[pts.length - 1];
    return (
      <g key={i}>
        <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#6f8cff" strokeWidth="1" opacity="0.3" />
        <circle cx={pts[0][0]} cy={pts[0][1]} r="2.5" fill="#6f8cff" opacity="0.4" />
        <circle cx={last[0]} cy={last[1]} r="3" fill="#c7d2fe" opacity="0.5" />
      </g>
    );
  });
}

export default function Profilo3CircuitDecor({ side }) {
  const [traces, setTraces] = useState(null);

  useEffect(() => {
    setTraces(Array.from({ length: TRACE_COUNT }, () => makeTrace(side)));
  }, [side]);

  if (!traces) return null;

  return (
    <div className={`profilo3-circuit profilo3-circuit-${side}`} aria-hidden="true">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <Traces traces={traces} />
      </svg>
    </div>
  );
}

"use client";

import { useState } from "react";
import { partiDaGruppi, gradino } from "@/lib/mappaMuscoli";

// La mappa del corpo, davanti e dietro, con i muscoli che si colorano in base alle serie fatte (5 dic 2026: "fai il corpo umano con
// i muscoli che si colorano come su Lyfta"). Disegnata da zero, nessuna immagine di altri. I dati sono quelli che Jarvis prende già da
// Lyfta (distribuzioneMuscoli in lib/palestraVista.js); da gruppi a parti del corpo: lib/mappaMuscoli.js. Più serie = colore più pieno,
// su quattro gradini (scala sotto la figura). Toccare un muscolo ne dice nome e serie. Stile in app/look-apple.css (.mappa-corpo).

// forme del lato sinistro (x 0-50, il centro del corpo è a 50); il lato destro è lo specchio
const DAVANTI = [
  ["trapezi", "M45 31 C41 33 37 35 34 38 L45 37 Z"],
  ["spalle", "M33 38 C26 38 22 44 22 52 C24 56 28 56 30 52 C31 46 33 42 37 40 Z"],
  ["petto", "M37 40 C42 38 48 39 49 41 L49 56 C44 59 37 58 33 54 C32 48 33 43 37 40 Z"],
  ["bicipiti", "M22 56 C19 61 18 70 20 78 C23 80 26 78 27 72 C28 64 27 59 25 56 Z"],
  ["avambracci", "M19 81 C16 91 15 100 16 110 L21 110 C23 100 24 91 26 81 Z"],
  ["addome", "M33 59 C36 63 38 72 40 92 L37 96 C34 86 32 72 32 61 Z"],
  ["quadricipiti", "M36 101 C31 113 30 131 33 150 C36 155 42 155 45 150 C47 133 48 115 47 103 C44 99 39 98 36 101 Z"],
  ["polpacci", "M35 161 C33 172 33 185 35 197 L41 197 C43 185 44 172 42 161 Z"],
];
const DIETRO = [
  ["trapezi", "M50 30 C45 31 39 35 35 39 L50 50 Z"],
  ["spalle", "M33 38 C26 38 22 44 22 52 C24 56 28 56 30 52 C31 46 33 42 36 40 Z"],
  ["dorsali", "M35 44 C33 55 35 66 40 78 C44 81 48 79 49 75 L49 52 C44 49 39 46 35 44 Z"],
  ["tricipiti", "M22 56 C19 61 18 70 20 78 C23 80 26 78 27 72 C28 64 27 59 25 56 Z"],
  ["avambracci", "M19 81 C16 91 15 100 16 110 L21 110 C23 100 24 91 26 81 Z"],
  ["lombari", "M42 80 C45 82 48 82 49 81 L49 93 C46 94 43 93 41 91 Z"],
  ["glutei", "M36 96 C34 104 36 114 44 116 C48 115 49 109 49 98 C45 95 40 94 36 96 Z"],
  ["femorali", "M35 120 C32 132 33 146 36 154 C40 156 44 154 46 148 C47 136 47 126 46 120 C42 118 38 118 35 120 Z"],
  ["polpacci", "M34 160 C31 168 32 178 36 187 C39 189 42 187 43 181 C44 173 43 165 42 160 Z"],
];
const ADDOMINALI = [[42, 60], [51, 60], [42, 71], [51, 71], [42, 82], [51, 82]];
const SPECCHIO = "translate(100 0) scale(-1 1)";
const NOMI = { collo: "Collo", trapezi: "Trapezi", spalle: "Spalle", petto: "Petto", bicipiti: "Bicipiti", tricipiti: "Tricipiti", avambracci: "Avambracci", addome: "Addome", dorsali: "Dorsali", lombari: "Lombari", glutei: "Glutei", quadricipiti: "Quadricipiti", femorali: "Femorali", polpacci: "Polpacci" };

function Neutri() {
  return (
    <>
      <ellipse cx="50" cy="15" rx="9" ry="11" className="mc-neutro" />
      {[false, true].map((sp) => (
        <g key={String(sp)} transform={sp ? SPECCHIO : undefined}>
          <ellipse cx="18" cy="115" rx="4" ry="6" className="mc-neutro" />
          <ellipse cx="40" cy="156" rx="5" ry="4" className="mc-neutro" />
          <path d="M34 199 L42 199 L43 205 L31 205 Z" className="mc-neutro" />
        </g>
      ))}
    </>
  );
}

export default function MappaMuscoli({ distribuzione, giorni = 7 }) {
  const { parti, senzaParte, max } = partiDaGruppi(distribuzione);
  const [scelto, setScelto] = useState(null);
  const classe = (p) => `mc-m mc-g${gradino(parti[p] || 0, max)}${scelto === p ? " scelto" : ""}`;
  const tocca = (p) => setScelto((x) => (x === p ? null : p));
  const muscolo = (nome, d, sp, key) => (
    <path key={key} d={d} className={classe(nome)} transform={sp ? SPECCHIO : undefined} onClick={() => tocca(nome)}>
      <title>{`${NOMI[nome]}: ${parti[nome] || 0} serie`}</title>
    </path>
  );
  const allenati = Object.keys(parti).sort((a, b) => parti[b] - parti[a]);
  const riassunto = allenati.length ? allenati.map((p) => `${NOMI[p]} ${parti[p]}`).join(", ") : "nessun muscolo";
  const nota = scelto ? `${NOMI[scelto]} · ${parti[scelto] ? `${parti[scelto]} serie` : "riposo"}` : "Tocca un muscolo";

  return (
    <div className="mappa-corpo">
      <p className="mappa-corpo-nota" aria-live="polite">{nota}</p>
      <svg viewBox="0 0 240 222" role="img" aria-label={`Muscoli allenati negli ultimi ${giorni} giorni: ${riassunto}`}>
        <g transform="translate(10 6)">
          <Neutri />
          <rect x="45" y="25" width="10" height="9" rx="3" className={classe("collo")} onClick={() => tocca("collo")}><title>{`Collo: ${parti.collo || 0} serie`}</title></rect>
          {DAVANTI.flatMap(([n, d], i) => [muscolo(n, d, false, `d${i}`), muscolo(n, d, true, `ds${i}`)])}
          {ADDOMINALI.map(([x, y], i) => (
            <rect key={`a${i}`} x={x} y={y} width="7" height="10" rx="2.5" className={classe("addome")} onClick={() => tocca("addome")}><title>{`Addome: ${parti.addome || 0} serie`}</title></rect>
          ))}
          <text x="50" y="214" textAnchor="middle" className="mc-et">Davanti</text>
        </g>
        <g transform="translate(130 6)">
          <Neutri />
          <rect x="45" y="25" width="10" height="9" rx="3" className={classe("collo")} onClick={() => tocca("collo")}><title>{`Collo: ${parti.collo || 0} serie`}</title></rect>
          {DIETRO.flatMap(([n, d], i) => [muscolo(n, d, false, `b${i}`), muscolo(n, d, true, `bs${i}`)])}
          <text x="50" y="214" textAnchor="middle" className="mc-et">Dietro</text>
        </g>
      </svg>
      <div className="mappa-corpo-scala" aria-hidden="true"><span>poche serie</span><i className="mc-g1" /><i className="mc-g2" /><i className="mc-g3" /><i className="mc-g4" /><span>tante</span></div>
      {senzaParte > 0 && <p className="mappa-corpo-extra">Più {senzaParte} serie di cardio o corpo intero, che non hanno un muscolo solo.</p>}
    </div>
  );
}

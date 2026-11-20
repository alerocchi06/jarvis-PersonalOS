"use client";

// La mappa del corpo (davanti e dietro) con i muscoli lavorati negli ultimi 7 giorni: più serie, più il colore è pieno.
// Disegnata da zero con forme semplici (nessuna immagine di altri). I nomi dei muscoli sono quelli di lib/forza.js.
const NEUTRO = "var(--border)";

function Parte({ nome, serie, max, children }) {
  const n = serie[nome] || 0;
  const pieno = n > 0;
  return (
    <g className={`mm-parte${pieno ? " on" : ""}`} fill={pieno ? "var(--accent)" : NEUTRO} fillOpacity={pieno ? 0.28 + 0.72 * (n / max) : 0.55}>
      <title>{`${nome}: ${n} ${n === 1 ? "serie" : "serie"}`}</title>
      {children}
    </g>
  );
}

export default function MappaMuscoli({ muscoli }) {
  const serie = Object.fromEntries((muscoli || []).map((m) => [m.nome, m.serie]));
  const max = Math.max(1, ...Object.values(serie));
  const riassunto = (muscoli || []).length ? (muscoli || []).map((m) => `${m.nome} ${m.serie}`).join(", ") : "nessun muscolo lavorato";
  const P = (props) => <Parte serie={serie} max={max} {...props} />;
  return (
    <svg className="mappa-muscoli" viewBox="0 0 220 214" role="img" aria-label={`Muscoli lavorati negli ultimi 7 giorni: ${riassunto}`}>
      {/* davanti */}
      <g>
        <circle cx="50" cy="16" r="10" fill={NEUTRO} fillOpacity="0.55" />
        <rect x="45" y="26" width="10" height="8" rx="3" fill={NEUTRO} fillOpacity="0.55" />
        <P nome="spalle"><circle cx="27" cy="43" r="9" /><circle cx="73" cy="43" r="9" /></P>
        <P nome="petto"><rect x="32" y="38" width="17" height="17" rx="6" /><rect x="51" y="38" width="17" height="17" rx="6" /></P>
        <P nome="addome"><rect x="38" y="58" width="24" height="32" rx="9" /></P>
        <P nome="bicipiti"><ellipse cx="18" cy="64" rx="6" ry="15" /><ellipse cx="82" cy="64" rx="6" ry="15" /></P>
        <ellipse cx="13" cy="95" rx="5" ry="14" fill={NEUTRO} fillOpacity="0.55" /><ellipse cx="87" cy="95" rx="5" ry="14" fill={NEUTRO} fillOpacity="0.55" />
        <P nome="quadricipiti"><ellipse cx="39" cy="124" rx="11" ry="26" /><ellipse cx="61" cy="124" rx="11" ry="26" /></P>
        <ellipse cx="39" cy="176" rx="7" ry="22" fill={NEUTRO} fillOpacity="0.55" /><ellipse cx="61" cy="176" rx="7" ry="22" fill={NEUTRO} fillOpacity="0.55" />
        <text x="50" y="210" textAnchor="middle" className="mm-etichetta">Davanti</text>
      </g>
      {/* dietro */}
      <g transform="translate(120 0)">
        <circle cx="50" cy="16" r="10" fill={NEUTRO} fillOpacity="0.55" />
        <rect x="45" y="26" width="10" height="8" rx="3" fill={NEUTRO} fillOpacity="0.55" />
        <P nome="spalle"><circle cx="27" cy="43" r="9" /><circle cx="73" cy="43" r="9" /></P>
        <P nome="dorsali"><rect x="33" y="40" width="34" height="38" rx="11" /></P>
        <P nome="tricipiti"><ellipse cx="18" cy="64" rx="6" ry="15" /><ellipse cx="82" cy="64" rx="6" ry="15" /></P>
        <ellipse cx="13" cy="95" rx="5" ry="14" fill={NEUTRO} fillOpacity="0.55" /><ellipse cx="87" cy="95" rx="5" ry="14" fill={NEUTRO} fillOpacity="0.55" />
        <P nome="glutei"><ellipse cx="42" cy="98" rx="11" ry="10" /><ellipse cx="58" cy="98" rx="11" ry="10" /></P>
        <P nome="femorali"><ellipse cx="39" cy="130" rx="10" ry="20" /><ellipse cx="61" cy="130" rx="10" ry="20" /></P>
        <P nome="polpacci"><ellipse cx="39" cy="176" rx="7" ry="22" /><ellipse cx="61" cy="176" rx="7" ry="22" /></P>
        <text x="50" y="210" textAnchor="middle" className="mm-etichetta">Dietro</text>
      </g>
    </svg>
  );
}

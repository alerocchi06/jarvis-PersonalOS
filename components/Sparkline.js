// Un minigrafico a tratto, non un componente di libreria — un polyline SVG
// che normalizza i valori sull'altezza disponibile. Nessun dato inventato:
// se arrivano meno di due punti non c'è una linea sensata da disegnare.
export default function Sparkline({ values, width = 72, height = 26, className = "" }) {
  const points = (values || []).filter((v) => typeof v === "number" && !Number.isNaN(v));
  if (points.length < 2) return null;

  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const step = width / (points.length - 1);
  const pad = 2;
  const coords = points
    .map((v, i) => {
      const x = i * step;
      const y = pad + (1 - (v - min) / range) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={`sparkline ${className}`} aria-hidden="true">
      <polyline points={coords} fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

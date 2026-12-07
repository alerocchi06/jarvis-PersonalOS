"use client";

import { useEffect, useId, useRef, useState } from "react";

// Grafico ad area in SVG puro (niente librerie): la linea del patrimonio
// con il riempimento sfumato sotto, tre tacche di data in basso, il
// punto più recente evidenziato e — col dito o col mouse — un cursore
// che legge il valore nel punto scelto. Si ridisegna con i dati che ha
// già chi lo usa: nessuna lettura in più.
// `invert`: quando scendere è la cosa buona (il peso), il verde va alla
// discesa.
// `fill`: il grafico occupa tutta l'altezza che il contenitore gli lascia
// (due schede affiancate restano alla pari senza buchi sotto una delle due).
// `timeScale`: l'asse orizzontale segue le DATE e non il numero dei punti (pesate irregolari: un buco di due settimane si vede come
// un buco, non come due punti vicini). `until`: la data a cui arriva l'asse (di solito oggi): se l'ultimo dato è vecchio, il grafico
// si ferma prima del bordo destro invece di fingere che sia recente.
export default function AreaChart({ points, format = (v) => v, height = 120, color = "var(--accent)", invert = false, fill = false, timeScale = false, until = null, estremi = false }) {
  const id = useId();
  const svgRef = useRef(null);
  const plotRef = useRef(null);
  const [hover, setHover] = useState(null); // indice del punto sotto il cursore
  // Larghezza reale del contenitore: il viewBox la segue, così cerchi e
  // testo restano proporzionati invece di essere stirati di lato.
  const [width, setWidth] = useState(600);
  const [boxHeight, setBoxHeight] = useState(0);
  const data = (points || []).filter((p) => typeof p.value === "number" && !Number.isNaN(p.value));
  const pronto = data.length >= 2;
  useEffect(() => {
    // In modalità "fill" si misura il riquadro che contiene il grafico (il
    // grafico dentro è assoluto e non ne cambia la misura): niente anelli
    // in cui il grafico si allarga, allarga la scheda e si riallarga.
    const el = fill ? plotRef.current : svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      setWidth(Math.max(120, Math.round(entry.contentRect.width)));
      if (fill) setBoxHeight(Math.round(entry.contentRect.height));
    });
    ro.observe(el);
    return () => ro.disconnect();
    // pronto: il grafico compare solo quando i dati arrivano (dopo il primo disegno) — senza questa dipendenza l'osservatore
    // restava attaccato a niente e il disegno restava stretto a 600 punti, centrato nella scheda.
  }, [fill, pronto]);
  if (!pronto) return null;

  const W = width;
  const H = fill && boxHeight > 0 ? boxHeight : height;
  const padX = 4;
  const padTop = 14;
  const padBottom = 22;
  const min = Math.min(...data.map((p) => p.value));
  const max = Math.max(...data.map((p) => p.value));
  const range = max - min || Math.abs(max) * 0.1 || 1;
  const T = (p) => Date.parse(String(p.date).length <= 10 ? `${p.date}T12:00:00Z` : p.date);
  const t0 = timeScale ? T(data[0]) : 0;
  const t1 = timeScale ? Math.max(T(data[data.length - 1]), until ? T({ date: until }) : 0) : 1;
  const span = Math.max(1, t1 - t0);
  const x = (i) => (timeScale ? padX + ((T(data[i]) - t0) / span) * (W - padX * 2) : padX + (i / (data.length - 1)) * (W - padX * 2));
  const y = (v) => padTop + (1 - (v - min) / range) * (H - padTop - padBottom);

  const line = data.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const area = `${line} L${x(data.length - 1).toFixed(1)},${H - padBottom} L${x(0).toFixed(1)},${H - padBottom} Z`;

  const ticks = [0, Math.floor((data.length - 1) / 2), data.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  const tickLabel = (p) => new Date(p.date).toLocaleDateString("it-IT", { day: "numeric", month: "short" });
  // con l'asse sul tempo le tacche stanno a inizio, metà e fine dell'ASSE (non dei punti)
  const tacche = timeScale
    ? [0, 0.5, 1].map((f) => ({ x: padX + f * (W - padX * 2), testo: new Date(t0 + f * span).toLocaleDateString("it-IT", { day: "numeric", month: "short" }), anchor: f === 0 ? "start" : f === 1 ? "end" : "middle" }))
    : ticks.map((i) => ({ x: x(i), testo: tickLabel(data[i]), anchor: i === 0 ? "start" : i === data.length - 1 ? "end" : "middle" }));

  function onMove(e) {
    const rect = svgRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const rel = ((clientX - rect.left) / rect.width) * W;
    if (timeScale) {
      let best = 0;
      for (let k = 1; k < data.length; k++) if (Math.abs(x(k) - rel) < Math.abs(x(best) - rel)) best = k;
      setHover(best);
      return;
    }
    const i = Math.round(((rel - padX) / (W - padX * 2)) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  }

  const last = data[data.length - 1];
  const cur = hover != null ? data[hover] : null;
  const up = last.value >= data[0].value;
  const good = invert ? !up : up;

  return (
    <div className={`area-chart${fill ? " fill" : ""}`} style={{ "--chart-color": color }}>
      <div className="area-chart-readout" aria-live="polite">
        {cur ? (
          <>
            <strong>{format(cur.value)}</strong>
            <span>{new Date(cur.date).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}</span>
          </>
        ) : (
          <>
            <strong className={good ? "up" : "down"}>{up ? "▲" : "▼"} {format(Math.round(Math.abs(last.value - data[0].value) * 100) / 100)}</strong>
            <span>dal {tickLabel(data[0])}</span>
          </>
        )}
      </div>
      <div ref={plotRef} className={fill ? "area-chart-plot" : undefined} style={fill ? undefined : { display: "contents" }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="area-chart-svg"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        onTouchStart={onMove}
        onTouchMove={onMove}
        onTouchEnd={() => setHover(null)}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-color)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--chart-color)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {(estremi ? [0, 1] : [0.25, 0.5, 0.75]).map((f) => (
          <line key={f} x1={padX} x2={W - padX} y1={padTop + f * (H - padTop - padBottom)} y2={padTop + f * (H - padTop - padBottom)} className="area-chart-grid" />
        ))}
        {/* `estremi`: le due righe sono il valore più alto e il più basso, con la cifra scritta: senza, la linea non si sa leggere */}
        {estremi && [[max, padTop - 4], [min, H - padBottom - 4]].map(([v, ty], k) => (max !== min || k === 0) && <text key={k} x={W - padX} y={ty} textAnchor="end" className="area-chart-tick">{format(v)}</text>)}
        <path d={area} fill={`url(#${id}-fill)`} className="area-chart-area" />
        <path d={line} fill="none" className="area-chart-line" vectorEffect="non-scaling-stroke" pathLength="1" />
        {tacche.map((t, k) => (
          <text key={k} x={t.x} y={H - 6} className="area-chart-tick" textAnchor={t.anchor}>
            {t.testo}
          </text>
        ))}
        {cur ? (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={padTop} y2={H - padBottom} className="area-chart-cursor" vectorEffect="non-scaling-stroke" />
            <circle cx={x(hover)} cy={y(cur.value)} r="5" className="area-chart-dot" vectorEffect="non-scaling-stroke" />
          </>
        ) : (
          <circle cx={x(data.length - 1)} cy={y(last.value)} r="5" className="area-chart-dot area-chart-dot-last" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      </div>
    </div>
  );
}

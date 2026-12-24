"use client";

import { useMemo, useState } from "react";
import { AREE_NEURONI, costruisciGrafoMemoria } from "@/lib/grafoMemoria";

// Vista interattiva "a neuroni" del Secondo Cervello (ricordi + documenti sul Mac).
// Zero librerie esterne, zero chiamate AI: tutta la disposizione viene da lib/grafoMemoria.js.
export default function GrafoMemoria({ note = [], documenti = [], onChiedi = null, onElimina = null }) {
  const [filtroArea, setFiltroArea] = useState("tutte");
  const [selezionatoId, setSelezionatoId] = useState(null);

  const grafo = useMemo(
    () => costruisciGrafoMemoria({ note, documenti, filtroArea, maxNodi: 24 }),
    [note, documenti, filtroArea]
  );

  const nodoAttivo = useMemo(
    () => grafo.nodi.find((n) => n.id === selezionatoId) || grafo.nodi[0] || null,
    [grafo.nodi, selezionatoId]
  );

  const areeDisponibili = Object.values(AREE_NEURONI).filter((a) => (grafo.conteggi[a.id] || 0) > 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }} role="tablist" aria-label="Filtra neuroni per area">
        <button
          type="button"
          role="tab"
          aria-selected={filtroArea === "tutte"}
          onClick={() => { setFiltroArea("tutte"); setSelezionatoId(null); }}
          style={{
            minHeight: 34, padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer",
            border: filtroArea === "tutte" ? "1px solid var(--accent)" : "1px solid var(--border)",
            background: filtroArea === "tutte" ? "color-mix(in srgb, var(--accent) 18%, transparent)" : "var(--bg-sunken)",
            color: "var(--text)",
          }}
        >
          Tutti ({grafo.conteggi.tutte})
        </button>
        {areeDisponibili.map((a) => (
          <button
            key={a.id}
            type="button"
            role="tab"
            aria-selected={filtroArea === a.id}
            onClick={() => { setFiltroArea(a.id); setSelezionatoId(null); }}
            style={{
              minHeight: 34, padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer",
              display: "inline-flex", alignItems: "center", gap: 6,
              border: filtroArea === a.id ? `1px solid ${a.colore}` : "1px solid var(--border)",
              background: filtroArea === a.id ? `${a.colore}26` : "var(--bg-sunken)",
              color: "var(--text)",
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: a.colore, flexShrink: 0 }} />
            {a.nome} ({grafo.conteggi[a.id]})
          </button>
        ))}
      </div>

      <svg
        viewBox="0 0 360 240"
        role="img"
        aria-label={`Mappa neurale con ${grafo.nodi.length} ricordi e documenti`}
        style={{
          width: "100%", height: "auto", maxHeight: 240, borderRadius: 12,
          background: "radial-gradient(circle at 50% 50%, rgba(56,189,248,0.12), rgba(10,14,24,0.85) 75%)",
          border: "1px solid var(--border)",
        }}
      >
        <defs>
          <filter id="jarvis-neurone-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {grafo.archi.map((a, idx) => {
          const attivo = nodoAttivo && (a.da === nodoAttivo.id || a.a === nodoAttivo.id);
          return (
            <line
              key={`${a.da}-${a.a}-${idx}`}
              x1={a.x1}
              y1={a.y1}
              x2={a.x2}
              y2={a.y2}
              stroke={a.colore}
              strokeWidth={a.tipo === "sinapsi" ? (attivo ? 1.8 : 1.1) : (attivo ? 1.5 : 0.7)}
              strokeOpacity={a.tipo === "sinapsi" ? (attivo ? 0.85 : 0.42) : (attivo ? 0.65 : 0.2)}
              strokeDasharray={a.tipo === "sinapsi" ? "3 2" : undefined}
            />
          );
        })}

        {/* Nucleo centrale */}
        <g>
          <circle cx={grafo.centro.x} cy={grafo.centro.y} r="16" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1.4" />
          <circle cx={grafo.centro.x} cy={grafo.centro.y} r="7" fill="#38bdf8" filter="url(#jarvis-neurone-glow)" />
          <text x={grafo.centro.x} y={grafo.centro.y + 27} textAnchor="middle" fill="#cbd5e1" fontSize="9" fontWeight="600">
            Jarvis
          </text>
        </g>

        {/* Neuroni */}
        {grafo.nodi.map((n) => {
          const attivo = nodoAttivo?.id === n.id;
          const studio = n.source === "anteprima-studio";
          const segno = n.testo.startsWith("Esame di") ? "E" : n.testo.startsWith("Spostata") ? "✓"
            : /^(Senza posto|Da verificare)/.test(n.testo) ? "!" : n.testo.startsWith("Non spostata") ? "–" : "→";
          return (
            <g
              key={n.id}
              onClick={() => setSelezionatoId(n.id)}
              style={{ cursor: "pointer" }}
              role="button"
              tabIndex={0}
              aria-label={`${AREE_NEURONI[n.area]?.nome || "Ricordo"}: ${n.titolo}`}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelezionatoId(n.id); } }}
            >
              {/* Area di tocco ampia invisibile */}
              <circle cx={n.x} cy={n.y} r="18" fill="transparent" />
              {attivo && <circle cx={n.x} cy={n.y} r={n.r + 5} fill="none" stroke={n.colore} strokeWidth="1.5" strokeOpacity="0.85" />}
              <circle
                cx={n.x}
                cy={n.y}
                r={attivo ? n.r + 1.5 : n.r}
                fill={n.colore}
                filter="url(#jarvis-neurone-glow)"
              />
              {studio && (
                <g aria-hidden="true" pointerEvents="none">
                  <circle cx={n.x} cy={n.y} r="10" fill="#14182a" stroke={segno === "!" ? "#ffb648" : segno === "✓" ? "#52e3ab" : "#c4b5fd"} strokeWidth={attivo ? 3 : 1.5} />
                  <text x={n.x} y={n.y + 4} textAnchor="middle" fill="#fff" fontSize="12" fontWeight="700">{segno}</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {nodoAttivo && (
        <div
          style={{
            padding: "10px 12px", borderRadius: 10, background: "var(--bg-sunken)",
            border: `1px solid ${nodoAttivo.colore}55`, display: "flex", flexDirection: "column", gap: 6,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: nodoAttivo.colore }}>
              {AREE_NEURONI[nodoAttivo.area]?.nome || "Ricordo"} {nodoAttivo.tipo === "documento" ? "· File Mac" : ""}
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              {onChiedi && nodoAttivo.source !== "anteprima-studio" && (
                <button
                  type="button"
                  onClick={() => onChiedi(
                    nodoAttivo.tipo === "documento"
                      ? `Riassumi i punti chiave di ${nodoAttivo.titolo}`
                      : `Approfondisci questo ricordo: ${nodoAttivo.testo.slice(0, 120)}`
                  )}
                  style={{
                    minHeight: 32, padding: "4px 10px", borderRadius: 8, border: "1px solid var(--border-strong)",
                    background: "var(--bg-card)", color: "var(--text)", fontSize: 12, fontWeight: 600, cursor: "pointer",
                  }}
                >
                  Chiedi a Jarvis
                </button>
              )}
              {onElimina && nodoAttivo.tipo === "ricordo" && nodoAttivo.source === "memoria" && nodoAttivo.rawId && (
                <button
                  type="button"
                  onClick={() => onElimina(nodoAttivo.rawId)}
                  aria-label="Dimentica questa nota"
                  style={{
                    minHeight: 32, padding: "4px 9px", borderRadius: 8, border: "1px solid var(--border)",
                    background: "transparent", color: "var(--text-dim)", fontSize: 12, cursor: "pointer",
                  }}
                >
                  Dimentica
                </button>
              )}
            </div>
          </div>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "var(--text)" }}>
            {nodoAttivo.testo.slice(0, 240)}
          </p>
        </div>
      )}
    </div>
  );
}

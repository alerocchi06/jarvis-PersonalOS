"use client";

import { useState } from "react";
import {
  GRAVITA_STANDARD,
  SCHEDA_PENDOLO,
  calcolaPeriodoPendolo,
  calcolaPeriodoDaOscillazioni,
  calibraGraficoDuePunti,
  esportaResocontoLaboratorio,
} from "@/lib/laboratorioFisica";

// Mark XVI (F01–F03, F05) — Scheda interattiva del Laboratorio in Università.
// Zero chiamate AI, zero scritture su database: solo fisica esatta con controllo dimensionale
// e confronto opzionale con una misura sperimentale (N oscillazioni) + incertezza esplicita.
export default function CardLaboratorioFisica() {
  const [aperto, setAperto] = useState(false);
  const [scheda, setScheda] = useState("pendolo"); // pendolo | grafico
  const [lunghezza, setLunghezza] = useState("1");
  const [unita, setUnita] = useState("m");
  const [gravita, setGravita] = useState(String(GRAVITA_STANDARD));

  const [tempoMisura, setTempoMisura] = useState("");
  const [cicli, setCicli] = useState("10");
  const [erroreMarc, setErroreMarc] = useState("0.05");
  const [copiato, setCopiato] = useState(false);

  // Stato Calibratore Grafico (F04)
  const [xPx1, setXPx1] = useState("100");
  const [xVal1, setXVal1] = useState("0");
  const [xPx2, setXPx2] = useState("500");
  const [xVal2, setXVal2] = useState("4");
  const [yPx1, setYPx1] = useState("400");
  const [yVal1, setYVal1] = useState("0");
  const [yPx2, setYPx2] = useState("100");
  const [yVal2, setYVal2] = useState("3");
  const [scalaX, setScalaX] = useState("lineare");
  const [scalaY, setScalaY] = useState("lineare");
  const [puntoPx, setPuntoPx] = useState("200");
  const [puntoPy, setPuntoPy] = useState("250");

  const num = (v) => Number(String(v).replace(",", "."));
  const grafico = scheda === "grafico"
    ? calibraGraficoDuePunti({
        asseX: { px1: num(xPx1), val1: num(xVal1), px2: num(xPx2), val2: num(xVal2) },
        asseY: { px1: num(yPx1), val1: num(yVal1), px2: num(yPx2), val2: num(yVal2) },
        scalaX,
        scalaY,
        puntiPixel: [{ px: num(puntoPx), py: num(puntoPy) }],
      })
    : null;

  const teorico = calcolaPeriodoPendolo({
    lunghezza: String(lunghezza).replace(",", "."),
    unita,
    gravita: String(gravita).replace(",", "."),
  });

  const misura = tempoMisura.trim()
    ? calcolaPeriodoDaOscillazioni({
        tempoSecondi: Number(String(tempoMisura).replace(",", ".")),
        cicli: Number(cicli),
        erroreMarcaturaSecondi: Number(String(erroreMarc).replace(",", ".")),
        periodoTeoricoSecondi: teorico.ok ? teorico.periodoSecondi : null,
      })
    : null;

  const sliderVal = teorico.ok ? Math.min(5, Math.max(0.1, teorico.lunghezzaMetri)) : 1;

  return (
    <div className="card c12" id="card-laboratorio-fisica">
      <div className="card-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h3 className="card-title">Laboratorio · {SCHEDA_PENDOLO.titolo}</h3>
          <span className="card-sub">{SCHEDA_PENDOLO.formula} · controllo unità e incertezza</span>
        </div>
        <button
          type="button"
          className="refresh-btn"
          style={{ minHeight: 40, padding: "0 14px" }}
          onClick={() => setAperto((v) => !v)}
          aria-expanded={aperto}
        >
          {aperto ? "Chiudi" : "Apri laboratorio"}
        </button>
      </div>

      {aperto && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="tablist" aria-label="Strumenti laboratorio">
            <button
              type="button"
              role="tab"
              aria-selected={scheda === "pendolo"}
              onClick={() => setScheda("pendolo")}
              style={{ minHeight: 40, padding: "0 14px", borderRadius: 999, border: "1px solid var(--border-strong)", background: scheda === "pendolo" ? "var(--accent)" : "var(--bg-sunken)", color: scheda === "pendolo" ? "var(--ink)" : "var(--text)", fontWeight: 600, cursor: "pointer" }}
            >
              Pendolo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scheda === "grafico"}
              onClick={() => setScheda("grafico")}
              style={{ minHeight: 40, padding: "0 14px", borderRadius: 999, border: "1px solid var(--border-strong)", background: scheda === "grafico" ? "var(--accent)" : "var(--bg-sunken)", color: scheda === "grafico" ? "var(--ink)" : "var(--text)", fontWeight: 600, cursor: "pointer" }}
            >
              Calibra grafico
            </button>
          </div>

          {scheda === "grafico" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 110px" }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Asse X: px1 → val1</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input type="text" inputMode="decimal" value={xPx1} onChange={(e) => setXPx1(e.target.value)} aria-label="X pixel 1" style={{ width: "50%", minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                    <input type="text" inputMode="decimal" value={xVal1} onChange={(e) => setXVal1(e.target.value)} aria-label="X valore 1" style={{ width: "50%", minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                  </div>
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 110px" }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Asse X: px2 → val2</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input type="text" inputMode="decimal" value={xPx2} onChange={(e) => setXPx2(e.target.value)} aria-label="X pixel 2" style={{ width: "50%", minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                    <input type="text" inputMode="decimal" value={xVal2} onChange={(e) => setXVal2(e.target.value)} aria-label="X valore 2" style={{ width: "50%", minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                  </div>
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, width: 105 }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Scala X</span>
                  <select value={scalaX} onChange={(e) => setScalaX(e.target.value)} style={{ minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }}>
                    <option value="lineare">Lineare</option>
                    <option value="log">Log</option>
                  </select>
                </label>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 110px" }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Asse Y: px1 → val1</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input type="text" inputMode="decimal" value={yPx1} onChange={(e) => setYPx1(e.target.value)} aria-label="Y pixel 1" style={{ width: "50%", minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                    <input type="text" inputMode="decimal" value={yVal1} onChange={(e) => setYVal1(e.target.value)} aria-label="Y valore 1" style={{ width: "50%", minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                  </div>
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 110px" }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Asse Y: px2 → val2</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input type="text" inputMode="decimal" value={yPx2} onChange={(e) => setYPx2(e.target.value)} aria-label="Y pixel 2" style={{ width: "50%", minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                    <input type="text" inputMode="decimal" value={yVal2} onChange={(e) => setYVal2(e.target.value)} aria-label="Y valore 2" style={{ width: "50%", minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                  </div>
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, width: 105 }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Scala Y</span>
                  <select value={scalaY} onChange={(e) => setScalaY(e.target.value)} style={{ minHeight: 40, padding: "0 8px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }}>
                    <option value="lineare">Lineare</option>
                    <option value="log">Log</option>
                  </select>
                </label>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 120px" }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Punto da leggere (px X)</span>
                  <input type="text" inputMode="decimal" value={puntoPx} onChange={(e) => setPuntoPx(e.target.value)} style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 120px" }}>
                  <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Punto da leggere (px Y)</span>
                  <input type="text" inputMode="decimal" value={puntoPy} onChange={(e) => setPuntoPy(e.target.value)} style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }} />
                </label>
              </div>
              {grafico && (
                <div style={{ padding: "12px 14px", borderRadius: 12, background: "var(--bg-sunken)", fontSize: 13 }} aria-live="polite">
                  {grafico.ok ? (
                    <>
                      <strong>Valore calibrato: X = {grafico.punti[0].x} (±{grafico.punti[0].incertezzaX}) · Y = {grafico.punti[0].y} (±{grafico.punti[0].incertezzaY})</strong>
                      {grafico.avvisi.map((av, i) => (
                        <div key={i} style={{ color: "var(--text-dim)", marginTop: 4 }}>⚠️ {av}</div>
                      ))}
                    </>
                  ) : (
                    <span style={{ color: "var(--red)" }}>{grafico.errore}</span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 120px" }}>
              <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Lunghezza (L)</span>
              <input
                type="text"
                inputMode="decimal"
                value={lunghezza}
                onChange={(e) => setLunghezza(e.target.value)}
                style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, width: 96 }}>
              <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Unità</span>
              <select
                value={unita}
                onChange={(e) => setUnita(e.target.value)}
                style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }}
              >
                <option value="m">m</option>
                <option value="cm">cm</option>
                <option value="mm">mm</option>
                <option value="dm">dm</option>
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 110px" }}>
              <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Gravità g (m/s²)</span>
              <input
                type="text"
                inputMode="decimal"
                value={gravita}
                onChange={(e) => setGravita(e.target.value)}
                style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }}
              />
            </label>
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Cursore rapido (metri): {sliderVal.toFixed(2)} m</span>
            <input
              type="range"
              min="0.1"
              max="5"
              step="0.05"
              value={sliderVal}
              onChange={(e) => { setUnita("m"); setLunghezza(e.target.value); }}
              style={{ width: "100%", minHeight: 40 }}
            />
          </label>

          <div style={{ padding: "12px 14px", borderRadius: 12, background: "var(--bg-sunken)" }} aria-live="polite">
            {teorico.ok ? (
              <>
                <div style={{ fontSize: 16, fontWeight: 700 }}>
                  Periodo calcolato: {teorico.periodoSecondi.toFixed(2)} s
                </div>
                <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginTop: 4 }}>
                  L = {teorico.lunghezzaMetri} m · g = {teorico.gravita} m/s² · Ipotesi: {SCHEDA_PENDOLO.ipotesi[0]}
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: "var(--red)" }}>{teorico.errore}</div>
            )}
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            <strong style={{ fontSize: 13 }}>Confronta con una misura reale (N oscillazioni)</strong>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 120px" }}>
                <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Tempo totale (s)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="es. 20.05"
                  value={tempoMisura}
                  onChange={(e) => setTempoMisura(e.target.value)}
                  style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, width: 96 }}>
                <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Cicli (N)</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={cicli}
                  onChange={(e) => setCicli(e.target.value)}
                  style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }}
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, width: 120 }}>
                <span style={{ fontSize: 12, color: "var(--text-dim)" }}>Errore ± (s)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={erroreMarc}
                  onChange={(e) => setErroreMarc(e.target.value)}
                  style={{ minHeight: 40, padding: "0 10px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--bg-sunken)", color: "var(--text)" }}
                />
              </label>
            </div>
            {misura && (
              <div style={{ padding: "10px 14px", borderRadius: 12, background: "var(--bg-sunken)", fontSize: 13 }} aria-live="polite">
                {misura.ok ? (
                  <>
                    <strong>Periodo misurato: {misura.periodoSecondi.toFixed(3)} ± {misura.incertezzaSecondi.toFixed(3)} s</strong>
                    {misura.scartoDaTeoricoSecondi != null && (
                      <div style={{ color: "var(--text-dim)", marginTop: 3 }}>
                        Scarto dal teorico: {misura.scartoDaTeoricoSecondi.toFixed(3)} s ·{" "}
                        {misura.compatibileConTeorico ? "compatibile entro l'incertezza" : "fuori dall'incertezza di marcatura"}
                      </div>
                    )}
                  </>
                ) : (
                  <span style={{ color: "var(--red)" }}>{misura.errore}</span>
                )}
              </div>
            )}
          </div>

          {teorico.ok && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="refresh-btn"
                style={{ minHeight: 40, padding: "0 14px" }}
                onClick={() => {
                  const json = esportaResocontoLaboratorio({
                    esperimenti: [teorico, ...(misura?.ok ? [misura] : [])],
                    note: "Esportato dal Laboratorio di Jarvis",
                  });
                  navigator.clipboard?.writeText(json).then(() => {
                    setCopiato(true);
                    setTimeout(() => setCopiato(false), 2500);
                  }).catch(() => {});
                }}
              >
                {copiato ? "Resoconto copiato ✓" : "Copia resoconto JSON"}
              </button>
            </div>
          )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

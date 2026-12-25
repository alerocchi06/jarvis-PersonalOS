"use client";

import { useEffect, useRef, useState } from "react";
import InfoButton from "./InfoButton";
import { IconSparkles } from "./icons";
import { APP } from "@/lib/app";
import { useDueTocchi } from "@/lib/dueTocchi";
import { avvisaNonSalvato } from "@/lib/avviso";
import {
  ACCENTI,
  PERSONALIZZA_DEFAULT,
  PERSONALIZZA_STORAGE_KEY,
  applicaPersonalizzaAlDocumento,
  interpretaRichiestaStile,
  unisciPersonalizza,
  validaPersonalizza,
} from "@/lib/personalizzaUtente";

// Personalizzazione "a caldo" di Jarvis (Gruppo 1):
// colore accento sicuro, dimensione testo, modalità compatta, personalità e comandi rapidi (0 ms).
// Nessuna chiamata AI all'apertura: legge solo la configurazione salvata.
export default function CardPersonalizza({ setTheme }) {
  const [cfg, setCfg] = useState(PERSONALIZZA_DEFAULT);
  const [caricato, setCaricato] = useState(false);
  const [richiesta, setRichiesta] = useState("");
  const [stilistaBusy, setStilistaBusy] = useState(false);
  const [esitoStilista, setEsitoStilista] = useState(null);
  const [personalita, setPersonalita] = useState("");
  const [fraseCmd, setFraseCmd] = useState("");
  const [rispostaCmd, setRispostaCmd] = useState("");
  const [salvato, setSalvato] = useState(false);
  const [errore, setErrore] = useState(null);
  const salvatoTimerRef = useRef(null);
  const dueTocchi = useDueTocchi();

  useEffect(() => () => clearTimeout(salvatoTimerRef.current), []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PERSONALIZZA_STORAGE_KEY);
      if (raw) {
        const local = validaPersonalizza(JSON.parse(raw));
        setCfg(local);
        setPersonalita(local.personalita);
        applicaPersonalizzaAlDocumento(local);
      }
    } catch {}

    let vivo = true;
    fetch("/api/personalizza", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!vivo || !d?.config) return;
        const clean = validaPersonalizza(d.config);
        setCfg(clean);
        setPersonalita(clean.personalita);
        applicaPersonalizzaAlDocumento(clean);
        try { localStorage.setItem(PERSONALIZZA_STORAGE_KEY, JSON.stringify(clean)); } catch {}
      })
      .catch(() => {})
      .finally(() => { if (vivo) setCaricato(true); });
    return () => { vivo = false; };
  }, []);

  async function salvaConfig(prossimo) {
    const clean = validaPersonalizza(prossimo);
    const prima = cfg;
    setCfg(clean);
    setPersonalita(clean.personalita);
    setErrore(null);
    setSalvato(false);
    applicaPersonalizzaAlDocumento(clean);
    try { localStorage.setItem(PERSONALIZZA_STORAGE_KEY, JSON.stringify(clean)); } catch {}

    const r = await fetch("/api/personalizza", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config: clean }),
    }).catch(() => null);
    if (!r?.ok) {
      setCfg(prima);
      setPersonalita(prima.personalita);
      applicaPersonalizzaAlDocumento(prima);
      try { localStorage.setItem(PERSONALIZZA_STORAGE_KEY, JSON.stringify(prima)); } catch {}
      avvisaNonSalvato("la personalizzazione");
      return false;
    }
    setSalvato(true);
    clearTimeout(salvatoTimerRef.current);
    salvatoTimerRef.current = setTimeout(() => setSalvato(false), 2200);
    return true;
  }

  async function applicaStilista(e) {
    e.preventDefault();
    setErrore(null);
    setEsitoStilista(null);
    const parsed = interpretaRichiestaStile(richiesta);
    if (parsed.ok) {
      if (parsed.tema && typeof setTheme === "function") setTheme(parsed.tema);
      const ok = await salvaConfig(unisciPersonalizza(cfg, parsed.patch));
      if (ok) {
        setEsitoStilista(parsed.riepilogo);
        setRichiesta("");
      }
      return;
    }
    // Richiesta libera (es. "stile rilassante per studiare la sera"): proviamo lo Stilista AI sicuro sul server.
    setStilistaBusy(true);
    try {
      const r = await fetch("/api/personalizza", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ richiesta }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.config) {
        setErrore(d?.error || parsed.errore);
        return;
      }
      const clean = validaPersonalizza(d.config);
      setCfg(clean);
      setPersonalita(clean.personalita);
      applicaPersonalizzaAlDocumento(clean);
      try { localStorage.setItem(PERSONALIZZA_STORAGE_KEY, JSON.stringify(clean)); } catch {}
      if (d.tema && typeof setTheme === "function") setTheme(d.tema);
      setEsitoStilista(d.riepilogo || "Stile aggiornato.");
      setRichiesta("");
    } catch {
      setErrore("Nessuna connessione, riprova.");
    } finally {
      setStilistaBusy(false);
    }
  }

  async function salvaPersonalita(e) {
    e.preventDefault();
    await salvaConfig({ ...cfg, personalita });
  }

  async function aggiungiComando(e) {
    e.preventDefault();
    if (!fraseCmd.trim() || !rispostaCmd.trim()) return;
    const nuovo = { id: `cmd-${Date.now()}`, frase: fraseCmd.trim(), risposta: rispostaCmd.trim() };
    const ok = await salvaConfig({ ...cfg, comandi: [nuovo, ...cfg.comandi] });
    if (ok) {
      setFraseCmd("");
      setRispostaCmd("");
    }
  }

  async function rimuoviComando(id) {
    if (!dueTocchi.chiedi(`cmd:${id}`)) return;
    await salvaConfig({ ...cfg, comandi: cfg.comandi.filter((c) => c.id !== id) });
  }

  async function ripristinaAspetto() {
    if (!dueTocchi.chiedi("reset-aspetto")) return;
    if (typeof setTheme === "function") setTheme("auto");
    const ok = await salvaConfig({ ...cfg, accento: "vermiglio", testo: "normale", compatto: false });
    if (ok) setEsitoStilista("Aspetto riportato ai valori originali.");
  }

  return (
    <div className="card c6" id="card-settings-personalizza">
      <div className="card-head">
        <h3 className="card-title">
          <IconSparkles className="settings-title-icon" aria-hidden="true" />
          Personalizza {APP.nome}
          <InfoButton
            label={`Personalizza ${APP.nome}`}
            text="Cambia colore, grandezza del testo, personalità e comandi rapidi senza rischiare di rompere nulla. Puoi tornare all'aspetto originale con un tocco."
          />
        </h3>
      </div>

      <form className="settings-form" onSubmit={applicaStilista} style={{ marginBottom: 14 }}>
        <label className="settings-field">
          <span>Chiedi una modifica rapida</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              type="text"
              value={richiesta}
              onChange={(e) => setRichiesta(e.target.value)}
              placeholder="es. colore blu e testo più grande"
              style={{ flex: "1 1 180px", minHeight: 40 }}
            />
            <button type="submit" className="refresh-btn" style={{ minHeight: 40 }} disabled={stilistaBusy || !richiesta.trim()}>
              {stilistaBusy ? "Applico…" : "Applica"}
            </button>
          </div>
        </label>
        {esitoStilista && <p className="settings-saved" role="status">{esitoStilista}</p>}
        {errore && <p className="settings-error" role="alert">{errore}</p>}
      </form>

      {APP.id === "jarvis" && (
        <>
          <span className="card-sub">Colore principale</span>
          <div className="pz-accenti" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            {Object.values(ACCENTI).map((a) => {
              const attivo = cfg.accento === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={attivo}
                  onClick={() => salvaConfig({ ...cfg, accento: a.id })}
                  className="refresh-btn"
                  style={{
                    minHeight: 40,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    borderColor: attivo ? "var(--accent)" : undefined,
                    fontWeight: attivo ? 600 : 400,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 999,
                      background: a.swatch,
                      display: "inline-block",
                    }}
                  />
                  {a.nome}
                </button>
              );
            })}
          </div>
        </>
      )}

      <span className="card-sub">Grandezza del testo</span>
      <div className="view-switch" style={{ width: "fit-content", marginBottom: 12 }}>
        <button type="button" className={cfg.testo === "piccolo" ? "active" : ""} onClick={() => salvaConfig({ ...cfg, testo: "piccolo" })}>Piccolo</button>
        <button type="button" className={cfg.testo === "normale" ? "active" : ""} onClick={() => salvaConfig({ ...cfg, testo: "normale" })}>Normale</button>
        <button type="button" className={cfg.testo === "grande" ? "active" : ""} onClick={() => salvaConfig({ ...cfg, testo: "grande" })}>Grande</button>
      </div>

      <div className="settings-toggle-list" style={{ marginBottom: 14 }}>
        <label className="settings-toggle">
          <span className="settings-toggle-label">Schede compatte</span>
          <input
            type="checkbox"
            checked={cfg.compatto}
            onChange={(e) => salvaConfig({ ...cfg, compatto: e.target.checked })}
          />
        </label>
      </div>

      <form className="settings-form" onSubmit={salvaPersonalita} style={{ marginBottom: 14 }}>
        <label className="settings-field">
          <span>Personalità e tono delle risposte</span>
          <input
            type="text"
            value={personalita}
            onChange={(e) => setPersonalita(e.target.value)}
            maxLength={240}
            placeholder="es. Rispondi in modo diretto, amichevole e con un filo di ironia"
            style={{ minHeight: 40 }}
          />
        </label>
        <div className="settings-form-actions">
          <button type="submit" style={{ minHeight: 40 }}>Salva tono</button>
          {salvato && <span className="settings-saved">Salvato ✓</span>}
        </div>
      </form>

      <span className="card-sub">Comandi rapidi (risposta immediata)</span>
      <form className="dizionario-form" onSubmit={aggiungiComando} style={{ marginBottom: 8 }}>
        <span className="settings-field">
          <input
            type="text"
            placeholder="Frase (es. buonanotte)"
            aria-label="Frase comando rapido"
            value={fraseCmd}
            onChange={(e) => setFraseCmd(e.target.value)}
            maxLength={60}
            style={{ minHeight: 40 }}
          />
        </span>
        <span className="settings-field">
          <input
            type="text"
            placeholder="Risposta o link"
            aria-label="Risposta comando rapido"
            value={rispostaCmd}
            onChange={(e) => setRispostaCmd(e.target.value)}
            maxLength={400}
            style={{ minHeight: 40 }}
          />
        </span>
        <button type="submit" className="refresh-btn" style={{ minHeight: 40 }} disabled={!fraseCmd.trim() || !rispostaCmd.trim()}>
          Aggiungi
        </button>
      </form>
      {!caricato ? (
        <p className="dim dizionario-vuoto">Carico…</p>
      ) : cfg.comandi.length === 0 ? (
        <p className="dim dizionario-vuoto">Nessun comando rapido ancora.</p>
      ) : (
        <ul className="dizionario-lista" style={{ marginBottom: 12 }}>
          {cfg.comandi.map((c) => (
            <li key={c.id}>
              <b>{c.frase}</b>
              <span className="dim">{c.risposta}</span>
              <button
                type="button"
                className={`dizionario-togli${dueTocchi.armato === `cmd:${c.id}` ? " in-conferma" : ""}`}
                aria-label={dueTocchi.armato === `cmd:${c.id}` ? `Conferma rimozione di ${c.frase}` : `Togli ${c.frase}`}
                onClick={() => rimuoviComando(c.id)}
              >
                {dueTocchi.armato === `cmd:${c.id}` ? "Togli?" : "×"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div style={{ marginTop: 10 }}>
        <button
          type="button"
          className="refresh-btn"
          style={{ minHeight: 40 }}
          onClick={ripristinaAspetto}
        >
          {dueTocchi.armato === "reset-aspetto" ? "Conferma ripristino aspetto?" : "Ripristina aspetto originale"}
        </button>
      </div>
    </div>
  );
}

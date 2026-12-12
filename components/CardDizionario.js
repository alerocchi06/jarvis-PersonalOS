"use client";

import { useEffect, useState } from "react";
import InfoButton from "./InfoButton";
import { useDueTocchi } from "@/lib/dueTocchi";
import { avvisaNonSalvato } from "@/lib/avviso";

// Il dizionario personale (5 dic 2026, lib/dizionario.js): le tue parole e cosa vogliono dire per te. Jarvis le usa per capire le
// catture ("da Gino" → la pizzeria, "al Ateneo" → l'università). Sta in Impostazioni → Profilo e aspetto (components/SettingsProfilo.js).
// Si legge quando la scheda compare (una lettura del database, nessuna AI).
export default function CardDizionario() {
  const [voci, setVoci] = useState(null);
  const [parola, setParola] = useState("");
  const [significato, setSignificato] = useState("");
  const [errore, setErrore] = useState(null);
  const [invio, setInvio] = useState(false);
  const dueTocchi = useDueTocchi();

  useEffect(() => {
    fetch("/api/dizionario").then((r) => (r.ok ? r.json() : { voci: [] })).then((d) => setVoci(d.voci || [])).catch(() => setVoci([]));
  }, []);

  async function aggiungi(e) {
    e.preventDefault();
    setErrore(null);
    setInvio(true);
    try {
      const r = await fetch("/api/dizionario", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ parola, significato }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErrore(d.error || "Non salvato, riprova."); return; }
      setVoci((v) => [d.voce, ...(v || []).filter((x) => x.parola.toLowerCase() !== d.voce.parola.toLowerCase())]);
      setParola("");
      setSignificato("");
    } catch {
      setErrore("Nessuna connessione, riprova.");
    } finally {
      setInvio(false);
    }
  }

  async function togli(id) {
    if (!dueTocchi.chiedi(id)) return;
    const prima = voci;
    setVoci((v) => v.filter((x) => x.id !== id));
    const r = await fetch("/api/dizionario", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
    if (!r?.ok) { setVoci(prima); avvisaNonSalvato("la rimozione della parola"); }
  }

  return (
    <div className="card c6" id="card-dizionario">
      <div className="card-head">
        <h3 className="card-title">
          Il tuo dizionario
          <InfoButton label="Il tuo dizionario" text="Le tue parole e cosa vogliono dire per te: «Gino» = la pizzeria sotto casa, «Ateneo» = università. Jarvis le usa per capire meglio quello che scrivi o detti. Niente parole di tempo (domani, pranzo…): confonderebbero le date." />
        </h3>
      </div>
      <form className="dizionario-form" onSubmit={aggiungi}>
        <span className="settings-field"><input type="text" placeholder="Parola (es. Gino)" aria-label="Parola" value={parola} onChange={(e) => setParola(e.target.value)} maxLength={40} /></span>
        <span className="settings-field"><input type="text" placeholder="Cosa vuol dire (es. la pizzeria sotto casa)" aria-label="Significato" value={significato} onChange={(e) => setSignificato(e.target.value)} maxLength={120} /></span>
        <button type="submit" className="refresh-btn" disabled={invio || !parola.trim() || !significato.trim()}>{invio ? "…" : "Aggiungi"}</button>
      </form>
      {errore && <p className="settings-error" role="alert">{errore}</p>}
      {voci === null ? (
        <p className="dim dizionario-vuoto">Carico…</p>
      ) : voci.length === 0 ? (
        <p className="dim dizionario-vuoto">Ancora nessuna parola.</p>
      ) : (
        <ul className="dizionario-lista">
          {voci.map((v) => (
            <li key={v.id}>
              <b>{v.parola}</b>
              <span className="dim">{v.significato}</span>
              <button
                type="button"
                className={`dizionario-togli${dueTocchi.armato === v.id ? " in-conferma" : ""}`}
                aria-label={dueTocchi.armato === v.id ? `Conferma rimozione di ${v.parola}` : `Togli ${v.parola}`}
                onClick={() => togli(v.id)}
              >
                {dueTocchi.armato === v.id ? "Togli?" : "×"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

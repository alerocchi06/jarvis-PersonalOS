"use client";

import { useCallback, useEffect, useState } from "react";
import { togliIncarico } from "@/lib/togliIncarico";

const eur = (n) => (n == null ? "" : `${Number(n).toLocaleString("it-IT", { minimumFractionDigits: 2 })} €`);

// "Le mie ricerche": scrivi cosa cerchi (es. «monitor» o «monitor 27 pollici sotto 200 euro») e la ricerca resta salvata: Jarvis guarda il canale
// di offerte (offertedale) di tanto in tanto e, a ogni offerta nuova che combacia, ti avvisa. Va avanti finché non la annulli con la ✕.
export default function CardCanale({ active }) {
  const [richieste, setRichieste] = useState(null);
  const [testo, setTesto] = useState("");
  const [invio, setInvio] = useState(false);
  const [msg, setMsg] = useState("");

  const carica = useCallback(() => fetch("/api/offerte", { cache: "no-store" }).then((r) => r.json()).then((d) => setRichieste(d.richieste || [])).catch(() => setRichieste((x) => x || [])), []);
  useEffect(() => { if (active) carica(); }, [active, carica]);

  async function aggiungi(e) {
    e.preventDefault();
    if (!testo.trim() || invio) return;
    setInvio(true); setMsg("");
    try {
      const r = await fetch("/api/offerte", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ testo }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setMsg(d.error || "Non sono riuscito a salvarla.");
      else { setTesto(""); setMsg(d.trovate?.length ? "Salvata: ce ne sono già, eccole sotto." : "Salvata: ti avviso a ogni offerta nuova."); await carica(); }
    } catch { setMsg("Niente rete: riprova."); }
    setInvio(false);
  }
  async function annulla(id) {
    const prima = richieste;
    setRichieste((l) => (l || []).filter((x) => x.id !== id));
    togliIncarico(id, () => setRichieste(prima), "l'offerta tolta");
  }

  const lista = richieste || [];

  return (
    <div className="canale">
      <h3 className="canale-titolo">Le mie ricerche</h3>
      <form className="canale-cerca" onSubmit={aggiungi}>
        <input type="text" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="es. monitor, oppure monitor sotto 200 euro" enterKeyHint="send" maxLength={120} />
        <button type="submit" disabled={!testo.trim() || invio} aria-label="Salva la ricerca">{invio ? "…" : "+"}</button>
      </form>
      {msg && <p className="dim canale-msg" role="status">{msg}</p>}
      {lista.map((r) => (
        <section key={r.id} className="canale-ricerca">
          <div className="canale-ricerca-testa">
            <span>🔎 <b>{r.testo}</b></span>
            <button type="button" className="canale-x" onClick={() => annulla(r.id)} aria-label={`Annulla la ricerca ${r.testo}`}>✕ Annulla</button>
          </div>
          {r.trovate.length === 0 ? <em className="dim">Ancora niente: ti avviso appena esce.</em> : r.trovate.map((t, i) => (
            <a key={i} href={t.link || t.telegram} target="_blank" rel="noopener noreferrer" className="canale-post">
              {t.miniatura ? <img src={t.miniatura} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : <span className="canale-nofoto" aria-hidden="true">🏷</span>}
              <span className="canale-testo"><b>{t.nome}</b><em>{eur(t.prezzo)}{t.vecchio != null ? ` · era ${eur(t.vecchio)}` : ""}</em></span>
            </a>
          ))}
        </section>
      ))}
      {richieste && lista.length === 0 && <p className="dim">Nessuna ricerca salvata. Scrivi sopra cosa ti serve (anche solo «monitor»): resta attiva finché non la annulli.</p>}
    </div>
  );
}

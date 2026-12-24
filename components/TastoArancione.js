"use client";

import { useEffect, useRef, useState } from "react";
import { BOT_TASTO_ARANCIONE, MODELLI_TASTO_ARANCIONE, preparaRichiestaArancione } from "@/lib/tastoArancione";

// "Tasto Arancione" (ispirato al pulsante mobile del Blueprint):
// invia al volo un'idea, una bozza tecnica o un'analisi documenti ai bot del Mac da iPhone o web,
// con scudo privacy automatico e stato live della risposta.
export default function TastoArancione({ onChiudi, macAcceso = false }) {
  const [modelloId, setModelloId] = useState(MODELLI_TASTO_ARANCIONE[0].id);
  const [bot, setBot] = useState(MODELLI_TASTO_ARANCIONE[0].bot);
  const [testo, setTesto] = useState("");
  const [stato, setStato] = useState({ fase: "pronto", messaggio: "", esito: "" });
  const [jobId, setJobId] = useState(null);
  const pollRef = useRef(null);

  const modello = MODELLI_TASTO_ARANCIONE.find((m) => m.id === modelloId) || MODELLI_TASTO_ARANCIONE[0];

  useEffect(() => {
    if (!jobId) return undefined;
    let attivo = true;
    let tentativi = 0;
    const scadenza = Date.now() + 5 * 60 * 1000;
    const programmaProssimo = () => {
      if (!attivo) return;
      if (Date.now() >= scadenza) {
        setJobId(null);
        setStato({
          fase: "in-attesa",
          messaggio: `${bot} sta ancora lavorando o il Mac è spento. La risposta arriverà appena si ricollega.`,
          esito: "",
        });
        return;
      }
      const attesaMs = tentativi < 10 ? 3000 : 10000;
      pollRef.current = setTimeout(controlla, attesaMs);
    };
    const controlla = async () => {
      if (!attivo) return;
      if (typeof document !== "undefined" && document.hidden) {
        programmaProssimo();
        return;
      }
      tentativi += 1;
      try {
        const res = await fetch(`/api/mausbot?id=${encodeURIComponent(jobId)}`, { cache: "no-store" });
        if (!res.ok || !attivo) { programmaProssimo(); return; }
        const d = await res.json();
        if (!attivo) return;
        if (d.stato === "fatto" || d.stato === "errore") {
          pollRef.current = null;
          setJobId(null);
          setStato({
            fase: d.stato === "fatto" ? "fatto" : "errore",
            messaggio: d.stato === "fatto" ? `Risposta pronta da ${d.bot || bot}` : "Il bot ha segnalato un errore.",
            esito: d.esito || "",
          });
          return;
        }
      } catch {}
      programmaProssimo();
    };
    pollRef.current = setTimeout(controlla, 3000);
    return () => {
      attivo = false;
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, [jobId, bot]);

  async function invia(e) {
    e.preventDefault();
    const prep = preparaRichiestaArancione({ bot, testo, modelloId });
    if (!prep.ok) {
      setStato({ fase: "errore", messaggio: prep.error, esito: "" });
      return;
    }
    setStato({ fase: "invio", messaggio: `Invio a ${prep.bot} sul Mac…`, esito: "" });
    try {
      const res = await fetch("/api/mausbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bot: prep.bot, testo: prep.testo }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Invio non riuscito");
      setTesto("");
      setJobId(d.id || null);
      setStato({
        fase: "attesa",
        messaggio: d.macAcceso
          ? `${prep.bot} sta lavorando sul Mac… (la risposta arriva anche su WhatsApp)`
          : `Richiesta in coda per ${prep.bot}: parte appena il Mac si sveglia.`,
        esito: "",
      });
    } catch (err) {
      setStato({ fase: "errore", messaggio: err.message || "Errore di rete.", esito: "" });
    }
  }

  return (
    <aside
      className="hud-memoria"
      aria-label="Tasto Arancione · Lancia bot sul Mac"
      style={{ borderColor: "rgba(249, 115, 22, 0.55)" }}
    >
      <header>
        <b style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: "50%", background: "#f97316", display: "inline-block" }} />
          Tasto Arancione · Bot Mac
        </b>
        <button type="button" onClick={onChiudi} aria-label="Chiudi">✕</button>
      </header>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12, color: "var(--text-dim)" }}>
        <span>{macAcceso ? "● Mac acceso e pronto" : "○ Mac in riposo (accoda il lavoro)"}</span>
        <span>Privacy attiva</span>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {MODELLI_TASTO_ARANCIONE.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => { setModelloId(m.id); setBot(m.bot); }}
            style={{
              minHeight: 40, padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: "pointer",
              border: modelloId === m.id ? "1px solid #f97316" : "1px solid var(--border)",
              background: modelloId === m.id ? "rgba(249, 115, 22, 0.18)" : "var(--bg-sunken)",
              color: "var(--text)",
            }}
          >
            {m.titolo}
          </button>
        ))}
      </div>

      <form onSubmit={invia} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-dim)" }}>
          <span>Bot:</span>
          <select
            value={bot}
            onChange={(e) => setBot(e.target.value)}
            aria-label="Scegli bot sul Mac"
            style={{
              minHeight: 36, padding: "4px 8px", borderRadius: 8, border: "1px solid var(--border)",
              background: "var(--bg-sunken)", color: "var(--text)", fontFamily: "inherit", fontSize: 13,
            }}
          >
            {BOT_TASTO_ARANCIONE.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>

        <textarea
          rows={3}
          value={testo}
          maxLength={1000}
          onChange={(e) => setTesto(e.target.value)}
          placeholder={modello.placeholder}
          aria-label="Richiesta rapida per il bot sul Mac"
          style={{
            width: "100%", borderRadius: 10, border: "1px solid var(--border)",
            background: "var(--bg-sunken)", color: "var(--text)", padding: "9px 10px",
            fontFamily: "inherit", fontSize: 13.5, lineHeight: 1.45, resize: "vertical",
          }}
        />

        <button
          type="submit"
          disabled={stato.fase === "invio" || !testo.trim()}
          style={{
            minHeight: 42, borderRadius: 10, border: 0, cursor: "pointer",
            background: "#ea580c", color: "#fff", fontFamily: "inherit", fontSize: 13.5, fontWeight: 700,
            opacity: stato.fase === "invio" || !testo.trim() ? 0.55 : 1,
          }}
        >
          {stato.fase === "invio" ? "Invio al Mac…" : `Invia a ${bot}`}
        </button>
      </form>

      {stato.messaggio && (
        <p style={{ margin: 0, fontSize: 12.5, color: stato.fase === "errore" ? "#f87171" : "var(--text-dim)" }}>
          {stato.messaggio}
        </p>
      )}
      {stato.esito && (
        <div
          style={{
            maxHeight: 180, overflowY: "auto", padding: "9px 10px", borderRadius: 10,
            background: "var(--bg-sunken)", border: "1px solid var(--border)",
            fontSize: 12.5, lineHeight: 1.5, whiteSpace: "pre-wrap", color: "var(--text)",
          }}
        >
          {stato.esito}
        </div>
      )}
    </aside>
  );
}

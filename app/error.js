"use client";

import { useEffect } from "react";
import { APP } from "@/lib/app";
import { isStaleBuildError, STALE_BUILD_RELOAD_FLAG as RELOAD_FLAG } from "@/lib/staleBuild";

// Senza questo file, un errore di rendering non gestito altrove mostrava
// la schermata generica di Next (in sviluppo) o una pagina bianca senza
// nessuna indicazione (in produzione) — nessun marchio, nessun modo di
// riprovare senza ricaricare a mano.

// Una versione vecchia dell'app che chiede un pezzo di codice sparito
// dopo un deploy (vedi lib/staleBuild.js) finiva qui, e "Riprova" (reset)
// ritentava la stessa pagina vecchia, che ricadeva nello stesso 404: si
// usciva solo ricaricando a mano. Qui si riconosce il caso e si ricarica
// da soli, una volta sola per sessione.

export default function ErrorPage({ error, reset }) {
  const stale = isStaleBuildError(error);

  useEffect(() => {
    console.error(error);
    if (!stale) return undefined;
    // Fino a due ricariche automatiche, a distanza di un secondo e mezzo
    // (la prima può cadere mentre il deploy sta ancora finendo): oltre,
    // si lascia il pulsante — se la rete è giù, ricaricare non aiuta.
    let attempts = 0;
    try {
      attempts = Number(sessionStorage.getItem(RELOAD_FLAG) || 0);
      if (attempts >= 2) return undefined;
      sessionStorage.setItem(RELOAD_FLAG, String(attempts + 1));
    } catch {
      // sessionStorage assente o bloccato: si ricarica comunque, il caso
      // peggiore è un secondo giro di questa schermata.
    }
    const id = setTimeout(() => window.location.reload(), attempts === 0 ? 300 : 1500);
    return () => clearTimeout(id);
  }, [error, stale]);

  function retry() {
    if (stale) window.location.reload();
    else reset();
  }

  // Stili in linea, non dal foglio globale: quando è proprio il CSS a non
  // essersi caricato (il caso "versione vecchia"), questa pagina deve
  // restare leggibile lo stesso — prima compariva con l'icona a tutto
  // schermo e il testo nudo.
  const page = { minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#08090c", color: "#f1f2f4", fontFamily: "-apple-system, system-ui, sans-serif", padding: "24px" };
  const card = { width: "min(340px, 100%)", background: "#101317", border: "1px solid #21252c", borderRadius: "16px", padding: "28px 24px", display: "flex", flexDirection: "column", gap: "12px", textAlign: "center" };
  const brand = { display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontWeight: 700, fontSize: "18px" };
  const button = { appearance: "none", border: "none", background: "#5b8fff", color: "#0a0c0f", borderRadius: "10px", padding: "11px 16px", fontWeight: 700, fontSize: "14px", cursor: "pointer", fontFamily: "inherit" };

  return (
    <div className="state-page" style={page}>
      <div className="state-card" style={card}>
        <div className="state-brand" style={brand}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#5b8fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5z" />
            <path d="M2 17l10 5 10-5" />
            <path d="M2 12l10 5 10-5" />
          </svg>
          {APP.nome}
        </div>
        <div className="state-title" style={{ fontSize: "16px", fontWeight: 600 }}>{stale ? `${APP.nome} si è aggiornato` : "Qualcosa è andato storto"}</div>
        <div className="state-body" style={{ fontSize: "13px", color: "#949aa2", lineHeight: 1.5 }}>
          {stale
            ? "C'è una versione nuova: ricarico la pagina."
            : "Un errore imprevisto ha interrotto questa pagina — di solito riprovare basta."}
        </div>
        <div className="state-actions">
          <button type="button" onClick={retry} style={button}>{stale ? "Ricarica" : "Riprova"}</button>
        </div>
      </div>
    </div>
  );
}

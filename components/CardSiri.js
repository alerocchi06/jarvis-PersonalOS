"use client";

import { useEffect, useState } from "react";
import { IconPlug } from "./icons";
import { APP } from "@/lib/app";

// "Ehi Siri, Jarvis" (5 dic 2026, app/api/siri/route.js): come costruire i due Comandi rapidi sull'iPhone. Solo istruzioni e
// l'indirizzo da copiare: nessuna chiamata, nessun dato. La chiave (SIRI_TOKEN) NON si mostra qui: sta sul server e la sai tu.
export default function CardSiri() {
  const [indirizzo, setIndirizzo] = useState("");
  const [copiato, setCopiato] = useState(false);
  useEffect(() => { setIndirizzo(`${window.location.origin}/api/siri`); }, []);

  async function copia() {
    try { await navigator.clipboard.writeText(indirizzo); setCopiato(true); } catch { setCopiato(false); }
  }

  return (
    <div className="card c12" id="card-settings-siri">
      <div className="card-head"><h3 className="card-title"><IconPlug className="settings-title-icon" aria-hidden="true" />{APP.nome} con Siri</h3></div>
      <p className="settings-note-body siri-intro">
        Parli e {APP.nome} risponde a voce, senza aprire l&apos;app: «Ehi Siri, {APP.nome}», il Tasto Azione, gli AirPods o l&apos;Apple Watch.
        Una domanda («cosa ho oggi pomeriggio») riceve una risposta; il resto («ho speso 8 euro di kebab») viene segnato come dalla barra.
        Uno screenshot mandato dal menu Condividi diventa le cose da segnare (gli scontrini restano all&apos;app).
      </p>
      <div className="settings-pair-row">
        <input readOnly className="settings-link-input" value={indirizzo} aria-label="Indirizzo per i Comandi rapidi" onFocus={(e) => e.target.select()} />
        <button type="button" className="settings-backup-btn" onClick={copia} disabled={!indirizzo}>{copiato ? "Copiato ✓" : "Copia"}</button>
      </div>
      <details className="siri-passi">
        <summary>Comando «{APP.nome}» (la voce)</summary>
        <ol>
          <li>Apri Comandi rapidi, tocca + e chiamalo «{APP.nome}».</li>
          <li>Aggiungi «Detta testo» (lingua: italiano).</li>
          <li>Aggiungi «Ottieni contenuto dell&apos;URL» con l&apos;indirizzo qui sopra. Metodo POST; intestazione <code>Authorization</code> = <code>Bearer</code>, uno spazio e la tua chiave; corpo JSON con il campo <code>testo</code> = Testo dettato.</li>
          <li>Aggiungi «Pronuncia testo» con il contenuto dell&apos;URL.</li>
          <li>Prova: «Ehi Siri, {APP.nome}». Puoi metterlo anche sul Tasto Azione (Impostazioni → Tasto Azione → Comando rapido) e sull&apos;Apple Watch.</li>
        </ol>
      </details>
      <details className="siri-passi">
        <summary>Comando «Manda a {APP.nome}» (gli screenshot)</summary>
        <ol>
          <li>Nuovo comando; nei dettagli accendi «Mostra nel menu Condividi», solo Immagini.</li>
          <li>Aggiungi «Converti immagine» in JPEG e «Ridimensiona immagine» a 1600 di larghezza.</li>
          <li>Aggiungi «Ottieni contenuto dell&apos;URL»: stesso indirizzo e stessa intestazione; corpo «Modulo» con un campo File chiamato <code>immagine</code> = l&apos;immagine ridimensionata.</li>
          <li>Aggiungi «Mostra notifica» con il contenuto dell&apos;URL.</li>
        </ol>
      </details>
      <p className="dim siri-nota">Se vuoi decidere tu: aggiungi al corpo il campo <code>modo</code> = <code>domanda</code> o <code>cattura</code> (due comandi diversi). La chiave è quella impostata sul server come SIRI_TOKEN; se la cambi lì, va cambiata anche nei comandi.</p>
    </div>
  );
}

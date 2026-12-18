"use client";

import { useEffect, useState } from "react";
import { APP } from "@/lib/app";
import { getCurrentHour } from "@/lib/date";
import { soloOra } from "@/lib/tempo";
import {
  LIVELLI_INIZIATIVA,
  ETICHETTE_LIVELLO,
  calcolaSilenzioFino,
  leggiStatoIniziativa,
  salvaStatoIniziativa,
  suggerimentiIniziativa,
} from "@/lib/iniziativa";

// Mark X · Iniziativa: riquadro discreto solo dentro la Home di Jarvis.
// Nessuna chiamata AI, nessuna notifica esterna: usa i dati già caricati in Home,
// rispetta i 3 livelli (Poco / Normale / Spento), il tasto Silenzio e le pause automatiche.
export default function HomeIniziativa({
  ok,
  oggi,
  fase,
  privato,
  meteo,
  eventiOggi,
  lezione,
  daFare,
  ritardo,
  esame,
  giorniAdEsame,
  carte,
  vociStudio,
  pasto,
  acqua,
  sum,
  onChangeScreen,
  onApriGiornata,
  onApriCibo,
  onAggiungiAcqua,
}) {
  const [pronto, setPronto] = useState(false);
  const [stato, setStato] = useState({ livello: "normale", silenzioFino: null, chiusiOggi: [], dataChiusi: null });
  const [aperto, setAperto] = useState(false);
  const [orologio, setOrologio] = useState({ ora: null, adessoMs: null });

  useEffect(() => {
    if (APP.id !== "jarvis") return undefined;
    setStato(leggiStatoIniziativa(oggi));
    const aggiorna = () => setOrologio({ ora: getCurrentHour(), adessoMs: Date.now() });
    aggiorna();
    setPronto(true);
    const id = setInterval(aggiorna, 60000);
    return () => clearInterval(id);
  }, [oggi]);

  if (APP.id !== "jarvis" || !ok || !pronto) return null;

  function aggiornaStato(prossimo) {
    const pulito = { ...prossimo, dataChiusi: oggi || prossimo.dataChiusi || null };
    setStato(pulito);
    salvaStatoIniziativa(pulito);
  }

  function impostaLivello(livello) {
    aggiornaStato({ ...stato, livello, silenzioFino: livello === "spento" ? null : stato.silenzioFino });
  }

  function attivaSilenzio(modalita) {
    const adesso = Date.now();
    const fino = calcolaSilenzioFino(modalita, adesso, oggi);
    if (!fino) return;
    aggiornaStato({ ...stato, silenzioFino: fino });
    setAperto(false);
  }

  function togliSilenzio() {
    const prossimoLivello = stato.livello === "spento" ? "normale" : stato.livello;
    aggiornaStato({ ...stato, livello: prossimoLivello, silenzioFino: null });
    setAperto(false);
  }

  function chiudiSpunto(chiave) {
    if (!chiave || stato.chiusiOggi.includes(chiave)) return;
    aggiornaStato({ ...stato, chiusiOggi: [...stato.chiusiOggi, chiave] });
  }

  function eseguiAzione(azione) {
    if (!azione) return;
    if (azione.tipo === "giornata") onApriGiornata?.();
    else if (azione.tipo === "cibo") onApriCibo?.();
    else if (azione.tipo === "acqua") onAggiungiAcqua?.();
    else if (azione.tipo === "schermata" && azione.target) onChangeScreen?.(azione.target);
  }

  const { silenzio, suggerimenti } = suggerimentiIniziativa({
    oggi,
    ora: orologio.ora,
    adessoMs: orologio.adessoMs,
    fase,
    livello: stato.livello,
    silenzioFino: stato.silenzioFino,
    chiusi: stato.chiusiOggi,
    privato,
    meteo,
    eventiOggi,
    lezione,
    daFare,
    ritardo,
    esame,
    giorniAdEsame,
    carte,
    vociStudio,
    pasto,
    acqua,
    sum,
    soloOra,
  });

  const finoTesto = silenzio.motivo === "manuale" && silenzio.fino
    ? `fino alle ${soloOra(new Date(silenzio.fino).toISOString())}`
    : null;
  const intestazione = silenzio.silenzioso
    ? `${silenzio.etichetta}${finoTesto ? ` · ${finoTesto}` : ""}`
    : suggerimenti.length > 0
      ? (stato.livello === "poco" ? "Spunto · Poco" : "Spunti")
      : `Spunti · ${ETICHETTE_LIVELLO[stato.livello]}`;

  return (
    <section className={`iniz${silenzio.silenzioso || suggerimenti.length === 0 ? " iniz-quieta" : ""}`} aria-label="Spunti di Jarvis">
      <div className="iniz-testa">
        <span className="iniz-titolo">{intestazione}</span>
        <div className="iniz-comandi">
          {(silenzio.motivo === "manuale" || silenzio.motivo === "spento") && (
            <button type="button" className="iniz-btn" onClick={togliSilenzio}>Riattiva</button>
          )}
          <button
            type="button"
            className="iniz-btn"
            aria-expanded={aperto}
            onClick={() => setAperto((v) => !v)}
          >
            {aperto ? "Chiudi" : silenzio.silenzioso ? "Regola" : "Silenzio"}
          </button>
        </div>
      </div>

      {aperto && (
        <div className="iniz-pannello" role="region" aria-label="Controlli spunti e silenzio">
          <div className="iniz-riga-ctrl">
            <span className="iniz-label">Frequenza</span>
            <div className="iniz-gruppo" role="group" aria-label="Frequenza spunti">
              {LIVELLI_INIZIATIVA.map((lv) => (
                <button
                  key={lv}
                  type="button"
                  className={`iniz-scelta${stato.livello === lv ? " attiva" : ""}`}
                  aria-pressed={stato.livello === lv}
                  onClick={() => impostaLivello(lv)}
                >
                  {ETICHETTE_LIVELLO[lv]}
                </button>
              ))}
            </div>
          </div>

          <div className="iniz-riga-ctrl">
            <span className="iniz-label">Silenzio ora</span>
            <div className="iniz-gruppo" role="group" aria-label="Silenzio temporaneo">
              <button type="button" className="iniz-scelta" onClick={() => attivaSilenzio("2h")}>2 ore</button>
              <button type="button" className="iniz-scelta" onClick={() => attivaSilenzio("domani")}>Fino a domani</button>
              {silenzio.motivo === "manuale" && (
                <button type="button" className="iniz-scelta attiva" onClick={togliSilenzio}>Togli</button>
              )}
            </div>
          </div>

          <p className="iniz-nota">Pausa automatica di notte (22–7), a lezione e durante gli impegni.</p>
        </div>
      )}

      {!silenzio.silenzioso && suggerimenti.length > 0 && (
        <ul className="iniz-lista">
          {suggerimenti.map((s) => (
            <li key={s.chiave} className="iniz-voce">
              <span className="iniz-icona" aria-hidden="true">{s.icona}</span>
              <span className="iniz-testo">{s.testo}</span>
              <span className="iniz-azioni">
                {s.azione && (
                  <button type="button" className="iniz-azione" onClick={() => eseguiAzione(s.azione)}>
                    {s.azione.etichetta}
                  </button>
                )}
                <button
                  type="button"
                  className="iniz-chiudi"
                  onClick={() => chiudiSpunto(s.chiave)}
                  aria-label="Nascondi questo spunto per oggi"
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

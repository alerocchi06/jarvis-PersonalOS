"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useTelefono } from "@/lib/useTelefono";
import CorpoRiassunto from "./CorpoRiassunto";
import CorpoTesta from "./CorpoTesta";
import { haFunzione, pcJarvis } from "@/lib/app";
import TitoloGrande from "./TitoloGrande";
import VitaScelta from "./VitaScelta";
import { useIsMobile } from "@/lib/useIsMobile";

// Sotto-pagine pesanti di Corpo caricate solo quando aperte (su iPhone Cibo ha la sua scheda a parte).
const PalestraLyfta = dynamic(() => import("./PalestraLyfta"), { ssr: false });
const CardSonno = dynamic(() => import("./CardSonno"), { ssr: false });
const CardWatch = dynamic(() => import("./CardWatch"), { ssr: false });
const CardNutrizione = dynamic(() => import("./CardNutrizione"), { ssr: false });
const CardSalute = dynamic(() => import("./CardSalute"), { ssr: false });
const CorpoAndamento = dynamic(() => import("./CorpoAndamento"), { ssr: false });
const RiepilogoCorpo = dynamic(() => import("./pc/RiepilogoCorpo"), { ssr: false });
const Pc3 = dynamic(() => import("./Pc3"), { ssr: false });

// Corpo (nov 2026, terza versione): le linguette stanno FISSE in alto, sempre visibili anche scorrendo — Oggi | Cibo | Sonno | Peso | Palestra —
// e un tocco cambia vista, senza pagine che si aprono sopra e senza tasto indietro (la versione a pagine chiedeva troppi tocchi). "Oggi" ha la
// frase, i riquadri (ognuno porta alla sua vista) e gli andamenti. Una vista si monta solo quando è aperta: le sue schede leggono i dati solo allora.
const CHIAVE = "jarvis:corpo-tab";   // l'ultima vista; la Home lo scrive per aprirne una precisa (lib/vaiAlCibo.js)
const VISTE = [
  { id: "oggi", nome: "Oggi" },
  { id: "cibo", nome: "Cibo" },
  { id: "sonno", nome: "Sonno", funzione: "corpoAvanzato" },
  { id: "peso", nome: "Peso" },
  { id: "allenamento", nome: "Palestra", funzione: "palestra" },
];

// nuova struttura (struttura2, 5 dic 2026): niente linguette; dalle righe di Salute (CorpoTesta, righe) si aprono le pagine di Sonno, Peso e
// Allenamenti, ognuna con "‹ Corpo" per tornare (come l'app Salute). Ritoccare la scheda Corpo nella barra in basso riporta qui (evento jarvis:ritocca).
const NOMI_PAGINA = { sonno: "Sonno", peso: "Peso", allenamento: "Allenamenti", andamenti: "Andamenti" };

export default function ScreenCorpo({ active }) {
  const aPagine = haFunzione("struttura2");
  const mobile = useIsMobile();
  const pc3 = aPagine && mobile === false;   // il computer: elenco a sinistra, dettaglio a destra (components/Pc3.js)
  // con la nuova struttura (struttura2) il Cibo ha una scheda sua nella barra in basso: qui non si ripete
  // sul computer di Jarvis Sonno e Peso stanno già dentro il Riepilogo (7 dic 2026): niente linguette loro
  const viste = VISTE.filter((v) => (!v.funzione || haFunzione(v.funzione)) && !(v.id === "cibo" && haFunzione("struttura2")) && !(pcJarvis() && (v.id === "sonno" || v.id === "peso")));
  const [vista, setVista] = useState("oggi");
  const tel = useTelefono();
  const [andamentiAperti, setAndamentiAperti] = useState(false);

  function apri(id) {
    if (!viste.some((v) => v.id === id) && !(aPagine && id === "andamenti")) return;
    setVista(id);
    try { localStorage.setItem(CHIAVE, id); } catch {}
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  }

  useEffect(() => {
    // a pagine si riparte sempre dalla pagina principale; con le linguette si riapre l'ultima vista
    if (!aPagine) { try { const s = localStorage.getItem(CHIAVE); if (s && viste.some((v) => v.id === s)) setVista(s); } catch {} }
    // la Home può chiedere una vista precisa (es. "cibo" dal riquadro del pasto)
    const on = (e) => apri(e.detail);
    window.addEventListener("jarvis:corpo-tab", on);
    const ritocca = (e) => { if (e.detail === "corpo") apri("oggi"); };
    window.addEventListener("jarvis:ritocca", ritocca);
    return () => { window.removeEventListener("jarvis:corpo-tab", on); window.removeEventListener("jarvis:ritocca", ritocca); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section id="screen-corpo" className={`screen${active ? " active" : ""}`}>
      <Pc3 attivo={pc3} indice={pc3 && (
        <>
          <CorpoTesta active={active} vai={apri} righe parte="righe" attiva={vista} />
          <div className="corpo-righe corpo2-righe" role="list" aria-label="Altro di Salute">
            <button type="button" role="listitem" className={`corpo-riga${vista === "andamenti" ? " scelta" : ""}`} onClick={() => apri(vista === "andamenti" ? "oggi" : "andamenti")}>
              <span className="corpo-riga-icona" style={{ background: "#636366" }} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 17 9 11 13 15 21 7" /></svg></span>
              <span className="corpo-riga-testo"><b>Andamenti</b></span>
              <span className="corpo-riga-freccia" aria-hidden="true">›</span>
            </button>
          </div>
        </>
      )}>
      {aPagine && vista !== "oggi" ? (
        <div className="corpo-pagina-testa">
          <button type="button" className="corpo-indietro" onClick={() => apri("oggi")}>‹ Salute</button>
          <h2 className="corpo-pagina-titolo">{NOMI_PAGINA[vista] || ""}</h2>
        </div>
      ) : aPagine ? <><TitoloGrande chi="salute">Vita</TitoloGrande><VitaScelta attiva="corpo" /></> : <TitoloGrande>Corpo</TitoloGrande>}
      {!aPagine && <div className="corpo-linguette" role="tablist" aria-label="Viste di Corpo">
        {viste.map((v) => (
          <button key={v.id} type="button" role="tab" id={`corpo-vista-${v.id}`} aria-selected={vista === v.id} aria-controls="corpo-pannello" className={vista === v.id ? "on" : ""} onClick={() => apri(v.id)}>{pcJarvis() ? { oggi: "Riepilogo", cibo: "Alimentazione" }[v.id] || v.nome : v.nome}</button>
        ))}
      </div>}
      <div id="corpo-pannello" role={aPagine ? undefined : "tabpanel"} aria-labelledby={aPagine ? undefined : `corpo-vista-${vista}`}>
        {/* sul computer di Jarvis la pagina Corpo è rifatta da capo (components/pc/RiepilogoCorpo.js) */}
        {vista === "oggi" && pcJarvis() && (
          <>
            <RiepilogoCorpo active={active} vai={apri} />
            <CorpoRiassunto />
          </>
        )}
        {vista === "oggi" && !pcJarvis() && (
          <>
            <CorpoTesta active={active} vai={apri} righe={aPagine} parte={pc3 ? "grafico" : "tutto"} />
            {aPagine && pc3 ? null : aPagine ? (
              <div className="corpo-righe corpo2-righe" role="list" aria-label="Altro di Corpo">
                <button type="button" role="listitem" className="corpo-riga" onClick={() => apri("andamenti")}>
                  <span className="corpo-riga-icona" style={{ background: "#636366" }} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 17 9 11 13 15 21 7" /></svg></span>
                  <span className="corpo-riga-testo"><b>Andamenti</b></span>
                  <span className="corpo-riga-freccia" aria-hidden="true">›</span>
                </button>
              </div>
            ) : <div className="corpo-sez">
              {tel ? (
                <button type="button" className="corpo-andamenti-tasto" aria-expanded={andamentiAperti} onClick={() => setAndamentiAperti((x) => !x)}>Andamenti <span aria-hidden="true">{andamentiAperti ? "▴" : "▾"}</span></button>
              ) : <h2 className="corpo-sez-h">Andamenti</h2>}
              {(!tel || andamentiAperti) && <CorpoAndamento active={active} />}
            </div>}
            {/* riassunto da copiare per il medico o il nutrizionista (dic 2026, components/CorpoRiassunto.js) */}
            <CorpoRiassunto />
          </>
        )}
        {vista === "andamenti" && <CorpoAndamento active={active} />}
        {vista === "cibo" && <div className="grid corpo-grid"><CardNutrizione active={active} /></div>}
        {vista === "sonno" && <div className="grid corpo-grid"><CardSonno active={active} /><CardWatch active={active} /></div>}
        {vista === "peso" && <div className="grid corpo-grid"><CardSalute active={active} sezione="peso" /></div>}
        {vista === "allenamento" && <div className="grid corpo-grid"><PalestraLyfta active={active} /></div>}
      </div>
      </Pc3>
    </section>
  );
}

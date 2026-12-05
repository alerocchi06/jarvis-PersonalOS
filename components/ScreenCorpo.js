"use client";

import { useEffect, useState } from "react";
import PalestraLyfta from "./PalestraLyfta";
import CardSonno from "./CardSonno";
import { useTelefono } from "@/lib/useTelefono";
import CardWatch from "./CardWatch";
import CardNutrizione from "./CardNutrizione";
import CardSalute from "./CardSalute";
import CorpoRiassunto from "./CorpoRiassunto";
import CorpoTesta from "./CorpoTesta";
import CorpoAndamento from "./CorpoAndamento";
import { haFunzione } from "@/lib/app";
import TitoloGrande from "./TitoloGrande";
import { IconMoon, IconScale, IconDumbbell } from "./icons";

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

// nuova struttura (struttura2, 5 dic 2026): niente linguette; dalla pagina principale si aprono le pagine di Sonno, Peso e Allenamenti,
// ognuna con "‹ Corpo" per tornare (come l'app Salute). Ritoccare la scheda Corpo nella barra in basso riporta qui (evento jarvis:ritocca).
const RIGHE = { sonno: { Icon: IconMoon, colore: "#5856d6", sotto: "Notti, orari e media" }, peso: { Icon: IconScale, colore: "#8944ab", sotto: "Pesate e andamento" }, allenamento: { Icon: IconDumbbell, colore: "#c4421a", sotto: "Da Lyfta: schede, muscoli, progressi" } };
const NOMI_PAGINA = { sonno: "Sonno", peso: "Peso", allenamento: "Allenamenti" };

export default function ScreenCorpo({ active }) {
  const aPagine = haFunzione("struttura2");
  // con la nuova struttura (struttura2) il Cibo ha una scheda sua nella barra in basso: qui non si ripete
  const viste = VISTE.filter((v) => (!v.funzione || haFunzione(v.funzione)) && !(v.id === "cibo" && haFunzione("struttura2")));
  const [vista, setVista] = useState("oggi");
  const tel = useTelefono();
  const [andamentiAperti, setAndamentiAperti] = useState(false);

  function apri(id) {
    if (!viste.some((v) => v.id === id)) return;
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
      {aPagine && vista !== "oggi" ? (
        <div className="corpo-pagina-testa">
          <button type="button" className="corpo-indietro" onClick={() => apri("oggi")}>‹ Corpo</button>
          <h2 className="corpo-pagina-titolo">{NOMI_PAGINA[vista] || ""}</h2>
        </div>
      ) : <TitoloGrande>Corpo</TitoloGrande>}
      {aPagine && vista === "oggi" && (
        <div className="corpo-righe" role="list" aria-label="Le tue misure">
          {viste.filter((v) => RIGHE[v.id]).map((v) => {
            const R = RIGHE[v.id];
            return (
              <button key={v.id} type="button" role="listitem" className="corpo-riga" onClick={() => apri(v.id)}>
                <span className="corpo-riga-icona" style={{ background: R.colore }} aria-hidden="true"><R.Icon /></span>
                <span className="corpo-riga-testo"><b>{NOMI_PAGINA[v.id]}</b><small>{R.sotto}</small></span>
                <span className="corpo-riga-freccia" aria-hidden="true">›</span>
              </button>
            );
          })}
        </div>
      )}
      {!aPagine && <div className="corpo-linguette" role="tablist" aria-label="Viste di Corpo">
        {viste.map((v) => (
          <button key={v.id} type="button" role="tab" id={`corpo-vista-${v.id}`} aria-selected={vista === v.id} aria-controls="corpo-pannello" className={vista === v.id ? "on" : ""} onClick={() => apri(v.id)}>{v.nome}</button>
        ))}
      </div>}
      <div id="corpo-pannello" role={aPagine ? undefined : "tabpanel"} aria-labelledby={aPagine ? undefined : `corpo-vista-${vista}`}>
        {vista === "oggi" && (
          <>
            <CorpoTesta active={active} vai={apri} />
            <div className="corpo-sez">
              {tel ? (
                <button type="button" className="corpo-andamenti-tasto" aria-expanded={andamentiAperti} onClick={() => setAndamentiAperti((x) => !x)}>Andamenti <span aria-hidden="true">{andamentiAperti ? "▴" : "▾"}</span></button>
              ) : <h2 className="corpo-sez-h">Andamenti</h2>}
              {(!tel || andamentiAperti) && <CorpoAndamento active={active} />}
            </div>
            {/* riassunto da copiare per il medico o il nutrizionista (dic 2026, components/CorpoRiassunto.js) */}
            <CorpoRiassunto />
          </>
        )}
        {vista === "cibo" && <div className="grid corpo-grid"><CardNutrizione active={active} /></div>}
        {vista === "sonno" && <div className="grid corpo-grid"><CardSonno active={active} /><CardWatch active={active} /></div>}
        {vista === "peso" && <div className="grid corpo-grid"><CardSalute active={active} sezione="peso" /></div>}
        {vista === "allenamento" && <div className="grid corpo-grid"><PalestraLyfta active={active} /></div>}
      </div>
    </section>
  );
}

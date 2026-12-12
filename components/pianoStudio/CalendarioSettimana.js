"use client";

import { useEffect, useState } from "react";
import { DAY_NAMES, wd, shortDate, giornoPiu, lunedi } from "./date";
import { Voce, Tracce } from "./Voce";

// Sul telefono il piano è una settimana per volta, come il calendario della Home: sette giorni con dei pallini (uno per passo, spenti
// quelli fatti), le frecce per passare da una settimana all'altra, e sotto i passi del giorno toccato da spuntare.
export default function CalendarioSettimana({ piano, oggi, colorOf, toggleVoce, toggleLibero, dove, t, onApri, modificabile, tracce, onTastiera, onNuova, onSpostaGiorno }) {
  const chiavi = Object.keys(piano.giorni).sort();
  const primaSett = lunedi(chiavi[0] || oggi), ultimaSett = lunedi(chiavi[chiavi.length - 1] || oggi);
  const inizio = oggi < primaSett ? primaSett : oggi > giornoPiu(ultimaSett, 6) ? ultimaSett : lunedi(oggi);
  const [sett, setSett] = useState(inizio);
  const [sel, setSel] = useState(oggi >= sett && oggi <= giornoPiu(sett, 6) ? oggi : sett);
  const giorni = Array.from({ length: 7 }, (_, i) => giornoPiu(sett, i));
  const vai = (n) => { const nuova = giornoPiu(sett, 7 * n); setSett(nuova); setSel(oggi >= nuova && oggi <= giornoPiu(nuova, 6) ? oggi : nuova); };
  const torna = () => { setSett(lunedi(oggi)); setSel(oggi); };
  const voci = (k) => ((piano.giorni[k] || []).filter((v) => v.tipo !== "lezione"));
  const voceSel = voci(sel);
  const libero = piano.liberi.includes(sel);
  const titolo = `${shortDate(giorni[0])} – ${shortDate(giorni[6])}`;
  // trascinando una voce, fermarsi su una freccia cambia settimana (e continua a cambiarla finché si resta lì)
  useEffect(() => {
    if (!t.trascinato || !/^freccia/.test(t.sopra || "")) return undefined;
    const n = t.sopra === "freccia|1" ? 1 : -1;
    if ((n > 0 && sett >= ultimaSett) || (n < 0 && sett <= primaSett)) return undefined;
    const id = setTimeout(() => setSett(giornoPiu(sett, 7 * n)), 650);
    return () => clearTimeout(id);
  }, [t.trascinato, t.sopra, sett, primaSett, ultimaSett]);
  return (
    <div className="ps-mese">
      <div className="ps-mese-testa">
        <b>{titolo}</b>
        <span className="ps-mese-nav">
          <button type="button" onClick={() => vai(-1)} disabled={sett <= primaSett} aria-label="Settimana prima" className={t.classe("freccia|-1")} {...t.zona("freccia|-1", { tipo: "freccia" })}>‹</button>
          <button type="button" className="ps-mese-oggi" onClick={torna} disabled={sett === lunedi(oggi)}>oggi</button>
          <button type="button" onClick={() => vai(1)} disabled={sett >= ultimaSett} aria-label="Settimana dopo" className={t.classe("freccia|1")} {...t.zona("freccia|1", { tipo: "freccia" })}>›</button>
        </span>
      </div>
      <div className="ps-sett-giorni" role="tablist" aria-label="Giorni della settimana">
        {giorni.map((k) => {
          const vs = voci(k);
          const esame = (piano.esami[k] || []).length > 0;
          return (
            <button type="button" key={k} role="tab" aria-selected={k === sel} className={`ps-sg${k === oggi ? " oggi" : ""}${k === sel ? " sel" : ""}${!piano.giorni[k] ? " fuori" : ""}${piano.liberi.includes(k) ? " libero" : ""}${piano.giorni[k] ? t.classe(`g|${k}`) : ""}`} {...(piano.giorni[k] ? t.zona(`g|${k}`, { tipo: "giorno", k, fascia: null }) : {})} {...(modificabile && piano.giorni[k] && k >= oggi ? t.sorgente({ tipo: "giorno", k }) : {})} aria-label={`${DAY_NAMES[wd(k)]} ${Number(k.slice(8))}: ${vs.length} passi${esame ? ", esame" : ""}`} onClick={() => setSel(k)}>
              <span className="ps-sg-g">{DAY_NAMES[wd(k)].toUpperCase()}</span>
              <span className="ps-sg-n">{Number(k.slice(8))}</span>
              <span className="ps-mc-p">{esame ? <i className="esame" /> : null}{vs.slice(0, 4).map((v, j) => <i key={j} className={v.stato === "fatto" ? "fatto" : ""} style={{ background: `var(${colorOf(v.materia)})` }} />)}</span>
            </button>
          );
        })}
      </div>
      <div className="ps-mese-giorno">
        <div className="ps-mese-gtesta">
          <b>{new Date(`${sel}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</b>
          <span className="ps-mese-gazioni">
            {onNuova && piano.giorni[sel] && sel >= oggi && !libero && <button type="button" className="ps-ghost" onClick={() => onNuova(sel)}>+ voce</button>}
            {onSpostaGiorno && piano.giorni[sel] && sel >= oggi && !libero && voceSel.some((v) => v.tipo === "manuale" && v.stato === "da fare") && <button type="button" className="ps-ghost" onClick={() => onSpostaGiorno(sel)}>Sposta giorno</button>}
            {piano.giorni[sel] && <button type="button" className="ps-ghost" onClick={() => toggleLibero(sel)}>{libero ? "Rimetti normale" : "Giorno libero"}</button>}
          </span>
        </div>
        {(piano.esami[sel] || []).map((e) => <span key={e} className="ps-esame" style={{ "--bar-color": `var(${colorOf(e)})` }}>Esame {e}</span>)}
        {voceSel.length === 0 && !tracce?.[sel]?.length && <p className="dim">{libero ? "Giorno libero." : piano.giorni[sel] ? "Niente da studiare." : "Fuori dal piano."}</p>}
        {voceSel.map((v, n) => <Voce key={`${n}-${v.materia}-${v.testo}`} v={v} k={sel} colorOf={colorOf} dove={dove} onToggle={toggleVoce} t={t} onApri={onApri} modificabile={modificabile} onTastiera={onTastiera} />)}
        <Tracce lista={tracce?.[sel]} />
        {modificabile && voceSel.some((v) => v.tipo === "manuale" && v.stato !== "fatto") && <p className="dim ps-trascina-nota">Tieni premuta una voce e trascinala su un altro giorno; ✎ per le altre modifiche.</p>}
      </div>
    </div>
  );
}

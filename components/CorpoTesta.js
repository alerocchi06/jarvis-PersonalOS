"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey } from "@/lib/date";
import { fraseCorpo, andamento } from "@/lib/corpoFrase";
import { getPrivacyMode, PRIVACY_MODE_EVENT } from "@/lib/privacyMode";
import { useAutoRefresh, WATER_CHANGE_EVENT, notifyWaterChange } from "@/lib/useAutoRefresh";
import { scriviAcqua, acquaInScrittura } from "@/lib/acquaCoda";
import { obiettivoDa, statoSettimana } from "@/lib/obiettivoSettimana";
import { haFunzione } from "@/lib/app";
import { IconScale, IconFootprints, IconFork, IconDroplet, IconMoon, IconDumbbell } from "./icons";
import Ico from "./Ico";
import { oreEMinuti, testoOre } from "@/lib/formatoOre";
import { Sparkline, GraficoBarre } from "./Grafici";
import { serieGiornaliera, ultimiGiorni, iniziale } from "@/lib/grafici";

// La cima della schermata Corpo: una frase che dice come sta andando e quattro riquadri — peso, passi, calorie,
// abitudini con l'acqua. Dati già letti dalle schede (stessa cache): niente chiamate in più. Sotto restano
// le schede complete (Nutrizione, Salute), con tutto quello che sanno fare.
const num = (v, d = 0) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });

// righe (nuova struttura, 5 dic 2026, uguale al prototipo): al posto della frase e dei riquadri, l'elenco di Salute: Sonno, Peso,
// Passi, Allenamenti, Acqua, ognuno col suo valore e la lineetta dell'andamento; sotto, il sonno della settimana a barre.
// parte (solo con righe): "tutto" (telefono e tablet), "righe" (l'elenco a sinistra sul computer) o "grafico" (il dettaglio); attiva = la riga scelta
export default function CorpoTesta({ active, vai, righe = false, parte = "tutto", attiva = null }) {
  const [d, setD] = useState({ ok: false, righe: [], sum: null, obiettivo: null, abitudini: [], valori: {}, gym: {} });
  const [privato, setPrivato] = useState(false);
  const acquaRef = useRef(0);   // l'ultimo valore dell'acqua mostrato (aggiornato a ogni tocco)
  useEffect(() => {
    setPrivato(getPrivacyMode());
    const on = () => setPrivato(getPrivacyMode());
    window.addEventListener(PRIVACY_MODE_EVENT, on);
    return () => window.removeEventListener(PRIVACY_MODE_EVENT, on);
  }, []);

  const carica = useCallback(async () => {
    const leggi = (url, ttl = 60000) => cachedFetch(url, { ttlMs: ttl }).catch(() => null);
    const [salute, sum, nutri, light, hab] = await Promise.all([leggi("/api/health", 5 * 60000), leggi("/api/today-summary"), leggi("/api/nutrition"), leggi("/api/profile?light=1"), leggi("/api/habits")]);
    setD(() => { const nuovo = { ok: true, righe: salute?.rows || [], sum, obiettivo: nutri?.calorieGoal || null, abitudini: light?.profile?.habits || [], valori: hab?.habits || {}, gym: light?.profile?.gymSchedule || {} }; if (acquaInScrittura()) nuovo.valori = { ...nuovo.valori, acqua: acquaRef.current }; else acquaRef.current = nuovo.valori?.acqua || 0; return nuovo; });
  }, []);
  useAutoRefresh(carica, 90000, active);
  useEffect(() => {
    const on = (e) => { if (typeof e.detail?.value === "number") { acquaRef.current = e.detail.value; setD((x) => ({ ...x, valori: { ...x.valori, acqua: e.detail.value } })); } };
    window.addEventListener(WATER_CHANGE_EVENT, on);
    return () => window.removeEventListener(WATER_CHANGE_EVENT, on);
  }, []);

  const recenti = d.righe.filter((r) => r.date >= getTodayKey().slice(0, 7) + "-00" || true).slice().reverse();   // dal più vecchio al più recente
  const peso = andamento(recenti.map((r) => r.weight));
  const passi = andamento(recenti.map((r) => r.steps));
  const grasso = [...recenti].reverse().find((r) => r.bodyFat != null)?.bodyFat ?? null;   // l'ultimo grasso corporeo dalla bilancia (RENPHO)
  const oggiRiga = d.righe.find((r) => r.date === getTodayKey());
  const passiOggi = oggiRiga?.steps ?? passi.ultimo;
  const kcal = d.sum?.kcal ?? 0;
  const perc = d.obiettivo ? Math.min(100, Math.round((kcal / d.obiettivo) * 100)) : 0;
  // Sonno: l'ultima notte registrata (arriva dal Watch); Allenamento: i giorni di questa settimana contro l'obiettivo.
  const sonno = [...d.righe].filter((r) => r.sleepHours != null).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  const obGym = obiettivoDa(d.gym);
  const gymSett = statoSettimana(d.righe, getTodayKey(), obGym);
  const acquaDef = d.abitudini.find((h) => h.id === "acqua" && h.type === "counter") || null;
  const acqua = acquaDef ? { valore: d.valori?.acqua || 0, obiettivo: acquaDef.goal } : null;

  function aggiungiAcqua() {
    if (!acqua) return;
    const corrente = acquaInScrittura() ? acquaRef.current : acqua.valore;
    if (corrente >= acqua.obiettivo) return;
    const next = corrente + 1;
    acquaRef.current = next;
    setD((x) => ({ ...x, valori: { ...x.valori, acqua: next } }));
    notifyWaterChange(next);
    scriviAcqua(next, corrente, (valoreBuono) => { acquaRef.current = valoreBuono; setD((x) => ({ ...x, valori: { ...x.valori, acqua: valoreBuono } })); });
  }

  const frase = d.ok ? fraseCorpo({ kcal, obiettivoKcal: d.obiettivo, pasti: d.sum?.mealsCount || 0 }) : "";

  if (righe) {
    const oggi = getTodayKey();
    const ult = (campo) => serieGiornaliera(d.righe, campo, oggi, 14).filter((x) => x != null).slice(-7);
    const sonni = serieGiornaliera(d.righe, "sleepHours", oggi, 7);
    const conSonno = sonni.filter((x) => x != null);
    const mediaSonno = conSonno.length ? conSonno.reduce((a, b) => a + b, 0) / conSonno.length : null;
    const giorni = ultimiGiorni(oggi, 7);
    const voci = [
      haFunzione("corpoAvanzato") && { id: "sonno", nome: "Sonno", Icon: IconMoon, colore: "#3b6fd6", valore: sonno ? testoOre(sonno.sleepHours) : "—", spark: ult("sleepHours"), vai: "sonno" },
      // `scrivi`: quando il dato manca, il tocco apre la barra con la parola già pronta ("peso ") invece di un trattino
      { id: "peso", nome: "Peso", Icon: IconScale, colore: "#8a5cd1", valore: peso.ultimo != null ? `${num(peso.ultimo, 1)} kg` : "—", spark: ult("weight"), vai: "peso", privato: true, scrivi: peso.ultimo == null ? "peso " : null },
      { id: "passi", nome: "Passi", Icon: IconFootprints, colore: "#248a3d", valore: passiOggi != null ? num(passiOggi) : "—", spark: ult("steps"), scrivi: passiOggi == null ? "passi " : null },
      haFunzione("palestra") && { id: "allenamento", nome: "Allenamenti", Icon: IconDumbbell, colore: "#d9541e", valore: `${gymSett.fatti}${obGym ? ` su ${obGym}` : ""} questa settimana`, vai: "allenamento" },
    ].filter(Boolean);
    return (
      <>
        {parte !== "grafico" && <div className="corpo-righe corpo2-righe" role="list" aria-label="Le tue misure">
          {voci.map((r) => {
            const dentro = (
              <>
                <span className="corpo-riga-icona" style={{ background: r.colore }} aria-hidden="true"><r.Icon /></span>
                <span className="corpo-riga-testo"><b>{r.nome}</b></span>
                {r.spark && <Sparkline valori={r.spark} />}
                <span className={`corpo2-valore${r.privato && privato ? " rq-sfocato" : ""}`}>{!d.ok ? "…" : r.valore}</span>
                <span className="corpo-riga-freccia" aria-hidden="true">{r.vai ? "›" : ""}</span>
              </>
            );
            if (d.ok && r.scrivi) {
              return (
                <button key={r.id} type="button" role="listitem" className="corpo-riga" aria-label={`${r.nome}: manca, tocca per scriverlo`} onClick={() => window.dispatchEvent(new CustomEvent("jarvis:focus-capture", { detail: { text: r.scrivi } }))}>
                  <span className="corpo-riga-icona" style={{ background: r.colore }} aria-hidden="true"><r.Icon /></span>
                  <span className="corpo-riga-testo"><b>{r.nome}</b></span>
                  <span className="corpo2-valore">Scrivi</span>
                  <span className="corpo2-piu" aria-hidden="true">+</span>
                </button>
              );
            }
            return r.vai
              ? <button key={r.id} type="button" role="listitem" className={`corpo-riga${attiva === r.vai ? " scelta" : ""}`} onClick={() => vai?.(attiva === r.vai ? "oggi" : r.vai)}>{dentro}</button>
              : <div key={r.id} role="listitem" className="corpo-riga">{dentro}</div>;
          })}
          {acqua && (
            <button type="button" role="listitem" className="corpo-riga" onClick={aggiungiAcqua} disabled={acqua.valore >= acqua.obiettivo} aria-label={`Acqua: ${acqua.valore} su ${acqua.obiettivo}${acqua.valore >= acqua.obiettivo ? ", fatto" : ", tocca per aggiungere un bicchiere"}`}>
              <span className="corpo-riga-icona" style={{ background: "#1f8fa8" }} aria-hidden="true"><IconDroplet /></span>
              <span className="corpo-riga-testo"><b>Acqua</b></span>
              <span className="corpo2-valore">{acqua.valore}/{acqua.obiettivo}</span>
              <span className="corpo2-piu" aria-hidden="true">{acqua.valore >= acqua.obiettivo ? "✓" : "+1"}</span>
            </button>
          )}
        </div>}
        {parte !== "righe" && haFunzione("corpoAvanzato") && conSonno.length > 0 && (
          <div className="graf-scheda">
            <h2 className="graf-titolo">Sonno della settimana</h2>
            <p className="graf-grande">{testoOre(mediaSonno)} <small>di media · obiettivo 8 h</small></p>
            <GraficoBarre titolo="Ore di sonno per notte" etichette={giorni.map((k, i) => (i === 6 ? "oggi" : iniziale(k)))} nomi={giorni.map((k, i) => (i === 6 ? "Stanotte" : new Date(`${k}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", timeZone: "UTC" })))} valori={sonni} unita="h" obiettivo={8} />
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <header className="corpo-testa">
        <h1 className="home-frase">{d.ok ? frase : " "}</h1>
      </header>
      <div className="corpo-riquadri" aria-label="Come sei oggi">
        {haFunzione("corpoAvanzato") && (
          <button type="button" className="rq rq-btn rq-corpo-sonno" onClick={() => vai?.("sonno")} aria-label="Sonno: apri la pagina del sonno">
            <span className="rq-et"><IconMoon /> Sonno</span><span className="rq-vai" aria-hidden="true">›</span>
            <span className="rq-grande">{!d.ok ? "…" : sonno && oreEMinuti(sonno.sleepHours) ? <>{oreEMinuti(sonno.sleepHours).h}<small> h </small>{String(oreEMinuti(sonno.sleepHours).m).padStart(2, "0")}<small> min</small></> : "—"}</span>
            <span className="rq-nota">{sonno ? (sonno.date === getTodayKey() ? "stanotte" : "ultima notte registrata") : "Arriva dal Watch"}</span>
          </button>
        )}
        <button type="button" className="rq rq-btn rq-corpo-peso" onClick={() => vai?.("peso")} aria-label="Peso: apri la pagina del peso">
          <span className="rq-et"><IconScale /> Peso</span><span className="rq-vai" aria-hidden="true">›</span>
          <span className={`rq-grande${privato ? " rq-sfocato" : ""}`}>{!d.ok ? "…" : peso.ultimo != null ? <>{num(peso.ultimo, 1)}<small> kg</small></> : "—"}</span>
          {peso.variazione != null && <span className={`rq-nota${privato ? " rq-sfocato" : ""}`}>{peso.variazione > 0 ? "+" : peso.variazione < 0 ? "−" : ""}{num(Math.abs(peso.variazione), 1)} kg di recente{grasso != null ? ` · grasso ${num(grasso, 1)}%` : ""}</span>}
          {peso.variazione == null && grasso != null && <span className={`rq-nota${privato ? " rq-sfocato" : ""}`}>grasso {num(grasso, 1)}%</span>}
        </button>
        <div className="rq rq-corpo-passi" role="group" aria-label="Passi">
          <span className="rq-et"><IconFootprints /> Passi</span>
          <span className="rq-grande">{!d.ok ? "…" : passiOggi != null ? num(passiOggi) : "—"}</span>
          <span className="rq-nota">{passi.ultimo != null ? "ultimo dato sincronizzato" : "Nessun dato dal telefono"}</span>
        </div>
        {acqua && (
          <div className="rq rq-corpo-acqua" role="group" aria-label="Acqua">
            <span className="rq-et"><IconDroplet /> Acqua</span>
            <span className="rq-grande">{acqua.valore}<small> / {acqua.obiettivo}</small></span>
            <button type="button" className="rq-acqua" onClick={aggiungiAcqua} disabled={acqua.valore >= acqua.obiettivo} aria-label={`Acqua: ${acqua.valore} su ${acqua.obiettivo}, aggiungi un bicchiere`}>
              <IconDroplet /> {acqua.valore >= acqua.obiettivo ? "Fatto ✓" : <>+1 <b>bicchiere</b></>}
            </button>
          </div>
        )}
        <button type="button" className="rq rq-btn rq-corpo-kcal" onClick={() => vai?.("cibo")} aria-label="Calorie: apri la pagina del cibo">
          <span className="rq-et"><IconFork /> Calorie</span><span className="rq-vai" aria-hidden="true">›</span>
          <span className={`rq-grande${privato ? " rq-sfocato" : ""}`}>{!d.ok ? "…" : num(kcal)}<small> kcal</small></span>
          {d.obiettivo ? (
            <>
              <span className="corpo-barra" role="progressbar" aria-valuenow={perc} aria-valuemin={0} aria-valuemax={100} aria-label="Calorie rispetto all'obiettivo"><i style={{ width: `${perc}%` }} className={kcal > d.obiettivo ? "oltre" : ""} /></span>
              <span className={`rq-nota${privato ? " rq-sfocato" : ""}`}>su {num(d.obiettivo)} · {kcal > d.obiettivo ? `${num(kcal - d.obiettivo)} oltre` : `ne restano ${num(d.obiettivo - kcal)}`}</span>
            </>
          ) : <span className="rq-nota">Nessun obiettivo impostato</span>}
        </button>
        {haFunzione("palestra") && (
          <button type="button" className="rq rq-btn rq-corpo-gym" onClick={() => vai?.("allenamento")} aria-label="Allenamento: apri la pagina della palestra">
            <span className="rq-et"><Ico name="dumbbell" emoji="🏋️" /> Allenamento</span><span className="rq-vai" aria-hidden="true">›</span>
            <span className="rq-grande">{!d.ok ? "…" : gymSett.fatti}<small>{obGym ? ` / ${obGym}` : ""}</small></span>
            {obGym && <span className="rq-pallini" aria-hidden="true">{Array.from({ length: obGym }, (_, i) => <i key={i} className={i < gymSett.fatti ? "fatto" : ""} />)}</span>}
            <span className="rq-nota">{obGym ? (gymSett.raggiunto ? "questa settimana · obiettivo raggiunto" : `questa settimana · ne mancano ${gymSett.mancano}`) : "questa settimana · imposta un obiettivo"}</span>
          </button>
        )}
      </div>
    </>
  );
}

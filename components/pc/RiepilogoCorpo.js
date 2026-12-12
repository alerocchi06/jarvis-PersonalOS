"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Anelli from "./Anelli";
import { GraficoBarre } from "../Grafici";
import MappaMuscoli from "../MappaMuscoli";
import { cachedFetch } from "@/lib/fetchCache";
import CardObiettivoPeso from "../CardObiettivoPeso";
import CardSonno from "../CardSonno";
import CardWatch from "../CardWatch";
import { useAutoRefresh, WATER_CHANGE_EVENT, notifyWaterChange } from "@/lib/useAutoRefresh";
import { scriviAcqua, acquaInScrittura } from "@/lib/acquaCoda";
import { getTodayKey } from "@/lib/date";
import { serieGiornaliera, ultimiGiorni, iniziale } from "@/lib/grafici";
import { obiettivoDa, statoSettimana } from "@/lib/obiettivoSettimana";
import { distribuzioneMuscoli } from "@/lib/palestraVista";
import { testoOre } from "@/lib/formatoOre";
import { haFunzione } from "@/lib/app";

// Corpo sul computer, rifatto da capo (6 dic 2026): una pagina a riquadri che si legge senza scorrere — gli anelli di oggi, le calorie
// della settimana, sonno, peso, passi, i muscoli allenati e i pasti di oggi. Ogni riquadro porta alla sua vista. Legge gli stessi dati
// delle schede (stessa cache), nessuna chiamata al modello.
const num = (v, d = 0) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: d });
const scrivi = (testo) => window.dispatchEvent(new CustomEvent("jarvis:focus-capture", { detail: { text: testo } }));

export default function RiepilogoCorpo({ active, vai }) {
  const [d, setD] = useState(null);
  const acquaRef = useRef(0);
  const carica = useCallback(async () => {
    const leggi = (url, ttlMs = 60000) => cachedFetch(url, { ttlMs }).catch(() => null);
    const [salute, nutri, light, hab] = await Promise.all([leggi("/api/health", 5 * 60000), leggi("/api/nutrition"), leggi("/api/profile?light=1"), leggi("/api/habits")]);
    const valori = hab?.habits || {};
    if (hab && !acquaInScrittura()) acquaRef.current = valori.acqua || 0;
    // una lettura fallita (null) tiene i dati di prima, invece di mostrare tutto vuoto
    setD((p) => ({ righe: salute ? salute.rows || [] : p?.righe || [], pasti: nutri ? nutri.meals || [] : p?.pasti || [], obiettivoKcal: nutri ? nutri.calorieGoal || null : p?.obiettivoKcal || null, abitudini: light ? light.profile?.habits || [] : p?.abitudini || [], gym: light ? light.profile?.gymSchedule || {} : p?.gym || {}, acqua: acquaRef.current }));
  }, []);
  useAutoRefresh(carica, 90000, active);
  useEffect(() => {
    const on = (e) => { if (typeof e.detail?.value === "number") { acquaRef.current = e.detail.value; setD((x) => (x ? { ...x, acqua: e.detail.value } : x)); } };
    window.addEventListener(WATER_CHANGE_EVENT, on);
    return () => window.removeEventListener(WATER_CHANGE_EVENT, on);
  }, []);

  if (!d) return <div className="pcg" aria-busy="true">{[5, 7, 4, 4, 4].map((n, i) => <div key={i} className={`pct pct-${n} pct-attesa`} />)}</div>;

  const oggi = getTodayKey();
  const giorni = ultimiGiorni(oggi, 7);
  const etichette = giorni.map((k, i) => (i === 6 ? "oggi" : iniziale(k)));
  const nomi = giorni.map((k, i) => (i === 6 ? "Oggi" : new Date(`${k}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", timeZone: "UTC" })));
  const kcal = Math.round(d.pasti.reduce((s, m) => s + (m.calories || 0), 0));
  const calorie = serieGiornaliera(d.righe, "calories", oggi, 7);
  const sonni = serieGiornaliera(d.righe, "sleepHours", oggi, 7);
  const passi = serieGiornaliera(d.righe, "steps", oggi, 7);
  const ultimo = (serie) => [...serie].reverse().find((v) => v != null) ?? null;
  const pesi = d.righe.filter((r) => r.weight != null).sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
  const media = (serie) => { const v = serie.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const obGym = obiettivoDa(d.gym);
  const sett = statoSettimana(d.righe, oggi, obGym);
  const acquaDef = d.abitudini.find((h) => h.id === "acqua" && h.type === "counter") || null;
  const muscoli = haFunzione("palestra") ? distribuzioneMuscoli(d.righe, oggi, 7) : [];

  function aggiungiAcqua() {
    if (!acquaDef) return;
    const corrente = acquaInScrittura() ? acquaRef.current : d.acqua;
    if (corrente >= acquaDef.goal) return;
    acquaRef.current = corrente + 1;
    setD((x) => ({ ...x, acqua: corrente + 1 }));
    notifyWaterChange(corrente + 1);
    scriviAcqua(corrente + 1, corrente, (buono) => { acquaRef.current = buono; setD((x) => ({ ...x, acqua: buono })); });
  }

  const anelli = [
    { nome: "Calorie", valore: kcal, obiettivo: d.obiettivoKcal || 0, colore: "var(--accent)", testo: d.obiettivoKcal ? `${num(kcal)} di ${num(d.obiettivoKcal)}` : `${num(kcal)} kcal` },
    acquaDef && { nome: "Acqua", valore: d.acqua, obiettivo: acquaDef.goal, colore: "var(--teal, #1f8fa8)", testo: `${d.acqua} di ${acquaDef.goal}` },
    haFunzione("palestra") && { nome: "Allenamenti", valore: sett.fatti, obiettivo: obGym || 0, colore: "var(--green)", testo: obGym ? `${sett.fatti} di ${obGym}` : `${sett.fatti} in settimana` },
  ].filter(Boolean);

  return (
    <div className="pcg">
      <section className="pct pct-5" aria-label="Oggi">
        <h2 className="pct-titolo">Oggi</h2>
        <Anelli anelli={anelli} />
        <div className="pct-azioni">
          <button type="button" className="pct-primario" onClick={() => scrivi("Ho mangiato ")}>Segna un pasto</button>
          {acquaDef && <button type="button" onClick={aggiungiAcqua} disabled={d.acqua >= acquaDef.goal}>{d.acqua >= acquaDef.goal ? "Acqua fatta" : "+1 bicchiere"}</button>}
        </div>
      </section>

      {/* (7 dic) sonno, dati del Watch e peso con l'obiettivo stanno qui: le linguette Sonno e Peso non ci sono più */}
      <section className="pct pct-7" aria-label="Peso">
        <h2 className="pct-titolo">Peso</h2>
        <p className="pct-grande privacy-sensitive">{pesi.length ? `${num(pesi.at(-1).weight, 1)} kg` : "—"} <small>{pesi.length > 1 ? `${pesi.at(-1).weight - pesi[0].weight > 0 ? "+" : "−"}${num(Math.abs(pesi.at(-1).weight - pesi[0].weight), 1)} kg nel periodo` : ""}</small></p>
        <CardObiettivoPeso active={active} incorporata />
      </section>

      <div className="pct pct-7 pcg-ospite"><CardSonno active={active} /></div>
      <div className="pct pct-5 pcg-ospite"><CardWatch active={active} /></div>

      <section className="pct pct-5" aria-label="Passi">
        <h2 className="pct-titolo">Passi</h2>
        <p className="pct-grande">{ultimo(passi) != null ? num(ultimo(passi)) : "—"} <small>{media(passi) != null ? `media ${num(media(passi))}` : "nessun dato"}</small></p>
        {passi.some((v) => v != null)
          ? <GraficoBarre titolo="Passi per giorno" etichette={etichette} nomi={nomi} valori={passi} unita="passi" />
          : <div className="pct-vuoto"><p>Arrivano da Salute dell&apos;iPhone con la Scorciatoia.</p></div>}
      </section>

      <section className="pct pct-7" aria-label="Pasti di oggi">
        <button type="button" className="pct-testa" onClick={() => vai("cibo")}><h2 className="pct-titolo">Pasti di oggi</h2><span>›</span></button>
        {d.pasti.length ? (
          <ul className="pct-righe">
            {d.pasti.map((m) => (
              <li key={m.id}><span>{m.name}</span><b className="privacy-sensitive">{m.calories == null ? "—" : `${num(m.calories)} kcal`}</b></li>
            ))}
          </ul>
        ) : <div className="pct-vuoto"><p>Ancora niente oggi.</p><button type="button" onClick={() => scrivi("Ho mangiato ")}>Segna il primo pasto</button></div>}
      </section>

      {haFunzione("palestra") && (
        <section className="pct pct-12" aria-label="Muscoli allenati">
          <button type="button" className="pct-testa" onClick={() => vai("allenamento")}><h2 className="pct-titolo">Muscoli, questa settimana</h2><span>Palestra ›</span></button>
          <MappaMuscoli distribuzione={muscoli} giorni={7} />
        </section>
      )}
    </div>
  );
}

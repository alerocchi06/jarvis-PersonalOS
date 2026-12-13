"use client";

import { useMemo, useState } from "react";
import { useAutoRefresh, notifyCapture } from "@/lib/useAutoRefresh";
import { cachedFetch } from "@/lib/fetchCache";
import { getTodayKey } from "@/lib/date";
import { obiettivoDa } from "@/lib/obiettivoSettimana";
import { allenamentiPerGiorno, settimanaCorrente, topEsercizi, progressoEsercizio, serieDi, serieMigliore, riepilogoSettimana, distribuzioneMuscoli } from "@/lib/palestraVista";
import AreaChart from "./AreaChart";
import PopupAllenamento from "./PopupAllenamento";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { avvisaNonSalvato } from "@/lib/avviso";
import MappaMuscoli from "./MappaMuscoli";

// La Palestra rifatta sul modello di Lyfta (14 nov 2026): in alto la settimana a pallini e il prossimo allenamento, poi gli allenamenti come
// schede (titolo, data, durata, volume, esercizi: un tocco apre tutte le serie), poi i progressi di un esercizio con record e massimale
// stimato. L'inserimento a mano resta in fondo, chiuso. Gli esercizi arrivano da soli da Lyfta (lib/lyfta.js).
let ultimaSync = 0;
let ultimaLyfta = null;   // l'ultima risposta di /api/lyfta/sync: la scheda non lampeggia quando la riapri

const num = (v) => Number(v).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" });
const maiuscola = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const kg = (v) => `${num(v)} kg`;
const durata = (min) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : `${min} min`);

function giornoLungo(data, oggi) {
  if (data === oggi) return "Oggi";
  const d = new Date(`${data}T12:00:00Z`);
  const domani = new Date(`${oggi}T12:00:00Z`);
  domani.setUTCDate(domani.getUTCDate() + 1);
  const ieri = new Date(`${oggi}T12:00:00Z`);
  ieri.setUTCDate(ieri.getUTCDate() - 1);
  const k = d.toISOString().slice(0, 10);
  if (k === ieri.toISOString().slice(0, 10)) return "Ieri";
  if (k === domani.toISOString().slice(0, 10)) return "Domani";
  return maiuscola(new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(d));
}

export default function PalestraLyfta({ active }) {
  const [rows, setRows] = useState([]);
  const [gymSchedule, setGymSchedule] = useState({});
  const [lyfta, setLyfta] = useState(ultimaLyfta);
  const [popup, setPopup] = useState(null);       // la scheda aperta nel popup: { data, id }
  const [tutti, setTutti] = useState(false);
  const [finestra, setFinestra] = useState(7);   // i giorni della distribuzione dei muscoli
  const [scelto, setScelto] = useState(null);     // l'esercizio dei progressi
  const [nome, setNome] = useState("");
  const [serie, setSerie] = useState("");
  const [rip, setRip] = useState("");
  const [peso, setPeso] = useState("");
  const [salvo, setSalvo] = useState(false);

  useAutoRefresh(() => {
    cachedFetch("/api/health").then((d) => setRows(d.rows || [])).catch(() => {});
    cachedFetch("/api/profile?light=1").then((d) => setGymSchedule(d.profile?.gymSchedule || {})).catch(() => {});
    // Lyfta: gli esercizi arrivano da soli; se c'è del nuovo ricarico i giorni. Al massimo una volta ogni 3 minuti.
    if (Date.now() - ultimaSync > 3 * 60 * 1000) {
      ultimaSync = Date.now();
      fetch("/api/lyfta/sync", { method: "POST" })
        .then((r) => (r.ok ? r.json() : null))
        .then((s) => { if (s) { ultimaLyfta = s; setLyfta(s); } return s; })
        .then((s) => {
          if (s?.vociScritte > 0) {
            fetch("/api/health", { cache: "no-store" })
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => { if (Array.isArray(d?.rows)) setRows(d.rows); })
              .catch(() => {});
          }
        })
        .catch(() => {});
    }
  }, 5 * 60 * 1000, active);

  const oggi = getTodayKey();
  const obiettivo = obiettivoDa(gymSchedule);
  const prossimo = lyfta?.collegata ? lyfta.prossimo : null;
  const schede = useMemo(() => allenamentiPerGiorno(rows), [rows]);
  const sett = useMemo(() => settimanaCorrente(rows, oggi, prossimo?.data || null), [rows, oggi, prossimo]);
  const riep = useMemo(() => riepilogoSettimana(schede, sett), [schede, sett]);
  const musc = useMemo(() => distribuzioneMuscoli(rows, oggi, finestra), [rows, oggi, finestra]);
  const top = useMemo(() => topEsercizi(rows, 8), [rows]);
  const esercizio = scelto || top[0]?.nome || null;
  const prog = useMemo(() => (esercizio ? progressoEsercizio(rows, esercizio) : null), [rows, esercizio]);
  const puntiGrafico = prog ? prog.sessioni.filter((s) => s.migliore.peso > 0).map((s) => ({ date: s.data, value: s.migliore.peso })) : [];
  const visibili = tutti ? schede.slice(0, 10) : schede.slice(0, 3);
  const schedaPopup = popup ? schede.find((s) => s.data === popup.data && s.id === popup.id) : null;

  async function cambiaObiettivo(n) {
    const nuovo = Math.min(7, Math.max(1, n));
    if (nuovo === obiettivo) return;
    const prima = gymSchedule;
    const cambia = (g) => ({ ...(g || {}), obiettivo: nuovo });
    setGymSchedule(cambia(gymSchedule));
    try {
      setGymSchedule(await salvaCampoProfilo("gymSchedule", cambia));
    } catch { setGymSchedule(prima); avvisaNonSalvato("l'obiettivo della settimana"); }
  }

  async function aggiungi(ev) {
    ev.preventDefault();
    const sets = parseInt(serie, 10);
    const reps = parseInt(rip, 10);
    if (salvo || !nome.trim() || !(sets > 0) || !(reps > 0)) return;
    const w = peso.trim() ? parseFloat(peso.replace(",", ".")) : null;
    setSalvo(true);
    try {
      const res = await fetch("/api/health/workout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ exercise: nome.trim(), sets, reps, weight: Number.isFinite(w) ? w : null }) });
      if (res.ok) { setNome(""); setSerie(""); setRip(""); setPeso(""); notifyCapture(); }
      else avvisaNonSalvato("l'esercizio");
    } catch { avvisaNonSalvato("l'esercizio"); } finally { setSalvo(false); }
  }

  async function togli(at) {
    const res = await fetch(`/api/health/workout?at=${encodeURIComponent(at)}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) avvisaNonSalvato("l'esercizio tolto");
    notifyCapture();
  }

  return (
    <div className="card c12 pal2" id="card-palestra">
      <section className="pal2-sett" aria-label="Questa settimana">
        <div className="pal2-sett-testa">
          <span className="pal2-et">Questa settimana</span>
          <span className="pal2-obiettivo">
            <button type="button" aria-label="Un allenamento in meno" onClick={() => cambiaObiettivo((obiettivo || 3) - 1)}>−</button>
            <b>{sett.fatti}{obiettivo ? ` / ${obiettivo}` : ""}</b>
            <button type="button" aria-label="Un allenamento in più" onClick={() => cambiaObiettivo((obiettivo || 2) + 1)}>+</button>
          </span>
        </div>
        <ol className="pal2-giorni">
          {sett.giorni.map((g) => (
            <li key={g.data} className={`pal2-g${g.fatto ? " fatto" : ""}${g.oggi ? " oggi" : ""}${g.programmato ? " prog" : ""}`} aria-label={`${g.lettera} ${g.fatto ? "allenato" : g.programmato ? "in programma" : ""}`}>
              <span className="pal2-g-l">{g.lettera}</span>
              <span className="pal2-g-p" aria-hidden="true">{g.fatto ? "✓" : ""}</span>
            </li>
          ))}
        </ol>
        <div className="pal2-tiles">
          <div><b>{riep.allenamenti}{obiettivo ? <small> / {obiettivo}</small> : null}</b><span>Allenamenti</span></div>
          <div><b>{riep.volume ? num(riep.volume) : "—"}{riep.volume ? <small> kg</small> : null}</b><span>Volume</span></div>
          <div><b>{riep.minuti ? (riep.minuti >= 60 ? <>{Math.floor(riep.minuti / 60)}<small> h </small>{String(riep.minuti % 60).padStart(2, "0")}<small> m</small></> : <>{riep.minuti}<small> m</small></>) : "—"}</b><span>Tempo</span></div>
        </div>
      </section>

      {prossimo && (
        <section className="pal2-prossimo" aria-label="Prossimo allenamento">
          <span className="pal2-et">Prossimo allenamento</span>
          <b>{maiuscola(prossimo.titolo)}</b>
          <span className="dim">{giornoLungo(prossimo.data, oggi)}</span>
        </section>
      )}

      <section className="pal2-sez" aria-label="Allenamenti">
        <h4 className="pal2-h">Allenamenti</h4>
        {schede.length === 0 ? (
          <p className="dim pal2-vuoto">{lyfta?.collegata ? "Nessun allenamento ancora. Quando ne salvi uno su Lyfta compare qui." : "Nessun allenamento ancora. Aggiungine uno a mano qui sotto."}</p>
        ) : (
          <ul className="pal2-lista">
            {visibili.map((s) => (
              <li key={`${s.data}|${s.id}`}>
                <button type="button" className="pal2-card" onClick={() => setPopup({ data: s.data, id: s.id })} aria-label={`${s.titolo}, ${giornoLungo(s.data, oggi)}: vedi tutte le serie`}>
                  <span className="pal2-card-testa">
                    <span className="pal2-card-tt">
                      <b className="pal2-card-titolo">{maiuscola(s.titolo)}</b>
                      <span className="dim pal2-card-data">{giornoLungo(s.data, oggi)}</span>
                    </span>
                    <span className="pal2-vai" aria-hidden="true">›</span>
                  </span>
                  <span className="pal2-meta">
                    {s.minuti ? <span className="pal2-pill">⏱ {durata(s.minuti)}</span> : null}
                    {s.volume ? <span className="pal2-pill">🏋 {kg(s.volume)}</span> : null}
                    {s.records > 0 ? <span className="pal2-pill pal2-pill-rec">🏆 {s.records} {s.records === 1 ? "record" : "record"}</span> : null}
                  </span>
                  <span className="dim pal2-es-riassunto">{s.voci.slice(0, 3).map((v) => v.exercise).join(" · ")}{s.voci.length > 3 ? ` · +${s.voci.length - 3}` : ""}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {schede.length > 3 && <button type="button" className="pal2-altri" onClick={() => setTutti((x) => !x)}>{tutti ? "Mostra meno" : "Mostra gli ultimi 10"}</button>}
      </section>

      {musc.length > 0 && (
        <section className="pal2-sez" aria-label="Muscoli">
          <div className="pal2-sez-testa">
            <h4 className="pal2-h">Muscoli</h4>
            <span className="pal2-fin" role="group" aria-label="Periodo">
              {[7, 30, 90].map((g) => <button type="button" key={g} className={finestra === g ? "on" : ""} onClick={() => setFinestra(g)}>{g} giorni</button>)}
            </span>
          </div>
          {/* il corpo coi muscoli colorati (5 dic 2026, components/MappaMuscoli.js), sopra l'elenco con i numeri */}
          <MappaMuscoli distribuzione={musc} giorni={finestra} />
          <ul className="pal2-musc">
            {musc.map((m) => (
              <li key={m.gruppo}>
                <span className="pal2-musc-n">{m.gruppo}</span>
                <span className="pal2-musc-b" aria-hidden="true"><i style={{ width: `${Math.max(5, Math.round((m.serie / musc[0].serie) * 100))}%` }} /></span>
                <b>{m.serie} <small>serie · {m.perc}%</small></b>
              </li>
            ))}
          </ul>
        </section>
      )}

      {top.length > 0 && prog && (
        <section className="pal2-sez" aria-label="Progressi">
          <h4 className="pal2-h">Progressi</h4>
          <div className="pal2-chips" role="group" aria-label="Esercizio">
            {top.map((e) => (
              <button type="button" key={e.nome} className={`pal2-chip${e.nome.toLowerCase() === String(esercizio).toLowerCase() ? " on" : ""}`} onClick={() => setScelto(e.nome)}>{e.nome}</button>
            ))}
          </div>
          <div className="pal2-record">
            <span className="pal2-et">Il tuo record</span>
            <b>{prog.record?.peso ? <>{num(prog.record.peso)}<small> kg × {prog.record.reps}</small></> : prog.record ? <>{prog.record.reps}<small> rip.</small></> : "—"}</b>
            <span className="dim">{prog.rm ? `1RM stimato ${kg(prog.rm)} · ` : ""}{prog.sessioni.length} {prog.sessioni.length === 1 ? "volta" : "volte"}</span>
          </div>
          {puntiGrafico.length >= 2 ? (
            <AreaChart points={puntiGrafico} format={(v) => `${Number(v).toLocaleString("it-IT", { maximumFractionDigits: 1 })} kg`} height={110} color="var(--accent)" timeScale until={oggi} />
          ) : (
            <p className="dim pal2-vuoto">Il grafico del peso compare dal secondo allenamento con questo esercizio.</p>
          )}
          <ul className="pal2-storico">
            {prog.sessioni.slice(-5).reverse().map((s) => (
              <li key={s.data}><span>{giornoLungo(s.data, oggi)}</span><span className="dim">{s.serie} {s.serie === 1 ? "serie" : "serie"}</span><b>{s.migliore.peso ? `${num(s.migliore.peso)} kg × ${s.migliore.reps}` : `${s.migliore.reps} rip.`}</b></li>
            ))}
          </ul>
        </section>
      )}

      <details className="pal-a-mano pal2-mano">
        <summary>Aggiungi a mano</summary>
        <form className="pal-form" onSubmit={aggiungi}>
          <label className="pal-campo pal-nome">
            <span>Esercizio</span>
            <input type="text" list="pal2-nomi" placeholder="es. panca" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="off" />
            <datalist id="pal2-nomi">{top.map((e) => <option key={e.nome} value={e.nome} />)}</datalist>
          </label>
          <label className="pal-campo"><span>Serie</span><input type="number" inputMode="numeric" min="1" value={serie} onChange={(e) => setSerie(e.target.value)} /></label>
          <label className="pal-campo"><span>Ripetizioni</span><input type="number" inputMode="numeric" min="1" value={rip} onChange={(e) => setRip(e.target.value)} /></label>
          <label className="pal-campo"><span>Kg</span><input type="text" inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} /></label>
          <button type="submit" className="pal-aggiungi" disabled={salvo || !nome.trim() || !serie || !rip}>{salvo ? "…" : "Aggiungi"}</button>
        </form>
      </details>

      {schedaPopup && (
        <PopupAllenamento
          titolo={schedaPopup.titolo}
          data={schedaPopup.data}
          oggi={oggi}
          voci={schedaPopup.voci}
          meta={[schedaPopup.minuti ? durata(schedaPopup.minuti) : null, schedaPopup.volume ? kg(schedaPopup.volume) : null, `${schedaPopup.serieTot} serie`].filter(Boolean).join(" · ")}
          onTogli={togli}
          onClose={() => setPopup(null)}
        />
      )}
    </div>
  );
}

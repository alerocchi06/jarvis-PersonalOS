"use client";

import { useEffect, useRef, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { getTodayKey, formatLocal } from "@/lib/date";
import { giorniDelViaggio, programmaPerGiorno, statoBudget, nuovaVoce } from "@/lib/viaggio";
import { calcolaCheckin, normalizzaVolo, normalizzaNumeroVolo } from "@/lib/voli";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { unisciElenco } from "@/lib/unisciElenco";
import { avvisaNonSalvato } from "@/lib/avviso";

// Viaggi con checklist bagagli — dominio nuovo, non sovrapposto al
// Calendario (impegni puntuali, non un periodo con una lista da spuntare)
// né a Obiettivi. Un solo campo jsonb del profilo (profile.trips —
// migration_043_trips.sql), come reading/university: pochi elementi,
// niente tabella a parte, niente promemoria — solo una lista che spunti
// tu quando fai lo zaino.

function tripStatus(trip) {
  const today = getTodayKey();
  if (trip.dateTo && trip.dateTo < today) return "passato";
  if (trip.dateFrom && trip.dateFrom <= today && (!trip.dateTo || trip.dateTo >= today)) return "in-corso";
  return "in-arrivo";
}

function fmtRange(from, to) {
  const opts = { day: "2-digit", month: "short" };
  const f = from ? new Date(`${from}T00:00:00`).toLocaleDateString("it-IT", opts) : null;
  const t = to ? new Date(`${to}T00:00:00`).toLocaleDateString("it-IT", opts) : null;
  if (f && t && f !== t) return `${f} – ${t}`;
  return f || t || "date da definire";
}

function daysUntil(dateStr) {
  const today = getTodayKey();
  const [ty, tm, td] = today.split("-").map(Number);
  const [ey, em, ed] = dateStr.split("-").map(Number);
  return Math.round((new Date(ey, em - 1, ed) - new Date(ty, tm - 1, td)) / 86400000);
}

function PackingList({ trip, onToggleItem, onAddItem, onRemoveItem }) {
  const [draft, setDraft] = useState("");
  const items = trip.packing || [];
  const done = items.filter((i) => i.done).length;

  function submit(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    onAddItem(draft.trim());
    setDraft("");
  }

  return (
    <div className="viaggi-packing">
      {items.length > 0 && (
        <div className="viaggi-packing-progress">
          <span className="viaggi-packing-bar"><span style={{ width: `${Math.round((done / items.length) * 100)}%` }} /></span>
          <span className="viaggi-packing-count">{done}/{items.length}</span>
        </div>
      )}
      <div className="viaggi-packing-items">
        {items.map((item) => (
          <label className={`viaggi-packing-item${item.done ? " done" : ""}`} key={item.id}>
            <input type="checkbox" checked={item.done} onChange={() => onToggleItem(item.id)} />
            <span>{item.text}</span>
            <button type="button" onClick={() => onRemoveItem(item.id)} aria-label={`Togli «${item.text}»`}>✕</button>
          </label>
        ))}
      </div>
      <form className="viaggi-packing-add" onSubmit={submit}>
        <input type="text" placeholder="+ cosa portare" value={draft} onChange={(e) => setDraft(e.target.value)} />
      </form>
    </div>
  );
}

// Le schede del viaggio (nov 2026): oltre ai bagagli, programma giorno per giorno, prenotazioni, budget, meteo e diario.
// Tutto dentro lo stesso oggetto del viaggio (nessuna migrazione). Il meteo si chiede con un tocco, mai al caricamento.
const SCHEDE = [["bagagli", "Bagagli"], ["programma", "Programma"], ["prenotazioni", "Prenotazioni"], ["budget", "Budget"], ["meteo", "Meteo"], ["diario", "Diario"]];
const eur = (n) => `${Number(n).toLocaleString("it-IT", { maximumFractionDigits: 2 })} €`;
const giornoBreve = (g) => new Date(`${g}T12:00:00`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });

function Programma({ trip, salva }) {
  const giorni = giorniDelViaggio(trip.dateFrom, trip.dateTo);
  const [giorno, setGiorno] = useState(giorni[0] || "");
  const [ora, setOra] = useState("");
  const [testo, setTesto] = useState("");
  const { giorni: perGiorno, altri } = programmaPerGiorno(trip.programma || [], giorni);
  function aggiungi(e) {
    e.preventDefault();
    const v = nuovaVoce("programma", { giorno: giorno || giorni[0], ora, testo });
    if (!v) return;
    salva({ programma: [...(trip.programma || []), v] });
    setTesto(""); setOra("");
  }
  const togli = (id) => salva({ programma: (trip.programma || []).filter((v) => v.id !== id) });
  const riga = (v) => (
    <li key={v.id}><span className="vg-ora">{v.ora || "—"}</span><span>{v.testo}</span><button type="button" onClick={() => togli(v.id)} aria-label={`Togli «${v.testo}»`}>✕</button></li>
  );
  if (giorni.length === 0) return <p className="vg-nota">Metti le date del viaggio per organizzare il programma giorno per giorno.</p>;
  return (
    <div className="vg-programma">
      {perGiorno.map(({ giorno: g, voci }) => (
        <div key={g} className="vg-giorno"><b>{giornoBreve(g)}</b>{voci.length ? <ul>{voci.map(riga)}</ul> : <span className="vg-vuoto">niente in programma</span>}</div>
      ))}
      {altri.length > 0 && <div className="vg-giorno"><b>Fuori dalle date</b><ul>{altri.map(riga)}</ul></div>}
      <form className="vg-form" onSubmit={aggiungi}>
        <select value={giorno || giorni[0]} onChange={(e) => setGiorno(e.target.value)} aria-label="Giorno">{giorni.map((g) => <option key={g} value={g}>{giornoBreve(g)}</option>)}</select>
        <input type="time" value={ora} onChange={(e) => setOra(e.target.value)} aria-label="Ora (facoltativa)" />
        <input type="text" value={testo} maxLength={140} placeholder="+ cosa fare" onChange={(e) => setTesto(e.target.value)} />
        <button type="submit" disabled={!testo.trim()}>Aggiungi</button>
      </form>
    </div>
  );
}

function Prenotazioni({ trip, salva }) {
  const [d, setD] = useState({ tipo: "volo", titolo: "", codice: "", data: "", ora: "", numeroVolo: "", terminal: "", postoSelezionato: false });
  const lista = trip.prenotazioni || [];
  function aggiungi(e) {
    e.preventDefault();
    const numPulito = d.numeroVolo.trim();
    const input = d.tipo === "volo" && numPulito && !normalizzaNumeroVolo(numPulito)
      ? { ...d, numeroVolo: "", compagnia: numPulito }
      : d;
    const v = nuovaVoce("prenotazione", input);
    if (!v) return;
    salva({ prenotazioni: [...lista, v] });
    setD({ tipo: d.tipo, titolo: "", codice: "", data: "", ora: "", numeroVolo: "", terminal: "", postoSelezionato: false });
  }
  function togglePosto(p) {
    const base = normalizzaVolo({ titolo: p.titolo, codice: p.codice, data: p.data, ...(p.volo || {}) });
    const nextVolo = normalizzaVolo({ ...base, postoSelezionato: !base.postoSelezionato, checkinOrePrima: null });
    salva({
      prenotazioni: lista.map((x) => (x.id === p.id ? { ...x, volo: nextVolo } : x)),
    });
  }
  return (
    <div className="vg-prenotazioni">
      {lista.length === 0 && <p className="vg-nota">Qui metti voli, treni, alloggi e i loro codici di conferma: li trovi tutti in un posto.</p>}
      <ul>{lista.map((p) => {
        if (p.tipo !== "volo") {
          return (
            <li key={p.id}>
              <span className="vg-tipo">{p.tipo}</span>
              <span>{p.titolo}{p.data ? ` · ${giornoBreve(p.data)}` : ""}</span>
              {p.codice && <code>{p.codice}</code>}
              <button type="button" onClick={() => salva({ prenotazioni: lista.filter((x) => x.id !== p.id) })} aria-label={`Togli «${p.titolo}»`}>✕</button>
            </li>
          );
        }
        const v = normalizzaVolo({ titolo: p.titolo, codice: p.codice, data: p.data, ...(p.volo || {}) });
        const calc = calcolaCheckin(v);
        const apreStr = calc.checkinApreAt ? formatLocal(calc.checkinApreAt) : null;
        const statoRicerca = !v.terminal && v.ricercaStato === "in-coda-mac"
          ? "Ivy cercherà il terminal appena accendi il Mac"
          : !v.terminal && calc.stato !== "passato"
            ? "Terminal non indicato"
            : null;
        return (
          <li key={p.id} className="vg-volo-item">
            <div className="vg-volo-head">
              <span className="vg-tipo">volo</span>
              <span className="vg-volo-title">
                {p.titolo}
                {p.data ? ` · ${giornoBreve(p.data)}` : ""}
                {v.ora ? ` ${v.ora}` : ""}
              </span>
              {p.codice && <code>{p.codice}</code>}
              <button type="button" onClick={() => salva({ prenotazioni: lista.filter((x) => x.id !== p.id) })} aria-label={`Togli «${p.titolo}»`}>✕</button>
            </div>
            <div className="vg-volo-meta">
              {v.compagnia && <span>✈️ {v.compagnia}{v.numeroVolo ? ` ${v.numeroVolo}` : ""}</span>}
              {v.terminal ? <span>🚪 {v.terminal}{v.gate ? ` · Gate ${v.gate}` : ""}</span> : statoRicerca && <span>🚪 {statoRicerca}</span>}
              {v.posto && <span>💺 Posto {v.posto}</span>}
              {v.bagaglio && <span>🎒 {v.bagaglio}</span>}
              {v.note && <span>📝 {v.note}</span>}
            </div>
            {calc.stato !== "incompleto" && (
              <div className={`vg-volo-checkin vg-volo-${calc.stato}`}>
                <span>
                  {calc.stato === "aperto" && (v.checkinAvvisatoAt ? "Check-in aperto · avviso inviato" : "Check-in aperto ora")}
                  {calc.stato === "in-attesa" && `Check-in apre ${apreStr || ""}`}
                  {calc.stato === "passato" && "Volo già partito"}
                </span>
                <small>{calc.spiegazione}</small>
              </div>
            )}
            {calc.stato !== "passato" && (
              <div className="vg-volo-azioni">
                <button type="button" className="vg-volo-toggle" onClick={() => togglePosto(p)} aria-pressed={v.postoSelezionato}>
                  {v.postoSelezionato ? "Posto scelto: Sì" : "Posto scelto: No"}
                </button>
                {calc.checkinUrl && (
                  <a href={calc.checkinUrl} target="_blank" rel="noopener noreferrer" className="vg-volo-link">
                    Apri check-in ↗
                  </a>
                )}
              </div>
            )}
          </li>
        );
      })}</ul>
      <form className="vg-form" onSubmit={aggiungi}>
        <select value={d.tipo} onChange={(e) => setD({ ...d, tipo: e.target.value })} aria-label="Tipo">{["volo", "treno", "alloggio", "auto", "attività", "altro"].map((t) => <option key={t} value={t}>{t}</option>)}</select>
        <input type="text" value={d.titolo} maxLength={100} placeholder={d.tipo === "volo" ? "+ tratta (es. TRN → CTA)" : "+ prenotazione"} onChange={(e) => setD({ ...d, titolo: e.target.value })} />
        {d.tipo === "volo" && (
          <input type="text" value={d.numeroVolo} maxLength={24} placeholder="Volo / Compagnia (es. W4 6123)" onChange={(e) => setD({ ...d, numeroVolo: e.target.value })} aria-label="Numero volo o compagnia" />
        )}
        <input type="text" value={d.codice} maxLength={40} placeholder={d.tipo === "volo" ? "Codice PNR" : "Codice"} onChange={(e) => setD({ ...d, codice: e.target.value })} />
        <input type="date" value={d.data} onChange={(e) => setD({ ...d, data: e.target.value })} aria-label="Data (facoltativa)" />
        {d.tipo === "volo" && (
          <>
            <input type="time" value={d.ora} onChange={(e) => setD({ ...d, ora: e.target.value })} aria-label="Ora partenza" />
            <input type="text" value={d.terminal} maxLength={24} placeholder="Terminal (se noto)" onChange={(e) => setD({ ...d, terminal: e.target.value })} aria-label="Terminal" />
            <label className="vg-volo-check">
              <input type="checkbox" checked={d.postoSelezionato} onChange={(e) => setD({ ...d, postoSelezionato: e.target.checked })} />
              <span>Posto scelto</span>
            </label>
          </>
        )}
        <button type="submit" disabled={!d.titolo.trim()}>Aggiungi</button>
      </form>
    </div>
  );
}

function Budget({ trip, salva }) {
  const [b, setB] = useState(trip.budget ?? "");
  const [testo, setTesto] = useState("");
  const [importo, setImporto] = useState("");
  const spese = trip.spese || [];
  const st = statoBudget(trip.budget, spese);
  function fissa(e) {
    e.preventDefault();
    const n = Number(String(b).replace(",", "."));
    salva({ budget: Number.isFinite(n) && n > 0 ? n : null });
  }
  function aggiungi(e) {
    e.preventDefault();
    const v = nuovaVoce("spesa", { testo, importo });
    if (!v) return;
    salva({ spese: [...spese, v] });
    setTesto(""); setImporto("");
  }
  return (
    <div className="vg-budget">
      <form className="vg-form" onSubmit={fissa}>
        <input type="text" inputMode="decimal" value={b} placeholder="Budget totale (€)" onChange={(e) => setB(e.target.value)} aria-label="Budget totale" />
        <button type="submit">Imposta</button>
      </form>
      {st.stato !== "nessun-budget" && (
        <div className={`vg-barra ${st.stato}`}>
          <span role="progressbar" aria-valuenow={Math.min(100, Math.round(st.perc * 100))} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.min(100, Math.round(st.perc * 100))}%` }} /></span>
          <small>{st.stato === "sforato" ? `Sforato di ${eur(-st.resta)}` : `Hai speso ${eur(st.speso)} · ne restano ${eur(st.resta)}`}</small>
        </div>
      )}
      {st.stato === "nessun-budget" && spese.length > 0 && <small className="vg-nota">Speso finora: {eur(st.speso)}</small>}
      <ul>{spese.map((s) => (
        <li key={s.id}><span>{s.testo}</span><b>{eur(s.importo)}</b><button type="button" onClick={() => salva({ spese: spese.filter((x) => x.id !== s.id) })} aria-label={`Togli «${s.testo}»`}>✕</button></li>
      ))}</ul>
      <form className="vg-form" onSubmit={aggiungi}>
        <input type="text" value={testo} maxLength={100} placeholder="+ spesa del viaggio" onChange={(e) => setTesto(e.target.value)} />
        <input type="text" inputMode="decimal" value={importo} placeholder="€" onChange={(e) => setImporto(e.target.value)} aria-label="Importo" />
        <button type="submit" disabled={!testo.trim() || !importo}>Aggiungi</button>
      </form>
    </div>
  );
}

function Meteo({ trip }) {
  const [r, setR] = useState(null);
  const [stato, setStato] = useState({ carico: false, errore: null });
  async function vedi() {
    setStato({ carico: true, errore: null });
    try {
      const q = new URLSearchParams({ luogo: trip.destination, da: trip.dateFrom || "", a: trip.dateTo || "" });
      const res = await fetch(`/api/viaggi/meteo?${q}`);
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "meteo non disponibile");
      setR(d); setStato({ carico: false, errore: null });
    } catch (e) { setStato({ carico: false, errore: e.message }); }
  }
  if (!trip.dateFrom && !trip.dateTo) return <p className="vg-nota">Metti le date del viaggio per vedere il meteo previsto.</p>;
  return (
    <div className="vg-meteo">
      <button type="button" className="vg-bottone" onClick={vedi} disabled={stato.carico}>{stato.carico ? "Cerco…" : r ? "Aggiorna il meteo" : "Vedi il meteo"}</button>
      {stato.errore && <span className="vg-errore">{stato.errore}</span>}
      {r && (r.fuoriPortata
        ? <p className="vg-nota">La previsione arriva a circa 16 giorni da oggi: per queste date è ancora presto.</p>
        : <><small className="vg-nota">{r.posto}</small><ul>{r.giorni.map((g) => (
          <li key={g.giorno}><b>{giornoBreve(g.giorno)}</b><span>{g.parola}</span><span>{g.min}° / {g.max}°</span>{g.pioggia != null && <span className="vg-pioggia">{g.pioggia}% pioggia</span>}</li>
        ))}</ul></>)}
    </div>
  );
}

function Diario({ trip, salva }) {
  const giorni = giorniDelViaggio(trip.dateFrom, trip.dateTo);
  const oggi = getTodayKey();
  const [data, setData] = useState(giorni.includes(oggi) ? oggi : giorni[0] || oggi);
  const [testo, setTesto] = useState("");
  const lista = (trip.diario || []).slice().sort((a, b) => a.data.localeCompare(b.data));
  function aggiungi(e) {
    e.preventDefault();
    const v = nuovaVoce("diario", { data, testo });
    if (!v) return;
    salva({ diario: [...(trip.diario || []), v] });
    setTesto("");
  }
  return (
    <div className="vg-diario">
      {lista.length === 0 && <p className="vg-nota">Un rigo al giorno per ricordare com'è andata.</p>}
      <ul>{lista.map((v) => (
        <li key={v.id}><b>{giornoBreve(v.data)}</b><span>{v.testo}</span><button type="button" onClick={() => salva({ diario: (trip.diario || []).filter((x) => x.id !== v.id) })} aria-label="Togli la nota">✕</button></li>
      ))}</ul>
      <form className="vg-form" onSubmit={aggiungi}>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} aria-label="Giorno" />
        <input type="text" value={testo} maxLength={600} placeholder="+ com'è andata" onChange={(e) => setTesto(e.target.value)} />
        <button type="submit" disabled={!testo.trim()}>Aggiungi</button>
      </form>
    </div>
  );
}

function Schede({ trip, onToggleItem, onAddItem, onRemoveItem, onPatch }) {
  const haVoli = (trip.prenotazioni || []).some((p) => p.tipo === "volo");
  const [scheda, setScheda] = useState(trip.autoDaVolo && haVoli && (trip.packing || []).length === 0 ? "prenotazioni" : "bagagli");
  return (
    <div className="vg-schede">
      <div className="vg-tab" role="tablist" aria-label="Sezioni del viaggio">
        {SCHEDE.map(([k, nome]) => <button key={k} type="button" role="tab" aria-selected={scheda === k} className={scheda === k ? "on" : ""} onClick={() => setScheda(k)}>{nome}</button>)}
      </div>
      {scheda === "bagagli" && <PackingList trip={trip} onToggleItem={onToggleItem} onAddItem={onAddItem} onRemoveItem={onRemoveItem} />}
      {scheda === "programma" && <Programma trip={trip} salva={onPatch} />}
      {scheda === "prenotazioni" && <Prenotazioni trip={trip} salva={onPatch} />}
      {scheda === "budget" && <Budget trip={trip} salva={onPatch} />}
      {scheda === "meteo" && <Meteo trip={trip} />}
      {scheda === "diario" && <Diario trip={trip} salva={onPatch} />}
    </div>
  );
}

function TripCard({ trip, expanded, onToggleExpand, onToggleItem, onAddItem, onRemoveItem, onPatch, onRemoveTrip }) {
  const status = tripStatus(trip);
  const days = status === "in-arrivo" && trip.dateFrom ? daysUntil(trip.dateFrom) : null;
  const checkinAperto = (trip.prenotazioni || []).some((p) => p.tipo === "volo" && calcolaCheckin(p.volo || p).stato === "aperto");
  return (
    <div className={`viaggi-trip viaggi-trip-${status}`}>
      <div
        className="viaggi-trip-head"
        onClick={onToggleExpand}
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-label={`${trip.destination} — ${expanded ? "chiudi" : "apri"} il viaggio`}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggleExpand(); } }}
      >
        <div className="viaggi-trip-main">
          <span className="viaggi-trip-dest">{trip.destination}</span>
          <span className="viaggi-trip-range">{fmtRange(trip.dateFrom, trip.dateTo)}</span>
          {checkinAperto && <span className="viaggi-trip-badge now">check-in aperto</span>}
          {status === "in-corso" && <span className="viaggi-trip-badge now">in corso</span>}
          {days != null && days >= 0 && <span className="viaggi-trip-badge">{days === 0 ? "parti oggi" : days === 1 ? "parti domani" : `tra ${days} giorni`}</span>}
        </div>
        <div className="viaggi-trip-actions">
          <button type="button" className="viaggi-trip-remove" onClick={(e) => { e.stopPropagation(); onRemoveTrip(); }} aria-label={`Elimina viaggio a ${trip.destination}`}>✕</button>
          <span className="viaggi-trip-caret">{expanded ? "▾" : "▸"}</span>
        </div>
      </div>
      {expanded && (
        <Schede trip={trip} onToggleItem={onToggleItem} onAddItem={onAddItem} onRemoveItem={onRemoveItem} onPatch={onPatch} />
      )}
    </div>
  );
}

export default function CardViaggi({ active }) {
  const [trips, setTrips] = useState([]);
  const [adding, setAdding] = useState(false);
  const [destination, setDestination] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [showPast, setShowPast] = useState(false);
  // Stesso schema di CardSpese.js/CardLetture.js per "elimina": il viaggio
  // sparisce subito, per cinque secondi c'è "Annulla" — il salvataggio
  // vero (persist) parte solo allo scadere.
  const [pendingRemove, setPendingRemove] = useState(null); // { trip, timer } | null
  const tripsRef = useRef(trips);
  useEffect(() => {
    tripsRef.current = trips;
  }, [trips]);

  useEffect(() => {
    if (!active) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  function load() {
    cachedFetch("/api/profile", { ttlMs: 10 * 60 * 1000 })
      .then((d) => setTrips(d.profile?.trips || []))
      .catch(() => {});
  }

  async function persist(next) {
    const previous = trips;
    setTrips(next);
    try {
      // solo le differenze (viaggi tolti, cambiati, nuovi) sopra i viaggi appena riletti (lib/unisciElenco.js): un viaggio cambiato
      // da un altro dispositivo non si perde
      setTrips(await salvaCampoProfilo("trips", (freschi) => unisciElenco(previous, next, Array.isArray(freschi) ? freschi : [])));
      notifyCapture();
    } catch {
      setTrips(previous);
      avvisaNonSalvato("il viaggio");
    }
  }

  async function addTrip(e) {
    e.preventDefault();
    if (!destination.trim() || saving) return;
    setSaving(true);
    const trip = {
      id: crypto.randomUUID(),
      destination: destination.trim(),
      dateFrom: dateFrom || null,
      dateTo: dateTo || null,
      packing: [],
    };
    await persist([...trips, trip]);
    setExpandedId(trip.id);
    setDestination("");
    setDateFrom("");
    setDateTo("");
    setAdding(false);
    setSaving(false);
  }

  function updateTrip(id, patch) {
    persist(trips.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  function removeTrip(id) {
    const trip = trips.find((t) => t.id === id);
    if (!trip) return;
    if (expandedId === id) setExpandedId(null);
    if (pendingRemove) flushRemove(pendingRemove);
    setTrips((prev) => prev.filter((t) => t.id !== id));
    const timer = setTimeout(() => {
      setPendingRemove((cur) => (cur?.trip.id === id ? null : cur));
      flushRemove({ trip });
    }, 5000);
    setPendingRemove({ trip, timer });
  }
  async function flushRemove({ trip, timer }) {
    clearTimeout(timer);
    try {
      // Rimozione diretta sul campo riletto dal server (evita che un `previous` già filtrato resusciti il viaggio)
      setTrips(await salvaCampoProfilo("trips", (freschi) => (Array.isArray(freschi) ? freschi : []).filter((t) => t.id !== trip.id)));
      notifyCapture();
    } catch {
      setTrips((prev) => (prev.some((t) => t.id === trip.id) ? prev : [...prev, trip]));
      avvisaNonSalvato("il viaggio");
    }
  }
  function undoRemove() {
    if (!pendingRemove) return;
    clearTimeout(pendingRemove.timer);
    const { trip } = pendingRemove;
    setPendingRemove(null);
    if (tripsRef.current.some((t) => t.id === trip.id)) return;
    persist([...tripsRef.current, trip]);
  }
  // Se si chiude o si mette via l'app prima dei cinque secondi, il
  // salvataggio parte subito — altrimenti il viaggio "tolto"
  // ricomparirebbe al ritorno.
  useEffect(() => {
    if (!pendingRemove) return;
    function onHide() {
      if (document.visibilityState !== "hidden") return;
      clearTimeout(pendingRemove.timer);
      flushRemove(pendingRemove);
      setPendingRemove(null);
    }
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      clearTimeout(pendingRemove.timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRemove]);

  function addPackingItem(trip, text) {
    updateTrip(trip.id, { packing: [...(trip.packing || []), { id: crypto.randomUUID(), text, done: false }] });
  }

  function togglePackingItem(trip, itemId) {
    updateTrip(trip.id, { packing: (trip.packing || []).map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)) });
  }

  function removePackingItem(trip, itemId) {
    updateTrip(trip.id, { packing: (trip.packing || []).filter((i) => i.id !== itemId) });
  }

  // Niente "if (loading) return null": a differenza di questo, le altre
  // card della Home (Spese, Salute, Finanze...) restano visibili da
  // subito con l'intestazione, e si riempiono quando arrivano i dati —
  // sparire del tutto durante il caricamento faceva "saltare dentro" lo
  // slot della card un secondo o due dopo le altre, su rete lenta
  // sembrava un buco nel layout più che un caricamento in corso.

  const withStatus = trips.map((t) => ({ ...t, status: tripStatus(t) }));
  const active_ = withStatus.filter((t) => t.status !== "passato").sort((a, b) => (a.dateFrom || "9999").localeCompare(b.dateFrom || "9999"));
  const past = withStatus.filter((t) => t.status === "passato").sort((a, b) => (b.dateFrom || "").localeCompare(a.dateFrom || ""));

  return (
    <div className="card c6" id="card-viaggi">
      <div className="card-head">
        <h3 className="card-title">Viaggi</h3>
        <button type="button" className="viaggi-add-btn" onClick={() => setAdding((a) => !a)}>
          {adding ? "annulla" : "+ viaggio"}
        </button>
      </div>
      {adding && (
        <form className="viaggi-add-form" onSubmit={addTrip}>
          <input type="text" autoFocus placeholder="Destinazione" value={destination} onChange={(e) => setDestination(e.target.value)} />
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <button type="submit" disabled={!destination.trim() || saving}>{saving ? "…" : "Aggiungi"}</button>
        </form>
      )}
      {pendingRemove && (
        <div className="undo-toast" role="status">
          <span>Tolto «{pendingRemove.trip.destination}»</span>
          <button type="button" onClick={undoRemove}>Annulla</button>
        </div>
      )}
      {trips.length === 0 && !adding && (
        <span className="dim" style={{ fontSize: "12.5px" }}>Nessun viaggio ancora — tocca "+ viaggio" per pianificarne uno</span>
      )}
      {active_.map((t) => (
        <TripCard
          key={t.id}
          trip={t}
          expanded={expandedId === t.id}
          onToggleExpand={() => setExpandedId((cur) => (cur === t.id ? null : t.id))}
          onToggleItem={(itemId) => togglePackingItem(t, itemId)}
          onAddItem={(text) => addPackingItem(t, text)}
          onRemoveItem={(itemId) => removePackingItem(t, itemId)}
          onPatch={(patch) => updateTrip(t.id, patch)}
          onRemoveTrip={() => removeTrip(t.id)}
        />
      ))}
      {past.length > 0 && (
        <div
          className="viaggi-past-toggle"
          onClick={() => setShowPast((s) => !s)}
          role="button"
          tabIndex={0}
          aria-expanded={showPast}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setShowPast((s) => !s); } }}
        >
          {showPast ? "nascondi" : `mostra ${past.length} viagg${past.length === 1 ? "io passato" : "i passati"}`}
        </div>
      )}
      {showPast && past.map((t) => (
        <TripCard
          key={t.id}
          trip={t}
          expanded={expandedId === t.id}
          onToggleExpand={() => setExpandedId((cur) => (cur === t.id ? null : t.id))}
          onToggleItem={(itemId) => togglePackingItem(t, itemId)}
          onAddItem={(text) => addPackingItem(t, text)}
          onRemoveItem={(itemId) => removePackingItem(t, itemId)}
          onPatch={(patch) => updateTrip(t.id, patch)}
          onRemoveTrip={() => removeTrip(t.id)}
        />
      ))}
    </div>
  );
}

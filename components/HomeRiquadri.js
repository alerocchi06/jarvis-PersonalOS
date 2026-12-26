"use client";

import { titoloBreve } from "@/lib/titoloBreve";
import { giroMattutino } from "@/lib/giroMattutino";
import { useEffect, useState } from "react";
import { formatLocal, getCurrentHour } from "@/lib/date";
import { fraseDelGiorno } from "@/lib/homeFrase";
import { faseDelGiorno, NOME_FASE, pastoDellaFase, ordineRiquadri, fraseDellaFase, chiusuraDelGiorno } from "@/lib/homeFase";
import { weekdayKeyFromDateKey } from "@/lib/dietPlan";
import { testoStriscia } from "@/lib/strisciaTesto";
import { lezioneDelGiorno, orarioInCorso } from "@/lib/uniFrase";
import { fra, soloOra } from "@/lib/tempo";
import { vaiAlCibo } from "@/lib/vaiAlCibo";
import { getPrivacyMode, PRIVACY_MODE_EVENT } from "@/lib/privacyMode";
import { useWeather } from "@/lib/useWeather";
import { notifyCapture } from "@/lib/useAutoRefresh";
import SceltaPasto from "./SceltaPasto";
import ContaSu from "./ContaSu";
import { haFunzione, pcJarvis } from "@/lib/app";
import { partiPasto, scelteComplete, testoDelPasto } from "@/lib/dietaScelte";
import { IconCalendar, IconList, IconBook, IconHeart, IconCheck, IconFlame, IconTarget, IconDroplet, IconFork, IconMoon } from "./icons";
import { avvisaNonSalvato } from "@/lib/avviso";
import { bloccaTocchi } from "@/lib/toccoFantasma";
import { quandoBreve } from "@/lib/contiAllaRovescia";
import FacciaJarvis from "./FacciaJarvis";
import HomeIniziativa from "./HomeIniziativa";
import { rigaTraguardo, oreSonno, sonnoRecente, tappeDelGiorno } from "@/lib/oggiTesti";
import { cachedFetch } from "@/lib/fetchCache";

const Chevron = () => <svg className="oggi2-freccia" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>;

// La cima della Home: una frase grande che dice com'è la giornata, e quattro riquadri — ognuno con la
// SUA forma, non quattro numeri uguali: il prossimo impegno con la linea del giorno, i task che si
// spuntano lì, lo studio di oggi a pezzi colorati, il corpo a pallini. I dati arrivano da useHomeDati.
// Cambia con l'ora (lib/homeFase.js): al mattino l'impegno, a pranzo e a cena il pasto della dieta da segnare con un tocco,
// nel pomeriggio quello che resta, la sera la chiusura della giornata e il primo impegno di domani. Solo regole sui tuoi dati.
const COLORI = ["--purple", "--teal", "--orange", "--pink"];
const SALUTO = { mattina: "Buongiorno", pranzo: "Buongiorno", pomeriggio: "Buon pomeriggio", cena: "Buonasera", notte: "Buonasera", tardi: "Buonanotte" };
// la forma del riquadro la decide la POSIZIONE (il primo è il grande, in vermiglio), non il contenuto
const POSTO = ["rq-largo", "rq-task", "rq-studio", "rq-corpo"];

// Il giorno dalle 7 a mezzanotte come una linea: un segno per impegno, e dov'è adesso.
function LineaDelGiorno({ eventi }) {
  const da = 7, a = 24;
  const pos = (d) => Math.min(100, Math.max(0, ((d.getHours() + d.getMinutes() / 60 - da) / (a - da)) * 100));
  const adesso = pos(new Date());
  return (
    <div className="rq-linea" aria-hidden="true">
      {eventi.filter((e) => !e.allDay).map((e, i) => <i key={i} className="rq-segno" style={{ left: `${pos(new Date(e.start))}%` }} title={e.title} />)}
      <i className="rq-ora" style={{ left: `${adesso}%` }} />
    </div>
  );
}

// parte (solo nuova struttura): "tutto" (telefono e tablet), "agenda" (l'elenco a sinistra sul computer) o "fumetto" (il dettaglio, con la casa)
export default function HomeRiquadri({ active = true, dati, onChangeScreen, onApriGiornata, sotto = null, parte = "tutto" }) {
  const { ok, oggi, nome, citta, eventiOggi, prossimo, daFare, ritardo, haPiano, studio, carte, sum, segnaFatto, esame, giorniAdEsame, focus, striscia, record, settimana, obiettivoKcal, acqua, aggiungiAcqua, salvaFocus, vociStudio, segnaStudio, dieta, gym, pasti, taskFatti, domaniPrimo, traguardi } = dati;
  const meteo = useWeather(citta);
  const [privato, setPrivato] = useState(false);
  const [modificaFocus, setModificaFocus] = useState(false);
  const [bozzaFocus, setBozzaFocus] = useState("");
  const [fase, setFase] = useState(null);       // il momento del giorno: si decide sul telefono (ora e fuso), non sul server
  const [segnati, setSegnati] = useState({});   // pasti segnati da qui e non ancora tornati dal server
  const [inCorso, setInCorso] = useState(null);
  const [giroChiuso, setGiroChiuso] = useState(true);
  // il sonno di stanotte per i tre numeri di Oggi (solo nuova struttura): /api/health, già in memoria se Corpo o Cibo l'hanno letto
  const [sonno, setSonno] = useState(null);
  useEffect(() => {
    if (!active || !haFunzione("struttura2") || !oggi) return undefined;
    const ieri = new Date(Date.parse(`${oggi}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
    const t = setTimeout(() => {
      cachedFetch("/api/health?days=2", { ttlMs: 10 * 60000 }).then((h) => setSonno(sonnoRecente(h?.rows, oggi, ieri))).catch(() => {});
    }, 120);
    return () => clearTimeout(t);
  }, [active, oggi]);   // il giro del mattino: una volta al giorno, chiuso con un tocco (parte chiuso per non lampeggiare)
  useEffect(() => {
    setPrivato(getPrivacyMode());
    const on = () => setPrivato(getPrivacyMode());
    window.addEventListener(PRIVACY_MODE_EVENT, on);
    return () => window.removeEventListener(PRIVACY_MODE_EVENT, on);
  }, []);
  // quando il server restituisce il pasto, la copia locale non serve più (e se poi lo cancelli, la Home lo sa)
  useEffect(() => {
    setSegnati((s) => {
      const restano = Object.keys(s).filter((k) => !(pasti || []).some((p) => `${oggi}|${p.dietMealKey}` === k));
      return restano.length === Object.keys(s).length ? s : Object.fromEntries(restano.map((k) => [k, s[k]]));
    });
  }, [pasti, oggi]);
  useEffect(() => {
    const aggiorna = () => setFase(faseDelGiorno(getCurrentHour()));
    aggiorna();
    const id = setInterval(aggiorna, 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!oggi) return;
    try { setGiroChiuso(localStorage.getItem(`jarvis:giro:${oggi}`) === "1"); } catch { setGiroChiuso(false); }
  }, [oggi]);
  function chiudiGiro() { setGiroChiuso(true); try { localStorage.setItem(`jarvis:giro:${oggi}`, "1"); } catch { /* senza memoria locale riappare al prossimo caricamento */ } }

  const f = fase || "mattina";
  // i pasti segnati da qui valgono solo per OGGI (la chiave porta la data) e solo finché il server non li ha restituiti
  const pastiOggi = [...(pasti || []), ...Object.keys(segnati).filter((k) => segnati[k] && k.startsWith(`${oggi}|`)).map((k) => ({ dietMealKey: k.split("|")[1] }))];
  const pasto = ok ? pastoDellaFase(f, { dieta, gym, giornoSettimana: oggi ? weekdayKeyFromDateKey(oggi) : null, pasti: pastiOggi }) : null;
  const impegnoOggi = prossimo && !prossimo.allDay && eventiOggi.some((e) => e.start === prossimo.start) ? soloOra(prossimo.start) : null;
  const giro = ok && fase === "mattina" && !giroChiuso
    ? giroMattutino({ meteo, eventiOggi, vociStudio, giorniAdEsame, esame: esame?.subject || null, daFare, pasto: privato ? null : pasto, soloOra })
    : [];
  const chiusura = chiusuraDelGiorno({ taskFatti, daFare: daFare.length, abitudiniFatte: sum?.habitsDone || 0, abitudiniTotali: sum?.habitsTotal || 0, kcal: sum?.kcal || 0, obiettivoKcal, acqua });
  const domani = domaniPrimo ? { ora: soloOra(domaniPrimo.start), titolo: domaniPrimo.title } : null;
  const ordine = ordineRiquadri(f, { pasto, domani, senzaChiusura: haFunzione("struttura2") }).map((id) => (id === "studio" && !haFunzione("universita") ? "incarichi" : id)).filter((id) => id !== "incarichi" || haFunzione("incarichi"));
  // senza un piano di studio ma con l'orario compilato, lo Studio dice la lezione di oggi (in corso, prossima, finite)
  const lez = ok && oggi && dati.uni?.schedule?.length ? lezioneDelGiorno({ schedule: orarioInCorso(dati.uni, oggi), giorno: (new Date(`${oggi}T12:00:00`).getDay() + 6) % 7, ora: new Date().toTimeString().slice(0, 5) }) : null;
  const base = ok ? fraseDelGiorno({ eventi: eventiOggi, task: daFare.length, ritardo, studio, carte, pioggia: meteo?.rainHour || null, oraImpegno: (e) => soloOra(e.start) }) : "";
  const frase = ok ? fraseDellaFase(f, { base, pasto, daFare: daFare.length, prossimoImpegno: impegnoOggi, acqua, chiusura, domaniPrimo: domani?.ora || null, domenica: Boolean(oggi) && weekdayKeyFromDateKey(oggi) === "domenica", settimana }) : "";
  const data = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" }).format(new Date());

  async function spunta(t) {
  // la scheda sparisce e la successiva sale sotto il dito: un secondo tocco rapido non deve spuntare anche quella
  bloccaTocchi();
    segnaFatto(t.id, true);
    try {
      const r = await fetch(`/api/tasks/${t.id}/complete`, { method: "POST" });
      if (!r.ok) throw new Error("no");
      notifyCapture();
    } catch { segnaFatto(t.id, false); avvisaNonSalvato("il task fatto"); }
  }

  // "L'ho mangiato": registra il pasto come previsto dalla dieta, con le stesse regole della scheda Cibo (stima compresa). Si segna subito.
  const [scelteHome, setScelteHome] = useState({});
  const pastoPronto = !pasto || scelteComplete(partiPasto(pasto.testo, pasto.chiave), scelteHome[pasto.chiave]);
  async function mangiato() {
    if (!pasto || inCorso || !pastoPronto) return;
    const chiave = pasto.chiave;
    setInCorso(chiave);
    setSegnati((s) => ({ ...s, [`${oggi}|${chiave}`]: true }));
    try {
      const r = await fetch("/api/nutrition/estimate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: testoDelPasto(pasto.testo, scelteHome[chiave], chiave), dietTotalKcal: dieta?.target?.kcal, dietMealKey: chiave }) });
      if (!r.ok) throw new Error("no");
      notifyCapture();
    } catch { setSegnati((s) => ({ ...s, [`${oggi}|${chiave}`]: false })); avvisaNonSalvato("il pasto"); }
    finally { setInCorso(null); }
  }
  const apriCibo = () => vaiAlCibo(onChangeScreen);

  // Senza l'Università (Profilo3) il posto dello Studio lo prende "Incarichi": cosa aspetta il tuo ok e cosa sta cercando per te.
  const [incarichi, setIncarichi] = useState(null);
  useEffect(() => {
    if (!haFunzione("incarichi") || haFunzione("universita")) return undefined;
    let vivo = true;
    fetch("/api/assignments?status=waiting_approval,active").then((r) => (r.ok ? r.json() : null)).then((d) => { if (vivo) setIncarichi(d?.assignments || []); }).catch(() => {});
    return () => { vivo = false; };
  }, [ok]);

  const tessere = {
    incarichi: (cls) => {
      const attesa = (incarichi || []).filter((a) => a.status === "waiting_approval").length;
      const inCorso = (incarichi || []).filter((a) => a.status === "active").length;
      return (
        <div key="incarichi" className={`rq ${cls}`} role="group" aria-label="Incarichi">
          <button type="button" className="rq-et rq-et-link" onClick={() => onChangeScreen?.("incarichi")}><IconList /> Incarichi</button>
          {incarichi === null ? <span className="rq-grande rq-attesa">…</span> : (
            <>
              <span className="rq-grande"><ContaSu valore={String(attesa)} /></span>
              <span className="rq-testo">{attesa === 0 ? "Niente in attesa del tuo ok." : attesa === 1 ? "in attesa del tuo ok" : "in attesa del tuo ok"}</span>
              {inCorso > 0 && <span className="rq-nota">{inCorso} {inCorso === 1 ? "ricerca in corso" : "ricerche in corso"}</span>}
            </>
          )}
        </div>
      );
    },
    impegno: (cls) => (
      <div key="impegno" className={`rq ${cls}`} role="group" aria-label="Prossimo impegno">
        <span className="rq-et"><IconCalendar /> Prossimo impegno</span>
        {!ok ? <span className="rq-grande rq-attesa">…</span> : prossimo ? (
          <>
            {/* un impegno di tutto il giorno non ha un'ora da mettere in grande: in grande va il suo nome, "tutto il giorno" sotto */}
            {prossimo.allDay ? (
              <>
                <span className="rq-grande rq-grande-testo">{titoloBreve(prossimo.title)}</span>
                <span className="rq-nota">Tutto il giorno · {(formatLocal(prossimo.start) || "").split(",")[0]}</span>
              </>
            ) : (
              <>
                <span className="rq-grande"><ContaSu valore={soloOra(prossimo.start)} /></span>
                <span className="rq-testo">{titoloBreve(prossimo.title)}</span>
                <span className="rq-nota">{fra(prossimo.start)}</span>
              </>
            )}
          </>
        ) : <><span className="rq-grande">Libero</span><span className="rq-nota">Nessun impegno in arrivo.</span></>}
        {ok && eventiOggi.length > 0 && <LineaDelGiorno eventi={eventiOggi} />}
        {/* il conto alla rovescia (idea 36, lib/contiAllaRovescia.js): esami, viaggi, eventi con biglietto */}
        {ok && traguardi?.length > 0 && (
          <span className="rq-nota rq-conti" aria-label="Conto alla rovescia">
            {traguardi.map((t, i) => {
              const label = `${t.tipo === "esame" ? "Esame " : ""}${titoloBreve(t.titolo)}`;
              const quando = quandoBreve(t.giorni);
              return (
                <span key={i} className="rq-conto" title={`${label} · ${quando}`}>
                  <span className="rq-conto-t">⏳ {label}</span>
                  <b>{quando}</b>
                </span>
              );
            })}
          </span>
        )}
      </div>
    ),
    pasto: (cls) => pasto && (
      <div key="pasto" className={`rq rq-pasto ${cls}`} role="group" aria-label={pasto.nome}>
        <span className="rq-et"><IconFork /> {pasto.nome}{pasto.fatto ? " · registrato" : " · in programma"}</span>
        <span className={`rq-testo rq-pasto-testo${privato ? " rq-sfocato" : ""}`}>{pasto.testo}</span>
        {!pasto.fatto && !privato && <SceltaPasto testo={pasto.testo} chiave={pasto.chiave} scelte={scelteHome[pasto.chiave] || {}} onScegli={(i, j) => setScelteHome((s) => ({ ...s, [pasto.chiave]: { ...(s[pasto.chiave] || {}), [i]: j } }))} />}
        {pasto.fatto ? (
          <span className="rq-nota"><IconCheck /> {pasto.kcal ? `${Math.round(pasto.kcal)} kcal` : "Segnato"}</span>
        ) : (
          <span className="rq-azioni">
            <button type="button" className="rq-azione" onClick={mangiato} disabled={!!inCorso || !pastoPronto}>{inCorso ? "Salvo…" : pastoPronto ? "L'ho mangiato" : "Scegli"}</button>
            <button type="button" className="rq-altri" onClick={apriCibo}>Altro</button>
          </span>
        )}
      </div>
    ),
    task: (cls) => (
      <div key="task" className={`rq ${cls}${ok && daFare.length === 0 ? " rq-niente" : ""}`} role="group" aria-label="Task di oggi">
        <span className="rq-et"><IconList /> Da fare oggi</span>
        {!ok ? <span className="rq-grande rq-attesa">…</span> : daFare.length === 0 ? <span className="rq-testo rq-vuoto">Niente da fare: bene così.</span> : (
          <ul className="rq-lista">
            {daFare.slice(0, 3).map((t) => (
              <li key={t.id}>
                <button type="button" className="rq-spunta" onClick={() => spunta(t)} aria-label={`Segna fatto: ${t.title}`}><IconCheck /></button>
                <span className={t.fascia === "in-ritardo" ? "rq-ritardo" : ""}>{t.title}</span>
              </li>
            ))}
          </ul>
        )}
        {ok && daFare.length > 3 && <button type="button" className="rq-altri" onClick={() => onChangeScreen?.("crm")}>+{daFare.length - 3} altri</button>}
      </div>
    ),
    studio: (cls) => (
      <div key="studio" className={`rq ${cls}`} role="group" aria-label="Studio di oggi">
        <button type="button" className="rq-et rq-et-link" onClick={() => onChangeScreen?.("universita")}><IconBook /> Studio</button>
        {!ok ? <span className="rq-grande rq-attesa">…</span> : !haPiano ? (
          lez ? (
            <>
              <span className="rq-testo">{lez.stato === "adesso" ? `Adesso: ${lez.lezione.subject}` : lez.stato === "prossima" ? `${lez.lezione.subject} alle ${lez.lezione.start}` : lez.stato === "finite" ? "Lezioni finite per oggi" : "Oggi niente lezioni"}</span>
              {lez.lezione && <span className="rq-nota">{lez.stato === "adesso" ? `fino alle ${lez.lezione.end}` : ""}{lez.lezione.room ? `${lez.stato === "adesso" ? " · " : ""}aula ${lez.lezione.room}` : ""}</span>}
              {carte > 0 && <span className="rq-nota">+ {carte} {carte === 1 ? "carta" : "carte"} da ripassare</span>}
            </>
          ) : (
            <span className="rq-testo">{carte ? `${carte} ${carte === 1 ? "carta" : "carte"} da ripassare` : "Crea il tuo piano di studio"}</span>
          )
        ) : (
          <>
            {vociStudio.length > 0 ? (
              <ul className="rq-lista rq-studio-lista">
                {vociStudio.slice(0, 4).map((v, i) => (
                  <li key={`${v.materia}-${i}`} className={v.stato === "fatto" ? "fatta" : ""}>
                    <button type="button" className="rq-spunta" aria-pressed={v.stato === "fatto"} onClick={() => segnaStudio(v)} aria-label={`${v.stato === "fatto" ? "Togli la spunta a" : "Segna fatto"}: ${v.materia} ${v.testo}`}>{v.stato === "fatto" ? <IconCheck /> : null}</button>
                    <span><b style={{ color: `var(${COLORI[i % COLORI.length]})` }}>{v.materia}</b> {v.testo}</span>
                  </li>
                ))}
              </ul>
            ) : <span className="rq-testo">Oggi nessuno studio in programma.</span>}
            {vociStudio.length > 4 && <button type="button" className="rq-altri" onClick={() => onChangeScreen?.("universita")}>+{vociStudio.length - 4} altri</button>}
            {carte > 0 && <span className="rq-nota">+ {carte} {carte === 1 ? "carta" : "carte"} da ripassare</span>}
            {esame && <span className="rq-nota rq-esame">{esame.subject}: {giorniAdEsame === 0 ? "esame oggi" : giorniAdEsame === 1 ? "esame domani" : `esame tra ${giorniAdEsame} giorni`}</span>}
          </>
        )}
      </div>
    ),
    corpo: (cls) => (
      <div key="corpo" className={`rq ${cls}`} role="group" aria-label="Corpo">
        <button type="button" className="rq-et rq-et-link" onClick={() => onChangeScreen?.("corpo")}><IconHeart /> Corpo</button>
        {!ok ? <span className="rq-grande rq-attesa">…</span> : (
          <>
            <span className={`rq-pallini${privato ? " rq-sfocato" : ""}`} aria-label={sum?.habitsTotal ? `${sum.habitsDone} abitudini su ${sum.habitsTotal}` : "Nessuna abitudine"}>
              {Array.from({ length: Math.min(sum?.habitsTotal || 0, 12) }, (_, i) => <i key={i} className={i < (sum?.habitsDone || 0) ? "fatto" : ""} />)}
              {!sum?.habitsTotal && <span className="rq-testo">Nessuna abitudine</span>}
            </span>
            <span className={`rq-testo${privato ? " rq-sfocato" : ""}`}>{sum?.habitsTotal ? `${sum.habitsDone} su ${sum.habitsTotal} abitudini` : ""}</span>
            <span className={`rq-nota${privato ? " rq-sfocato" : ""}`}>{`${sum?.kcal || 0}${obiettivoKcal ? ` di ${obiettivoKcal}` : ""} kcal`}{sum?.spent ? ` · €${Number(sum.spent).toLocaleString("it-IT", { maximumFractionDigits: 2 })}` : ""}</span>
            {acqua && (
              <button type="button" className="rq-acqua" onClick={aggiungiAcqua} disabled={acqua.valore >= acqua.obiettivo} aria-label={`Acqua: ${acqua.valore} su ${acqua.obiettivo}, aggiungi un bicchiere`}>
                <IconDroplet /> {acqua.valore}/{acqua.obiettivo} {acqua.valore >= acqua.obiettivo ? <b>✓</b> : <b>+1</b>}
              </button>
            )}
          </>
        )}
      </div>
    ),
    // la sera: cosa è stato fatto e cosa manca
    chiusura: (cls) => (
      <div key="chiusura" className={`rq rq-chiusura ${cls}`} role="group" aria-label="Chiudi la giornata">
        <span className="rq-et"><IconMoon /> Chiudi la giornata</span>
        {!ok ? <span className="rq-grande rq-attesa">…</span> : (
          <>
            <span className="rq-grande"><ContaSu valore={chiusura.tuttoFatto ? "Fatto" : chiusura.mancano.length} /></span>
            <span className="rq-testo">{chiusura.tuttoFatto ? "Hai chiuso tutto quello di oggi." : `da chiudere: ${chiusura.mancano.join(", ")}`}</span>
            <span className="rq-azioni"><button type="button" className="rq-azione" onClick={() => onChangeScreen?.("review")}>Apri la chiusura</button></span>
          </>
        )}
      </div>
    ),
    domani: (cls) => domani && (
      <div key="domani" className={`rq ${cls}`} role="group" aria-label="Domani">
        <span className="rq-et"><IconCalendar /> Domani</span>
        <span className="rq-grande"><ContaSu valore={domani.ora} /></span>
        <span className="rq-testo">{domani.titolo}</span>
      </div>
    ),
  };

  const apriAgenda = () => {
    if (onApriGiornata) { onApriGiornata(); return; }
    document.getElementById("card-calendario")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const iniziativa = (
    <HomeIniziativa
      ok={ok}
      oggi={oggi}
      fase={f}
      privato={privato}
      meteo={meteo}
      eventiOggi={eventiOggi}
      lezione={lez}
      daFare={daFare}
      ritardo={ritardo}
      esame={esame}
      giorniAdEsame={giorniAdEsame}
      carte={carte}
      vociStudio={vociStudio}
      pasto={pasto}
      acqua={acqua}
      sum={sum}
      onChangeScreen={onChangeScreen}
      onApriGiornata={apriAgenda}
      onApriCibo={apriCibo}
      onAggiungiAcqua={aggiungiAcqua}
    />
  );

  // nuova struttura (5 dic 2026): Oggi uguale al prototipo approvato dall'utente. Il fumetto di Jarvis, la riga del prossimo traguardo,
  // il riquadro vermiglio del prossimo impegno (la sera: il primo di domani), "Da fare oggi" con i cerchi da spuntare, "La tua giornata"
  // (gli orari su una linea; un tocco apre la giornata intera e il calendario) e i tre numeri del corpo. Data e meteo in fondo, sottili.
  if (haFunzione("struttura2")) {
    const tr = ok && traguardi?.length ? traguardi[0] : null;
    const sera = f === "notte" && domani;
    const tappe = ok ? tappeDelGiorno(eventiOggi, Date.now()) : [];
    const apriGiornata = () => onApriGiornata?.();
    return (
      <>
        {parte !== "agenda" && (<>
        <header className="home-testa home-testa-sola">
          <div className="jv-dice"><FacciaJarvis /><h1 className="home-frase jv-fumetto">{ok ? frase : "\u00a0"}</h1></div>
        </header>
        {giro.length >= 2 && (
          <section className="giro" aria-label="Il giro di stamattina">
            <h2 className="giro-titolo">Stamattina</h2>
            <ul className="giro-lista">
              {giro.map((r) => <li key={r.chiave}><span aria-hidden="true">{r.icona}</span><span>{r.testo}</span></li>)}
            </ul>
            <button type="button" className="giro-ok" onClick={chiudiGiro}>Ho visto</button>
          </section>
        )}
        {iniziativa}
        </>)}
        {parte !== "fumetto" && (<>
        <div className="oggi2">
          {tr && (
            <button type="button" className="oggi2-gruppo oggi2-riga" onClick={() => (tr.tipo === "esame" && haFunzione("universita") ? onChangeScreen?.("universita") : apriGiornata())}>
              <span className="oggi2-riga-testo">{rigaTraguardo({ ...tr, titolo: titoloBreve(tr.titolo) })}</span><Chevron />
            </button>
          )}
          <button type="button" className="oggi2-arancione" onClick={apriGiornata}>
            {!ok ? <span className="oggi2-ora">…</span> : sera ? (
              <><span className="oggi2-etichetta">Domani</span><span className="oggi2-ora">{domani.ora}</span><span className="oggi2-titolo">{titoloBreve(domani.titolo)}</span></>
            ) : prossimo ? (
              prossimo.allDay ? (
                <><span className="oggi2-etichetta">Prossimo impegno · tutto il giorno</span><span className="oggi2-ora oggi2-ora-testo">{titoloBreve(prossimo.title)}</span><span className="oggi2-titolo">{(formatLocal(prossimo.start) || "").split(",")[0]}</span></>
              ) : (
                <><span className="oggi2-etichetta">Prossimo impegno{impegnoOggi ? "" : ` · ${fra(prossimo.start)}`}</span><span className="oggi2-ora">{soloOra(prossimo.start)}</span><span className="oggi2-titolo">{titoloBreve(prossimo.title)}</span></>
              )
            ) : (
              <><span className="oggi2-etichetta">Prossimo impegno</span><span className="oggi2-ora oggi2-ora-testo">Libero</span><span className="oggi2-titolo">Nessun impegno in arrivo</span></>
            )}
          </button>

          <h2 className="oggi2-sezione">Da fare oggi</h2>
          <div className="oggi2-gruppo">
            {!ok ? <div className="oggi2-voce"><span className="oggi2-voce-testo">…</span></div> : daFare.length === 0 ? (
              <div className="oggi2-voce"><span className="oggi2-voce-testo oggi2-vuoto">Niente da fare: bene così.</span></div>
            ) : daFare.slice(0, 3).map((t) => (
              <div key={t.id} className="oggi2-voce">
                <button type="button" className="oggi2-cerchio" onClick={() => spunta(t)} aria-label={`Segna fatto: ${t.title}`}><IconCheck /></button>
                <span className={`oggi2-voce-testo${t.fascia === "in-ritardo" ? " oggi2-ritardo" : ""}`}>{t.title}</span>
              </div>
            ))}
            <button type="button" className="oggi2-voce oggi2-tutti" onClick={() => onChangeScreen?.("crm")}>
              <span className="oggi2-voce-testo">{ok && daFare.length > 3 ? `Mostra tutti (${daFare.length})` : "Mostra tutti"}</span><Chevron />
            </button>
          </div>

          <button type="button" className="oggi2-gruppo oggi2-giornata" onClick={apriGiornata}>
            <span className="oggi2-giornata-testa"><span className="oggi2-sezione">La tua giornata</span><Chevron /></span>
            {tappe.length ? (
              <span className="oggi2-binario">
                {tappe.map(({ evento, adesso }) => (
                  <span key={evento.start + evento.title} className={`oggi2-tappa${adesso ? " adesso" : ""}`}><span className="oggi2-tappa-ora">{soloOra(evento.start)}</span><i aria-hidden="true" /></span>
                ))}
              </span>
            ) : <span className="oggi2-giornata-vuota">{ok ? "Nessun impegno con un orario oggi" : "…"}</span>}
          </button>

          <button type="button" className="oggi2-gruppo oggi2-numeri" onClick={() => onChangeScreen?.("corpo")} aria-label="Corpo oggi: calorie, acqua e sonno">
            <span className={`oggi2-numero${privato ? " rq-sfocato" : ""}`}><b className="privacy-sensitive">{ok ? `${Number(sum?.kcal || 0).toLocaleString("it-IT")} kcal` : "…"}</b><small>Calorie</small></span>
            <span className={`oggi2-numero${privato ? " rq-sfocato" : ""}`}><b className="privacy-sensitive">{acqua ? acqua.valore : "—"}</b><small>Bicchieri d&apos;acqua</small></span>
            <span className={`oggi2-numero${privato ? " rq-sfocato" : ""}`}><b className="privacy-sensitive">{oreSonno(sonno)}</b><small>Sonno</small></span>
            <Chevron />
          </button>
        </div>
        {sotto}
        </>)}
      </>
    );
  }

  return (
    <>
      {/* sul computer di Jarvis la testata è una sola cosa (6 dic 2026, "non mi piace quella sezione in alto"): il saluto e sotto data e meteo.
          Niente frase che ripete i numeri dei riquadri. */}
      {pcJarvis() ? (
        <header className="pc-saluto">
          <div>
            <h1>{fase ? SALUTO[fase] : "Ciao"}{nome ? `, ${nome}` : ""}</h1>
            <p><span>{data}</span></p>
          </div>
          {/* (7 dic) il meteo torna nell'angolo in alto a destra, com'era prima */}
          {meteo && (
            <div className="home-meteo" role="group" aria-label={`Meteo: ${meteo.temp} gradi, ${meteo.label}, minima ${meteo.min}, massima ${meteo.max}`}>
              <span className="home-meteo-icona" aria-hidden="true">{meteo.icon}</span>
              <b>{meteo.temp}°</b>
              <span className="home-meteo-label">{meteo.label}</span>
              <span className="home-meteo-range">{meteo.min}° / {meteo.max}°</span>
            </div>
          )}
        </header>
      ) : (
      <header className="home-testa">
        <div className="home-testa-testo">
          <h1 className="home-frase">{ok ? frase : " "}</h1>
          <p className="home-sub">{nome ? `${nome} · ` : ""}{data}{ok && fase ? ` · ${NOME_FASE[fase]}` : ""}</p>
          {/* (6 dic 2026) il focus e la serie dei giorni non ci sono più nella testata di Oggi, come sul telefono (richiesta dell'utente) */}
        </div>
        {meteo && (
          <div className="home-meteo" role="group" aria-label={`Meteo: ${meteo.temp} gradi, ${meteo.label}`}>
            <span className="home-meteo-icona" aria-hidden="true">{meteo.icon}</span>
            <b>{meteo.temp}°</b>
            <span className="home-meteo-label">{meteo.label}</span>
            <span className="home-meteo-range">{meteo.min}° / {meteo.max}°</span>
          </div>
        )}
      </header>
      )}

      {giro.length >= 2 && (
        <section className="giro" aria-label="Il giro di stamattina">
          <h2 className="giro-titolo">Stamattina</h2>
          <ul className="giro-lista">
            {giro.map((r) => <li key={r.chiave}><span aria-hidden="true">{r.icona}</span><span>{r.testo}</span></li>)}
          </ul>
          <button type="button" className="giro-ok" onClick={chiudiGiro}>Ho visto</button>
        </section>
      )}
      {iniziativa}

      <div className="rq-griglia" data-fase={f}>
        {ordine.map((id, i) => tessere[id]?.(POSTO[i]))}
      </div>
    </>
  );
}

"use client";

import { campionatoFermo, PAUSA_F1, PAUSA_CALCIO } from "@/lib/f1Stagione";
import { useEffect, useRef, useState } from "react";
import { reazioniCasa } from "@/lib/casaReazioni";
import dynamic from "next/dynamic";
import CardNews from "./CardNews";
import HomeRiquadri from "./HomeRiquadri";
import MiniTask from "./MiniTask";
import HomeMercati from "./HomeMercati";

// Schede pesanti o solo-desktop/foglio: caricate a richiesta per alleggerire il primo avvio su iPhone.
const CardCalendario = dynamic(() => import("./CardCalendario"), { ssr: false });
const CardDailyPlanner = dynamic(() => import("./CardDailyPlanner"), { ssr: false });
const CardSport = dynamic(() => import("./CardSport"), { ssr: false });
const CardAbitudini = dynamic(() => import("./CardAbitudini"), { ssr: false });
const CardF1 = dynamic(() => import("./CardF1"), { ssr: false });
const Pc3 = dynamic(() => import("./Pc3"), { ssr: false });
import { useHomeDati } from "@/lib/useHomeDati";
import { getCurrentHour, getTodayKey } from "@/lib/date";
import { faseDelGiorno, prossimoPastoDaFare } from "@/lib/homeFase";
import { weekdayKeyFromDateKey } from "@/lib/dietPlan";
import { vaiAlCibo } from "@/lib/vaiAlCibo";
import { vitaCasa } from "@/lib/casaVita";
import { cachedFetch } from "@/lib/fetchCache";

// La casa si scarica a parte (disegno e movimento pesano): intanto un segnaposto della stessa misura, senza salti di pagina.
const CasaPixel = dynamic(() => import("./CasaPixel"), { ssr: false, loading: () => <div className="casa casa-attesa" aria-hidden="true" /> });
import { readHiddenCards } from "@/lib/hiddenCards";
import { APP, haFunzione, mostraCalcio, pcJarvis } from "@/lib/app";
import { BOT_MAC_PREDEFINITI, stanzaPerBot } from "@/lib/mausbotPonte";
import { ROOMS } from "@/lib/casaPixel";
import { useTelefono } from "@/lib/useTelefono";
import { useBodyScrollLock } from "@/lib/useBodyScrollLock";
import TitoloGrande from "./TitoloGrande";
import { useIsMobile } from "@/lib/useIsMobile";
import { useWeather } from "@/lib/useWeather";
import { IconRepeat, IconTrophy, IconFlag } from "./icons";
import { anteprimaPartita, anteprimaGara, anteprimaAbitudini } from "@/lib/anteprime";

// La Home, rifatta da capo (6 nov 2026): in cima quattro riquadri grandi (impegno, task, studio, corpo),
// al centro la casa pixel con i personaggini che vivono (si tocca una stanza per parlare con quell'agente),
// sotto le schede del giorno (il saluto, il focus, la striscia e l'acqua stanno ora in cima, nei riquadri). Niente più anello 3D né capitoli a tutta altezza: la casa è
// la scena, e pesa molto meno (il pacchetto three.js non si scarica più qui).
export default function ScreenHome({ active, onOpenTask, onChangeScreen }) {
  // Sport/F1 nascoste per un periodo (vedi lib/hiddenCards.js, gestite da Impostazioni), rilette al cambio.
  const [hiddenCards, setHiddenCards] = useState([]);
  useEffect(() => {
    setHiddenCards(readHiddenCards());
    function onChange() { setHiddenCards(readHiddenCards()); }
    window.addEventListener("jarvis:hidden-cards", onChange);
    return () => window.removeEventListener("jarvis:hidden-cards", onChange);
  }, []);

  const tel = useTelefono();
  // sul telefono le ultime tre schede (Abitudini, Sport, F1) sono tre tasti: se ne apre una alla volta, e si monta solo allora
  const [aperta, setAperta] = useState(null);
  useBodyScrollLock(!!((tel || haFunzione("struttura2")) && aperta));
  const dati = useHomeDati(active);
  // sulle stanze, un'etichetta con il numero che conta (solo dove non c'è privacy da proteggere)
  const badge = {};
  if (dati.ok) {
    if (dati.daFare.length) badge.pianificatore = `${dati.daFare.length} da fare`;
    if (dati.carte) badge.universita = `${dati.carte} carte`;
    if (dati.sum?.habitsTotal) badge.salute = `${dati.sum.habitsDone}/${dati.sum.habitsTotal}`;
    // la cucina dice qual è il prossimo pasto della dieta ancora da segnare (stessa regola della Home e del Cibo)
    const pasto = prossimoPastoDaFare(faseDelGiorno(getCurrentHour()), { dieta: dati.dieta, gym: dati.gym, giornoSettimana: weekdayKeyFromDateKey(getTodayKey()), pasti: dati.pasti });
    if (pasto) badge.cucina = pasto.nome;   // sulla cucina "Pranzo" basta: significa che è il pasto in programma
  }
  // La casa festeggia quello che fai: task chiuso, pasto segnato, abitudine fatta (un attimo di "festa" del personaggio giusto).
  const [festa, setFesta] = useState({});
  const fotoRef = useRef(null);
  const taskFatti = dati.taskFatti, nPasti = (dati.pasti || []).length, abitFatte = dati.sum?.habitsDone || 0, nAllenam = dati.sum?.workoutsCount || 0;
  const festaTimer = useRef(null);
  useEffect(() => {
    // senza i dati dei pasti e della giornata (una lettura mancata) non si confronta niente: tornare a leggerli non è "aver fatto qualcosa"
    if (!dati.ok || dati.pasti == null || !dati.sum) return;
    const adesso = { taskFatti, pasti: nPasti, abitudiniFatte: abitFatte, allenamenti: nAllenam };
    const chi = reazioniCasa(fotoRef.current, adesso);
    fotoRef.current = adesso;
    if (!chi.length) return;
    setFesta(Object.fromEntries(chi.map((id) => [id, "done"])));
    clearTimeout(festaTimer.current);   // un timer solo: una festa nuova prolunga la vecchia, mai la lascia a metà
    festaTimer.current = setTimeout(() => setFesta({}), 1600);
  }, [dati.ok, dati.pasti, dati.sum, taskFatti, nPasti, abitFatte, nAllenam]);
  useEffect(() => () => clearTimeout(festaTimer.current), []);
  // toccare la cucina apre il Cibo
  const apriCibo = () => vaiAlCibo(onChangeScreen);

  // La casa vive dei tuoi dati (dic 2026, lib/casaVita.js): sport e persone si leggono dalla cache condivisa (la scheda Sport
  // legge già /api/sport), una volta all'apertura della Home e poi ogni 30 minuti; il resto viene da useHomeDati.
  const calcio = mostraCalcio();
  const [extraCasa, setExtraCasa] = useState({ sport: null, persone: [] });
  const [macInfo, setMacInfo] = useState(null);
  useEffect(() => {
    if (!active) return undefined;
    const leggi = () => Promise.all([calcio ? cachedFetch("/api/sport", { ttlMs: 10 * 60000 }).catch(() => null) : null, cachedFetch("/api/people", { ttlMs: 30 * 60000 }).catch(() => [])])
      .then(([sport, people]) => setExtraCasa({ sport, persone: (Array.isArray(people) ? people : people?.people || []).map((p) => p?.name).filter(Boolean) }));
    // Piccolo ritardo (120 ms): lascia passare prima i dati critici della Home ed evita
    // chiamate inutili quando si apre l'app direttamente su un'altra schermata (?screen=...).
    const t = setTimeout(leggi, 120);
    const id = setInterval(leggi, 30 * 60000);
    return () => { clearTimeout(t); clearInterval(id); };
  }, [active, calcio]);
  useEffect(() => {
    if (!active || APP.id !== "jarvis") return undefined;
    let alive = true;
    const leggiMac = () => {
      if (document.hidden) return;
      cachedFetch("/api/mausbot", { ttlMs: 50000 }).then((d) => { if (alive && d) setMacInfo(d); }).catch(() => {});
    };
    const suVisibile = () => { if (!document.hidden) leggiMac(); };
    const t = setTimeout(leggiMac, 120);
    const id = setInterval(leggiMac, 60000);
    document.addEventListener("visibilitychange", suVisibile);
    return () => { alive = false; clearTimeout(t); clearInterval(id); document.removeEventListener("visibilitychange", suVisibile); };
  }, [active]);
  const vita = dati.ok ? vitaCasa({ tasks: dati.task, esami: dati.uni?.exams || [], eventi: dati.eventi, persone: extraCasa.persone, sport: extraCasa.sport, oggi: getTodayKey() }) : null;

  // (6 dic 2026) la foto e la musica della casa sono state tolte su richiesta dell'utente
  const casaCanvas = useRef(null);

  // Reazione in diretta di Casa Pixel quando Jarvis pensa, parla o ascolta dal vivo
  const [voceCasa, setVoceCasa] = useState(null); // { stato: "pensa"|"parla"|"ascolta", stanza } | null
  useEffect(() => {
    function onVoceStato(e) {
      const d = e?.detail;
      if (!d || typeof d !== "object") return;
      const st = d.stato;
      const rawStanza = typeof d.agenteId === "string" && ROOMS[d.agenteId] ? d.agenteId : "generale";
      if (st === "pensa" || st === "parla" || st === "ascolta") {
        setVoceCasa({ stato: st, stanza: rawStanza });
      } else {
        setVoceCasa((prev) => {
          if (prev && (prev.stato === "parla" || prev.stato === "pensa")) {
            setFesta((f) => ({ ...f, [prev.stanza]: "done" }));
            clearTimeout(festaTimer.current);
            festaTimer.current = setTimeout(() => setFesta({}), 1200);
          }
          return null;
        });
      }
    }
    function onOrbSpeaking(e) {
      if (e?.detail) {
        setVoceCasa((prev) => prev || { stato: "parla", stanza: "generale" });
      } else {
        setVoceCasa((prev) => (prev?.stato === "parla" ? null : prev));
      }
    }
    window.addEventListener("jarvis:voce-stato", onVoceStato);
    window.addEventListener("jarvis:orb-speaking", onOrbSpeaking);
    return () => {
      window.removeEventListener("jarvis:voce-stato", onVoceStato);
      window.removeEventListener("jarvis:orb-speaking", onOrbSpeaking);
    };
  }, []);

  // Toccare una stanza apre la Modalità Jarvis già rivolta a quell'agente; toccare un bot Mac apre su quel bot.
  const apriConAgente = (id) => window.dispatchEvent(new CustomEvent("jarvis:open-mode", { detail: { agente: id || null } }));
  const apriConBotMac = (nome) => window.dispatchEvent(new CustomEvent("jarvis:open-mode", { detail: { macBot: nome } }));
  const statoCasa = {
    ...festa,
    ...(macInfo?.occupato ? { [stanzaPerBot(macInfo.occupato)]: "work" } : {}),
    ...(voceCasa ? { [voceCasa.stanza]: "work" } : {}),
  };
  const bollaVoce = voceCasa
    ? {
        [voceCasa.stanza]:
          voceCasa.stato === "pensa"
            ? "Sto pensando…"
            : voceCasa.stato === "parla"
            ? "Sto parlando…"
            : "Ti ascolto…",
      }
    : {};
  const bolleCasa = {
    ...(macInfo?.occupato ? { [stanzaPerBot(macInfo.occupato)]: `${macInfo.occupato} sul Mac…` } : {}),
    ...bollaVoce,
  };
  const botMacCasa = APP.id === "jarvis" ? (macInfo?.bots?.length ? macInfo.bots : BOT_MAC_PREDEFINITI) : [];

  const casaPixel = (
        <div className="home-casa">
          <div className="jm-stage casa home-casa-scena">
            <CasaPixel
              paused={!active}
              agentState={statoCasa}
              bubbles={bolleCasa}
              onPick={apriConAgente}
              badges={badge}
              azioniLuoghi={{ cucina: { label: "Apri il Cibo", onClick: apriCibo } }}
              vita={vita}
              canvasRefEsterno={casaCanvas}
              macBots={botMacCasa}
              macStatus={APP.id === "jarvis" ? macInfo : null}
              onPickMacBot={APP.id === "jarvis" ? apriConBotMac : null}
            />
          </div>
        </div>
  );

  // nuova struttura (5 dic 2026): Oggi uguale al prototipo. La casa, poi la cima della Home (HomeRiquadri: fumetto, prossimo impegno,
  // da fare, la tua giornata, i numeri del corpo) e tre tasti per Abitudini, Sport e F1. La giornata intera e il calendario non stanno
  // più sulla pagina: si aprono in un foglio toccando "La tua giornata" (o Calendario nel profilo). Le notizie stanno in News, nel profilo.
  const s2 = haFunzione("struttura2");
  useEffect(() => {
    if (!s2) return undefined;
    const apri = () => setAperta("giornata");
    window.addEventListener("jarvis:apri-giornata", apri);
    return () => window.removeEventListener("jarvis:apri-giornata", apri);
  }, [s2]);
  // (6 dic 2026, "sposta il meteo da un'altra parte") data e meteo in una riga sottile sotto il titolo di Oggi, non più in fondo.
  // useWeather legge da Open-Meteo con la sua cache di mezz'ora: chiamarlo anche qui non costa niente.
  const meteo = useWeather(s2 ? dati.citta : null);
  const mobile = useIsMobile();
  const pc3 = s2 && mobile === false;   // il computer: l'agenda a sinistra, la casa a destra (components/Pc3.js)
  // la F1 per la riga in Oggi: /api/f1, già in memoria se la scheda F1 l'ha letto, solo con la Home aperta
  const [f1, setF1] = useState(null);
  const f1Voluta = haFunzione("f1") && !hiddenCards.includes("f1");
  useEffect(() => {
    if (!active || !f1Voluta) return undefined;
    const t = setTimeout(() => {
      cachedFetch("/api/f1", { ttlMs: 30 * 60000 }).then((d) => setF1(d || null)).catch(() => {});
    }, 120);
    return () => clearTimeout(t);
  }, [active, f1Voluta]);
  // a campionato fermo il riquadro sparisce e torna da solo un mese prima che ricominci (lib/f1Stagione.js)
  const conF1 = f1Voluta && !campionatoFermo(f1, getTodayKey(), PAUSA_F1);
  const conSport = calcio && !hiddenCards.includes("sport") && !campionatoFermo(extraCasa.sport, getTodayKey(), PAUSA_CALCIO);
  if (s2) {
    // Abitudini, Sport, F1 (6 dic 2026, rifatte su richiesta dell'utente): righe come quelle di Corpo, con l'iconcina colorata e a destra
    // il dato che conta (abitudini fatte oggi, la prossima partita, il prossimo Gran Premio). Un tocco apre la scheda intera in un foglio.
    const oggiK = getTodayKey();
    const altre = [
      { id: "abitudini", nome: "Abitudini", Icon: IconRepeat, colore: "#248a3d", info: dati.ok ? anteprimaAbitudini(dati.sum?.habitsDone || 0, dati.sum?.habitsTotal || 0) : "" },
      conSport && { id: "sport", nome: "Sport", Icon: IconTrophy, colore: "#3b6fd6", info: anteprimaPartita(extraCasa.sport?.next, oggiK) },
      conF1 && { id: "f1", nome: "F1", Icon: IconFlag, colore: "#d70015", info: anteprimaGara(f1?.next, oggiK) },
    ].filter(Boolean);
    return (
      <section id="screen-home" className={`screen${active ? " active" : ""}`}>
        <TitoloGrande>Oggi</TitoloGrande>
        <Pc3 attivo={pc3} indice={pc3 && (
          <HomeRiquadri active={active} dati={dati} onChangeScreen={onChangeScreen} onApriGiornata={() => setAperta("giornata")} parte="agenda" sotto={(
          <div className="corpo-righe oggi2-altre" role="list" aria-label="Altre schede">
            {altre.map((r) => (
              <button key={r.id} type="button" role="listitem" className="corpo-riga" onClick={() => setAperta(r.id)}>
                <span className="corpo-riga-icona" style={{ background: r.colore }} aria-hidden="true"><r.Icon /></span>
                <span className="corpo-riga-testo"><b>{r.nome}</b></span>
                {r.info && <span className="oggi2-altre-info">{r.info}</span>}
                <span className="corpo-riga-freccia" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        )} />
        )}>
        <p className="oggi2-data">
          <span>{new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" }).format(new Date())}</span>
          {meteo && <span className="oggi2-data-meteo" aria-label={`Meteo: ${meteo.temp} gradi, ${meteo.label}, minima ${meteo.min}, massima ${meteo.max}`}><span aria-hidden="true">{meteo.icon}</span> {meteo.temp}° {meteo.label} · {meteo.min}°/{meteo.max}°</span>}
        </p>
        {casaPixel}
        <HomeRiquadri active={active} dati={dati} onChangeScreen={onChangeScreen} onApriGiornata={() => setAperta("giornata")} parte={pc3 ? "fumetto" : "tutto"} sotto={!pc3 && (
          <div className="corpo-righe oggi2-altre" role="list" aria-label="Altre schede">
            {altre.map((r) => (
              <button key={r.id} type="button" role="listitem" className="corpo-riga" onClick={() => setAperta(r.id)}>
                <span className="corpo-riga-icona" style={{ background: r.colore }} aria-hidden="true"><r.Icon /></span>
                <span className="corpo-riga-testo"><b>{r.nome}</b></span>
                {r.info && <span className="oggi2-altre-info">{r.info}</span>}
                <span className="corpo-riga-freccia" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        )} />
        {/* (7 dic 2026) le notizie in fondo a Oggi, sul telefono: tre titoli e "tutte" (feed dei giornali, nessuna AI) */}
        {!pc3 && haFunzione("news") && !hiddenCards.includes("news") && <div className="oggi2-news"><CardNews active={active} compatta onApri={() => onChangeScreen?.("news")} /></div>}
        </Pc3>
        {aperta && (
          <div className="home-foglio" role="dialog" aria-modal="true" aria-label={aperta === "giornata" ? "La tua giornata" : aperta} onClick={() => setAperta(null)}>
            <div className="home-foglio-corpo" onClick={(e) => e.stopPropagation()}>
              <button type="button" className="home-foglio-chiudi" onClick={() => setAperta(null)} aria-label="Chiudi">✕</button>
              {aperta === "giornata" && <><CardCalendario active={active} /><CardDailyPlanner active={active} onOpenTask={onOpenTask} /></>}
              {aperta === "abitudini" && <CardAbitudini active={active} />}
              {aperta === "sport" && <CardSport active={active} />}
              {aperta === "f1" && <CardF1 active={active} />}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section id="screen-home" className={`screen${active ? " active" : ""}`}>
      {!pcJarvis() && <TitoloGrande>Oggi</TitoloGrande>}
      {/* nuova struttura (5 dic 2026): la casa apre Oggi, subito sotto il titolo */}
      {haFunzione("struttura2") && casaPixel}
      {haFunzione("miniTask") && <MiniTask />}
      <HomeRiquadri active={active} dati={dati} onChangeScreen={onChangeScreen} />
      {haFunzione("mercatiHome") && <HomeMercati active={active} onChangeScreen={onChangeScreen} />}

      {!haFunzione("struttura2") && casaPixel}

      <div className="grid home-sotto">
        <CardDailyPlanner active={active} onOpenTask={onOpenTask} />
        <CardCalendario active={active} />
        {tel ? (
          <div className="home-tasti-schede">
            <div className="home-tasti-riga" role="group" aria-label="Altre schede">
              {[["abitudini", "Abitudini"], ["sport", "Sport"], ["f1", "F1"]].filter(([id]) => (id === "sport" ? conSport : id === "f1" ? conF1 : true)).map(([id, nome]) => (
                <button key={id} type="button" className="home-tasto-scheda" onClick={() => setAperta(id)}>{nome}<span aria-hidden="true"> ›</span></button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <CardAbitudini active={active} />
            {conSport && <CardSport active={active} />}
            {conF1 && <CardF1 active={active} />}
          </>
        )}
      </div>
      {tel && aperta && (
        <div className="home-foglio" role="dialog" aria-modal="true" aria-label={aperta} onClick={() => setAperta(null)}>
          <div className="home-foglio-corpo" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="home-foglio-chiudi" onClick={() => setAperta(null)} aria-label="Chiudi">✕</button>
            {aperta === "abitudini" && <CardAbitudini active={active} />}
            {aperta === "sport" && <CardSport active={active} />}
            {aperta === "f1" && <CardF1 active={active} />}
          </div>
        </div>
      )}
    </section>
  );
}

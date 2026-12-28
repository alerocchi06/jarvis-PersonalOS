"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import SceltaInteressi from "@/components/SceltaInteressi";
import TopBar, { SCREENS, vociBarraPc } from "@/components/TopBar";
import { azioneTasto } from "@/lib/scorciatoie";
import JarvisHome from "@/components/ScreenHome";
import Profilo2Home from "@/components/profilo2/ScreenHomeProfilo2";
import { APP, haFunzione, impostaInteressiVisibili, impostaPcVecchio } from "@/lib/app";
import { bloccaTocchi, installaGuardiaTocchi } from "@/lib/toccoFantasma";
import { installaScrittureInFila } from "@/lib/scrittureInFila";

// Ogni app ha la sua Home: Jarvis quella nuova (frase e riquadri), Profilo2 la sua con l'anello rosa (components/profilo2/).
// scelta alla BUILD (process.env.NEXT_PUBLIC_APP è scritto nel codice da next.config.mjs): la Home dell'altra app resta fuori
// dal codice scaricato, invece di viaggiare per niente a ogni apertura
const ScreenHome = process.env.NEXT_PUBLIC_APP === "profilo2" ? Profilo2Home : JarvisHome;   // Profilo3 ha la stessa Home di Jarvis (dal 20 nov 2026), con le sue funzioni
import CaptureBar from "@/components/CaptureBar";
import PullToRefresh from "@/components/PullToRefresh";
import OfflineBanner from "@/components/OfflineBanner";
import OfflinePrecarica from "@/components/OfflinePrecarica";
import NetworkErrorBanner from "@/components/NetworkErrorBanner";
import UsageQuotaBanner from "@/components/UsageQuotaBanner";
import AvvisoNonSalvato from "@/components/AvvisoNonSalvato";
import PendingBookingBanner from "@/components/PendingBookingBanner";
import QuickActionPrompt from "@/components/QuickActionPrompt";
import { APP_READY_EVENT, notifyCapture } from "@/lib/useAutoRefresh";
import { useKeyboardInset } from "@/lib/useKeyboardInset";
import { clearStaleBuildReloadFlag } from "@/lib/staleBuild";

// Home è l'unica schermata che serve subito (è quella con cui si apre
// sempre l'app) — le altre quattro restano montate insieme a lei per lo
// scroll condiviso (vedi il commento sotto), ma non c'è motivo che il
// loro codice arrivi nello stesso pacchetto scaricato prima del primo
// disegno. Stesso trattamento già in uso per l'anello 3D in JarvisOrb:
// un pezzo a parte, scaricato in parallelo invece di allungare il
// caricamento iniziale di Home per tutti.
const ScreenCRM = dynamic(() => import("@/components/ScreenCRM"), { ssr: false });
const ScreenUniversita = dynamic(() => import("@/components/ScreenUniversita"), { ssr: false });
const ScreenFinanze = dynamic(() => import("@/components/ScreenFinanze"), { ssr: false });
const ScreenCorpo = dynamic(() => import("@/components/ScreenCorpo"), { ssr: false });
const ScreenAltro = dynamic(() => import("@/components/ScreenAltro"), { ssr: false });
const ScreenCibo = dynamic(() => import("@/components/ScreenCibo"), { ssr: false });
const ScreenReview = dynamic(() => import("@/components/ScreenReview"), { ssr: false });
const ScreenSettings = dynamic(() => import("@/components/ScreenSettings"), { ssr: false });
const ScreenIncarichi = dynamic(() => import("@/components/ScreenIncarichi"), { ssr: false });
const ScreenNews = dynamic(() => import("@/components/ScreenNews"), { ssr: false });
const ScreenNotifiche = dynamic(() => import("@/components/ScreenNotifiche"), { ssr: false });
const ScreenAgenti = dynamic(() => import("@/components/ScreenAgenti"), { ssr: false });
const JarvisMode = dynamic(() => import("@/components/JarvisMode"), { ssr: false });

// Un nudge di scroll finto: 1px avanti e subito indietro. Non sposta
// niente di visibile, ma è un vero cambiamento di scroll — a differenza
// di scrollTo(0,0) quando si è già in cima — e su WebKit basta a
// forzare un ridisegno quando il browser ha smesso di disegnare
// (schermata appena resa visibile, finestra appena tornata in primo
// piano). Niente transform: cambierebbe il blocco di contenimento della
// barra di cattura e della tabbar, entrambe position:fixed.
function forceRepaint() {
  const y = window.scrollY;
  window.scrollTo(0, y + 1);
  window.scrollTo(0, y);
}

export default function Home() {
  useKeyboardInset();
  // Apertura riuscita: il prossimo aggiornamento potrà ricaricare di nuovo
  // (vedi app/error.js e lib/staleBuild.js).
  useEffect(clearStaleBuildReloadFlag, []);
  // Si parte sempre dalla Home (dic 2026, vedi più sotto il ritorno dopo una
  // lunga pausa). Mai leggere localStorage dentro questo useState: il primo
  // render del client deve uguagliare l'HTML del server (errore 418).
  const [activeScreen, setActiveScreen] = useState("home");
  // La Modalità Jarvis (schermo intero): si apre dal pulsante in alto, da ⌘J o da un evento.
  // (6 dic 2026) sul computer la nuova struttura è spenta (lib/app.js, impostaPcVecchio): si decide dopo il primo disegno e, se si passa da
  // una larghezza all'altra (finestra ridimensionata, tablet girato), si ridisegna tutto con l'epoca nuova
  const [interessi, setInteressi] = useState(null);
  const applicaInteressi = useCallback((scelte) => {
    impostaInteressiVisibili(scelte);
    setInteressi(scelte);
    if (!scelte.universita) setActiveScreen(s => s === "universita" ? "home" : s);
  }, []);
  const [epoca, setEpoca] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 901px)");
    impostaPcVecchio(mq.matches);
    if (mq.matches) { setEpoca((e) => e + 1); setActiveScreen((a) => (a === "cibo" ? "corpo" : a)); }   // sul computer il Cibo sta dentro Corpo, come prima
    const on = (e) => { impostaPcVecchio(e.matches); setEpoca((n) => n + 1); setActiveScreen((a) => (e.matches && a === "cibo" ? "corpo" : a)); };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const [jarvisModeOpen, setJarvisModeOpen] = useState(false);
  const [jarvisAgente, setJarvisAgente] = useState(null);
  const [jarvisMacBot, setJarvisMacBot] = useState(null);
  const [jarvisLato, setJarvisLato] = useState(false);   // sul computer, toccando una stanza l'agente si apre in un pannello a destra (JarvisMode lato)   // l'agente su cui apre la Modalità Jarvis (toccando una stanza della Home)
  useEffect(() => {
    const open = (e) => {
      const agente = typeof e?.detail?.agente === "string" ? e.detail.agente : null;
      const macBot = typeof e?.detail?.macBot === "string" ? e.detail.macBot : null;
      setJarvisAgente(agente);
      setJarvisMacBot(macBot);
      setJarvisLato(Boolean(agente || macBot) && window.matchMedia("(min-width: 901px)").matches);
      setJarvisModeOpen(true);
    };
    window.addEventListener("jarvis:open-mode", open);
    return () => window.removeEventListener("jarvis:open-mode", open);
  }, []);
  // (6 dic 2026) "vai a una schermata" da qualunque parte (Modalità Jarvis, Uni, le due metà di Vita): detail = id della schermata
  useEffect(() => {
    const vai = (e) => {
      if (typeof e.detail !== "string") return;
      const dest = e.detail === "cibo" && !haFunzione("struttura2") ? "corpo" : e.detail;
      const s = SCREENS.find((x) => x.id === dest);
      if (s && (!s.funzione || haFunzione(s.funzione))) activateScreen(dest);
    };
    window.addEventListener("jarvis:vai", vai);
    return () => window.removeEventListener("jarvis:vai", vai);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [focusTaskId, setFocusTaskId] = useState(null);
  const [focusPerson, setFocusPerson] = useState(null);
  const [quickAction, setQuickAction] = useState(null);

  // Le altre 4 schermate restavano montate fin dal primo istante insieme a
  // Home (solo il loro CODICE arrivava a parte, vedi dynamic() sopra) —
  // montare vuol dire eseguire davvero tutti i loro hook ed effetti, con
  // tutte le chiamate dati che portano, proprio nei secondi più critici in
  // cui Home aspetta le SUE. Verificato con uno screen recording: la
  // struttura della Home compare in ~4s (bene) ma i dati veri impiegano
  // altri 5-9s anche a funzioni già calde — troppo per una manciata di
  // fetch deduplicate, il sospetto è il lavoro di montaggio delle altre 4
  // schermate a competere per lo stesso thread. Ora Home sola all'inizio;
  // le altre entrano nell'insieme "montate" solo quando servono davvero
  // (cambio schermata) o, per restare pronte al primo tocco come prima,
  // quando il thread è libero (vedi l'effetto più sotto) — mai più prima
  // che Home abbia vinto la sua corsa.
  const [mountedScreens, setMountedScreens] = useState(() => new Set(["home"]));

  // A freddo (icona da telefono, app terminata) lo scheletro della Home
  // resta a vista per diversi secondi con segnaposto che sembrano dati
  // veri sbagliati ("Striscia di 0 giorni" quando in realtà sono 4, l'ora
  // "- -:- -") — una schermata d'apertura sopra a tutto, finché il
  // profilo vero non arriva (CardWelcome lancia APP_READY_EVENT la prima
  // volta), rende onesta l'attesa invece di mostrare quel segnaposto.
  // Non riduce il tempo di caricamento vero, lo nasconde soltanto — il
  // timeout di sicurezza sotto assicura che non resti bloccata per
  // sempre se qualcosa va storto.
  //
  // Obbligatoria, non solo per i caricamenti lenti: su una rete veloce
  // (o con il Service Worker già caldo) i dati arrivano così in fretta
  // che sparirebbe nello stesso fotogramma in cui appare, illeggibile —
  // appReady aspetta sia i dati veri SIA questo tempo minimo, quale dei
  // due arrivi per ultimo.
  // Era 900: un secondo scarso aggiunto a OGNI apertura. 600 basta a
  // leggerla senza lampeggiare e l'app arriva prima.
  const MIN_SPLASH_MS = 350;
  // La schermata d'apertura esiste per coprire i segnaposto della Home
  // mentre il profilo arriva (vedi APP_READY_EVENT). Se l'app riapre su
  // un'altra schermata, quel profilo non viene nemmeno richiesto (la Home
  // è montata ma non attiva): senza questo, la copertina resterebbe lì
  // fino al timeout di sicurezza, otto secondi di nero.
  const [dataReady, setDataReady] = useState(false);
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);

  // Dic 2026, scelta dell'utente: l'app parte SEMPRE dalla Home. Prima qui si
  // ripristinava l'ultima schermata aperta (localStorage "jarvis:screen");
  // tolto. Restano solo i salti espliciti con ?screen= (ritorno da Google,
  // scorciatoie dell'icona), gestiti più sotto.
  //
  // E se l'app resta in sottofondo a lungo e poi la riapri (sul telefono non
  // si chiude davvero: torna dov'era), dopo TORNA_HOME_MS si riparte dalla
  // Home come a un'apertura nuova; per una pausa breve resti dov'eri.
  useEffect(() => {
    const TORNA_HOME_MS = 15 * 60 * 1000;
    let nascostaDa = null;
    function onVis() {
      if (document.visibilityState === "hidden") { nascostaDa = Date.now(); return; }
      if (nascostaDa !== null && Date.now() - nascostaDa >= TORNA_HOME_MS) setActiveScreen("home");
      nascostaDa = null;
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  const [showSplash, setShowSplash] = useState(true);
  const appReady = dataReady && minTimeElapsed;

  useEffect(() => {
    const id = setTimeout(() => setMinTimeElapsed(true), MIN_SPLASH_MS);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (dataReady) return undefined;
    function handleReady() {
      setDataReady(true);
    }
    window.addEventListener(APP_READY_EVENT, handleReady);
    const timeoutId = setTimeout(handleReady, 8000);
    return () => {
      window.removeEventListener(APP_READY_EVENT, handleReady);
      clearTimeout(timeoutId);
    };
  }, [dataReady]);

  // Resta nel DOM ancora un istante dopo essere diventata invisibile, il
  // tempo della dissolvenza in CSS — toglierla di scatto vorrebbe dire
  // sparire di colpo invece di sfumare.
  useEffect(() => {
    if (!appReady) return undefined;
    const id = setTimeout(() => setShowSplash(false), 500);
    return () => clearTimeout(id);
  }, [appReady]);

  // Il CODICE delle altre schermate (non il loro montaggio, che costava
  // scatti — vedi sotto) si scarica in anticipo, così il primo tocco su
  // Task/Finanze/Review apre subito invece di aspettare un download; i file
  // restano in cache del Service Worker. Non subito, però: import() scarica
  // E ESEGUE il codice (~450 KB), e farlo mentre la Home disegna i suoi dati
  // le rubava rete e processore nel momento peggiore, sui telefoni lenti.
  // Quindi 3 s dopo che la Home è pronta, quando il telefono è libero; mai
  // con il risparmio dati o su rete lentissima (le schermate si scaricano
  // comunque quando le apri). Fase 3, intervento 3.
  useEffect(() => {
    if (!appReady) return undefined;
    const rete = navigator.connection;
    if (rete?.saveData || /(^|-)2g$/.test(rete?.effectiveType || "")) return undefined;
    const run = () => {
      import("@/components/ScreenCRM");
      import("@/components/ScreenUniversita");
      import("@/components/ScreenFinanze");
      import("@/components/ScreenCorpo");
      import("@/components/ScreenReview");
      import("@/components/ScreenSettings");
      import("@/components/ScreenIncarichi");
      import("@/components/ScreenAgenti");
    };
    let idle = null;
    const attesa = setTimeout(() => {
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(run, { timeout: 4000 });
      else run();
    }, 3000);
    return () => { clearTimeout(attesa); if (idle !== null) window.cancelIdleCallback?.(idle); };
  }, [appReady]);

  // La guardia contro il "tocco fantasma" (lib/toccoFantasma.js): una volta sola, per tutta la pagina.
  useEffect(() => installaGuardiaTocchi(), []);
  // ogni salvataggio voluto dall'utente fa rileggere tutte le schede (aggiornamento istantaneo, dic 2026)
  useEffect(() => installaScrittureInFila({ dopoScrittura: notifyCapture }), []);

  function activateScreen(screen) {
    if (screen === "universita" && !haFunzione(screen)) return;
    // un secondo tocco ravvicinato non deve cadere sulla pagina che sta per aprirsi (un articolo di News, un campo…)
    bloccaTocchi();
    setActiveScreen(screen);
    // Impostazioni no: ci si entra per una cosa precisa, non è una
    // schermata dove si "sta".
    if (screen !== "settings") { try { localStorage.setItem("jarvis:screen", screen); } catch {} }
    setMountedScreens((prev) => (prev.has(screen) ? prev : new Set(prev).add(screen)));
  }

  // Un tentativo precedente premontava le altre 4 schermate in background
  // dopo un requestIdleCallback, per tenerle pronte al primo tocco — ma
  // "idle" per il browser non vuol dire "innocuo": montare 4 alberi di
  // componenti insieme resta un blocco di lavoro sincrono unico, e su un
  // telefono già sotto sforzo (segnalato dall'utente: tutto scattoso dopo
  // l'apertura) può bastare a far perdere qualche fotogramma proprio
  // mentre si comincia a usare la Home. Tolto: ora le altre schermate
  // montano solo quando servono davvero (primo tocco sulla scheda), un
  // istante di ritardo lì piuttosto che un rischio di scatto per tutti.

  // Il collegamento a Google riporta qui via redirect del server (non può
  // fare altrimenti, è Google a mandare il browser dove vuole lui) — legge
  // ?screen= una volta sola all'avvio e ripulisce l'URL subito dopo, così
  // un ricaricamento della pagina non ripropone lo stesso salto di schermata.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const screen = params.get("screen");
    const capture = params.get("capture");
    const quick = params.get("quick");
    if (quick) {
      try {
        const parsed = JSON.parse(quick);
        if (parsed && typeof parsed === "object") setQuickAction(parsed);
      } catch {}
    }
    const SCHERMATE_BASE = new Set(["home", "corpo", "cibo", "altro", "crm", "finanze", "review", "settings"]);
    const SCHERMATE_FUNZIONE = new Set(["universita", "incarichi", "news", "notifiche", "agenti"]);
    if (screen && (SCHERMATE_BASE.has(screen) || (SCHERMATE_FUNZIONE.has(screen) && haFunzione(screen)))) {
      const target = screen === "cibo" && !haFunzione("struttura2") ? "corpo" : screen;
      activateScreen(target);
      // La schermata d'apertura aspetta il saluto della Home, che qui non
      // è attiva e non legge niente: senza questo restava su 8 secondi.
      setDataReady(true);
    }
    // ?capture=1 — dalle scorciatoie dell'icona (manifest.js): mette a
    // fuoco la barra di cattura subito, senza dover prima toccare lo
    // schermo. La barra è sempre montata, qualunque schermata sia attiva.
    if (capture) document.getElementById("capture-input")?.focus();
    if (screen || capture || quick) {
      const keep = new URLSearchParams();
      if (params.get("googleAuth")) keep.set("googleAuth", params.get("googleAuth"));
      if (params.get("bank")) keep.set("bank", params.get("bank"));
      window.history.replaceState({}, "", window.location.pathname + (keep.toString() ? `?${keep}` : ""));
    }
  }, []);

  function handleOpenTask(taskId) {
    setFocusTaskId(taskId);
    activateScreen("crm");
  }

  function handleOpenPerson(persona) {
    setFocusPerson({ name: persona, at: Date.now() });
    activateScreen("crm");
  }

  // Le 5 schermate sono tutte nello stesso body, un solo scroll condiviso
  // fra tutte (vedi il commento su html/overflow-x più sotto in
  // globals.css) — senza questo, passare da una scrollata a metà a
  // un'altra ti faceva atterrare a metà anche lì, non in cima. Cambiare
  // schermata deve sempre sentirsi come aprire una pagina nuova.
  useEffect(() => {
    window.scrollTo(0, 0);
    // scrollTo(0,0) da solo non basta: se si è già in cima (il caso più
    // comune, cambiando schermata dall'alto) è un no-op silenzioso, e
    // WebKit a volte non ridisegna la schermata appena resa visibile
    // (display:none → block) finché non arriva un vero scroll o click —
    // resta ferma sul fotogramma di prima (segnalato dall'utente:
    // "congelata" sia al cambio veloce sia al primo caricamento, sempre
    // risolto da un tocco). Un nudge di scroll di un pixel avanti e
    // indietro forza lo stesso ridisegno che farebbe l'utente a mano,
    // anche quando non c'è niente da scrollare davvero.
    forceRepaint();
  }, [activeScreen]);

  // Stessa cura quando la finestra torna visibile dopo essere stata
  // nascosta/occlusa (cambio spazio, altra app sopra, minimizzata) — un
  // altro momento in cui WebKit può aver smesso di disegnare e non
  // riparte da solo (vedi il commento sopra).
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === "visible") forceRepaint();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  // Icona dal Dock dopo Cmd+Q (non una scheda già aperta): un avvio a
  // processo zero, non un cambio di schermata o un ritorno da nascosto —
  // nessuno dei due effetti sopra scatta da solo qui. Stesso meccanismo
  // però (segnalato dall'utente: "niente animazione" all'apertura): il
  // primo fotogramma a volte non arriva mai sullo schermo finché non
  // arriva un tocco vero. Più tentativi ravvicinati invece di uno solo,
  // perché il momento esatto in cui il compositor è pronto a riceverli
  // non è prevedibile.
  useEffect(() => {
    forceRepaint();
    const rafId = requestAnimationFrame(forceRepaint);
    const t1 = setTimeout(forceRepaint, 300);
    const t2 = setTimeout(forceRepaint, 1000);
    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  // La luce calda della Home deve riempire tutta la finestra, non solo la
  // colonna centrale delle schede (vedi il gradiente su body.bg-home in
  // globals.css) — un margine nero ai lati, su uno schermo largo, rompe
  // subito la sensazione di scena unica. body è l'unico elemento che
  // copre davvero tutta la larghezza, a differenza di #grid-container
  // (che ha un max-width).
  useEffect(() => {
    document.body.classList.toggle("bg-home", activeScreen === "home");
  }, [activeScreen]);

  // Sempre "Jarvis" in cima alla scheda del browser, qualunque schermata —
  // con più schede aperte (una per progetto, un'altra per rispondere a un
  // messaggio) non c'è modo di distinguerle a colpo d'occhio. Cambiare
  // schermata deve cambiare anche questo, come farebbe una pagina vera.
  useEffect(() => {
    const labels = { home: "Oggi", corpo: "Corpo", altro: "Altro", crm: "Task", universita: "Università", finanze: "Soldi", review: "Review", settings: "Impostazioni", incarichi: "Incarichi", agenti: "Agenti", notifiche: "Notifiche", news: "News" };
    document.title = labels[activeScreen] ? `${APP.nome} · ${labels[activeScreen]}` : `${APP.nome}`;
  }, [activeScreen]);

  // ⌘K per la ricerca, ⌘N per una nuova cattura, ⌘1–5 per le schermate
  // (nell'ordine della barra: Home, Task, Università, Finanze, Review) e
  // ⌘, per le impostazioni come in ogni app Mac — comode da desktop, non
  // intercettano niente quando si sta già scrivendo in un altro campo.
  useEffect(() => {
    // le scorciatoie (lib/scorciatoie.js): un tasto solo, fuori dai campi di testo; ⌘K e ⌘J restano
    function onKeyDown(e) {
      if (e.defaultPrevented) return;
      const el = e.target;
      const scrivendo = Boolean(el?.closest?.('input, textarea, select, [contenteditable="true"]'));
      const azione = azioneTasto(e, { scrivendo, sezioni: vociBarraPc().map((x) => x.id) });
      if (!azione) return;
      // con una finestra aperta (Modalità Jarvis, un foglio) i tasti semplici non cambiano la pagina che sta sotto
      if (!(e.metaKey || e.ctrlKey) && document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (azione.tipo === "jarvis" && !haFunzione("agenti")) return;
      e.preventDefault();
      if (azione.tipo === "jarvis") window.dispatchEvent(new Event("jarvis:open-mode"));
      else if (azione.tipo === "scrivi") document.getElementById("capture-input")?.focus();
      else if (azione.tipo === "sezione") activateScreen(azione.id);
      // sul computer apre la palette dei comandi (components/PaletteComandi.js); altrove la ricerca
      else if (window.matchMedia("(min-width: 901px)").matches) window.dispatchEvent(new Event("jarvis:palette"));
      else document.getElementById("topbar-search-input")?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
    {APP.id === "jarvis" && appReady && <SceltaInteressi applica={applicaInteressi} />}
    <Fragment key={epoca}>
      {/* Solo per screen reader — le vere "intestazioni" visive sono nel
          logo del TopBar, ma senza un h1 chi naviga per intestazioni non
          ha nessun punto di partenza sulla pagina. */}
      <h1 className="sr-only">{APP.nome}</h1>
      <TopBar
        activeScreen={activeScreen}
        onChangeScreen={activateScreen}
        onOpenTask={handleOpenTask}
      />
      <div id="grid-container">
        <ScreenHome active={activeScreen === "home"} onOpenTask={handleOpenTask} onChangeScreen={activateScreen} />
        {mountedScreens.has("corpo") && <ScreenCorpo active={activeScreen === "corpo"} />}
        {haFunzione("struttura2") && mountedScreens.has("cibo") && <ScreenCibo active={activeScreen === "cibo"} />}
        {mountedScreens.has("altro") && <ScreenAltro active={activeScreen === "altro"} available={SCREENS.filter(x => !x.funzione || haFunzione(x.funzione)).map((x) => x.id)} onChangeScreen={activateScreen} />}
        {mountedScreens.has("crm") && <ScreenCRM active={activeScreen === "crm"} focusTaskId={focusTaskId} focusPerson={focusPerson} />}
        {haFunzione("universita") && mountedScreens.has("universita") && <ScreenUniversita active={activeScreen === "universita"} />}
        {mountedScreens.has("finanze") && <ScreenFinanze active={activeScreen === "finanze"} />}
        {mountedScreens.has("review") && <ScreenReview active={activeScreen === "review"} onOpenPerson={handleOpenPerson} />}
        {mountedScreens.has("settings") && <ScreenSettings active={activeScreen === "settings"} />}
        {haFunzione("incarichi") && mountedScreens.has("incarichi") && <ScreenIncarichi active={activeScreen === "incarichi"} />}
        {haFunzione("news") && mountedScreens.has("news") && <ScreenNews key={JSON.stringify(interessi)} active={activeScreen === "news"} />}
        {haFunzione("notifiche") && mountedScreens.has("notifiche") && <ScreenNotifiche active={activeScreen === "notifiche"} onChangeScreen={activateScreen} />}
        {haFunzione("agenti") && mountedScreens.has("agenti") && <ScreenAgenti active={activeScreen === "agenti"} />}
        {haFunzione("agenti") && jarvisModeOpen && <JarvisMode initialAgent={jarvisAgente} initialMacBot={jarvisMacBot} lato={jarvisLato} onClose={() => setJarvisModeOpen(false)} />}
      </div>
      <CaptureBar />
      <PendingBookingBanner />
      <QuickActionPrompt action={quickAction} onClose={() => setQuickAction(null)} />
      <OfflineBanner />
      <OfflinePrecarica />
      <NetworkErrorBanner />
      <UsageQuotaBanner />
      <AvvisoNonSalvato />
      <PullToRefresh />
      {showSplash && (
        <div className={`app-splash${appReady ? " app-splash-hidden" : ""}`} aria-hidden="true">
          <div className="app-splash-glow" />
          <span className="app-splash-word">{APP.nome}</span>
        </div>
      )}
    </Fragment>
    </>
  );
}

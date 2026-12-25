"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sceltaStudio, materiaStudio, richiestaAnticipo, riepilogoAnticipo, nodiAppello } from "@/lib/dialogoStudio";
import { passoAvanzamentoStudio } from "@/lib/validaDataOra";
import dynamic from "next/dynamic";
import { AGENT_LIST as TUTTI_AGENTI } from "@/lib/agents";
import { APP, haFunzione } from "@/lib/app";
import { cachedFetch } from "@/lib/fetchCache";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { fileToCompressedImage } from "@/lib/clientImage";
import { provaVoce, speakSmart, stopSpeaking, unlockAudioPlayback, createSpeechStream, VOCI_ITALIANE, getVoceScelta, setVoceScelta } from "@/lib/speech";
import { buildPodcastBriefing } from "@/lib/briefing";
import { ricordaDialogo } from "@/lib/memoriaChat";
import { getPrivacyMode } from "@/lib/privacyMode";
import { cleanText } from "@/lib/cleanText";
const CasaPixel = dynamic(() => import("./CasaPixel"), { ssr: false });
import { CATALOGO, sanitizeArredo, aggiungi, togli, sbloccati } from "@/lib/casaArredo";
import { getTodayKey } from "@/lib/date";
import { leggiArredoRemoto, salvaArredoRemoto } from "@/lib/casaArredoSync";
import { DomandeRapideBox, OggiBox } from "./JarvisSide";
import { suggestionsFor, suggerimentiPerOra } from "@/lib/suggerimenti";
import { faseDelGiorno } from "@/lib/homeFase";
import { getCurrentHour } from "@/lib/date";
import { HudAvvio, HudOrologio, HudSchede, HudMemoria } from "./JarvisHud";
import TastoArancione from "./TastoArancione";
import { avvisaNonSalvato } from "@/lib/avviso";
import { BOT_MAC_PREDEFINITI, eDatoPrivatoPerBotMac, estraiRichiestaBot, stanzaPerBot } from "@/lib/mausbotPonte";
import { suggerisciPromptDocumento } from "@/lib/macDocsSicuri";
import { rilevaCapacitaBrowser, formattaLatenza, riepilogoCapacita } from "@/lib/capacitaJarvis";

// L'anello vero della Home (three.js), riusato tal quale: reagisce da solo
// agli eventi "jarvis:orb-state" / "jarvis:orb-voice" / "jarvis:orb-speaking".
const JarvisOrb = dynamic(() => import("./JarvisOrb"), { ssr: false });

// La Modalità Jarvis: uno schermo intero tutto per lui. Al centro l'anello;
// intorno gli agenti, che si accendono quando lavorano, con una linea di
// luce che li lega al centro; sotto la riga di cosa sta leggendo, la
// risposta che si scrive da sola, e — per le richieste in forma di ordine —
// le PROPOSTE con un pulsante Conferma: niente parte senza il tuo tocco.
// Parla con /api/jarvis (righe JSON in diretta). Si apre con il pulsante in
// alto, con ⌘J, o da un evento "jarvis:open-mode". Esc chiude.

// Chi non ha l'Università (Profilo3) non vede nemmeno l'agente dello studio.
const AGENT_LIST = TUTTI_AGENTI.filter((a) => a.id !== "universita" || haFunzione("universita"));
const senzaStudio = (l) => (haFunzione("universita") ? l : l.filter((q) => !/studiare|studio|esam/i.test(q)));

const TOOL_LABEL = {
  task_aperti: "i tuoi task", task_completati: "i task completati", calendario: "il calendario", oggi: "la giornata",
  spese: "le spese", patrimonio: "il patrimonio", salute: "i dati di salute", pasti_oggi: "i pasti", debiti: "i debiti",
  obiettivi: "gli obiettivi", persone: "le persone", memoria: "la memoria", universita: "l'università", letture: "le letture",
  viaggi: "i viaggi", sport: "lo sport", f1: "la Formula 1", ricerca_web: "il web",
  abitudini_andamento: "l'andamento delle abitudini", cerca_ovunque: "tutto quello che so", email_recenti: "la posta", cerca_email: "la posta", leggi_email: "la posta", piano_studio: "il piano di studio", missioni: "le missioni",
  proponi_registrazione: "una registrazione da confermare", proponi_completamento: "un completamento da confermare", proponi_comando_mac: "un comando per il Mac da confermare",
  proponi_sposta_task: "uno spostamento di task da confermare", proponi_sposta_giorno_studio: "uno spostamento dello studio da confermare",
  proponi_dividi_spesa: "una spesa divisa da confermare", proponi_copia_pasti_ieri: "la copia dei pasti di ieri da confermare",
  proponi_piano: "un piano da confermare", proponi_modifica_giorno_studio: "una modifica al piano di studio da confermare",
  proponi_invia_email: "un'email da confermare", proponi_calendario: "un evento in calendario da confermare",
};
const PROVIDER_LABEL = { locale: "AI di casa", claude: "Claude", groq: "AI gratuita · Groq", gemini: "AI gratuita · Gemini", nvidia: "AI gratuita · NVIDIA", openrouter: "AI gratuita", classico: "Claude · modo classico", nemotron: "Bot sul Mac · Nemotron 3" };
const MAC_BOT_SUGGERIMENTI = {
  archimede: ["Interrogami sul prossimo esame", "Spiegami un concetto difficile in 3 livelli", "Organizzami il ripasso della settimana", "Controlla il mio piano di studio"],
  clover: ["Guardami la settimana e trovami i buchi liberi", "Quali sono le 3 priorità reali di oggi?", "Come incastro studio, impegni e palestra?", "Fammi il piano per domani"],
  ivy: ["Trovami 3 idee per un weekend economico", "Confrontami due prodotti prima che compri", "Trovami le opzioni migliori per il prossimo viaggio"],
  kiwi: ["Controllami una clausola o un contratto", "Quali rischi nasconde questo abbonamento?", "Spiegami le scritte in piccolo in modo semplice"],
  einstein: ["Progettami un nuovo bot su misura", "Migliora il prompt di uno dei miei bot", "Che nuovo agente mi farebbe comodo avere?"],
  mausbot: ["Aiutami a impostare questo progetto passo passo", "Dammi una mano a fare ordine nelle priorità"],
};

// Il testo si scrive man mano, come se Jarvis lo stesse dicendo.
function Reveal({ text }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= text.length) return undefined;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setN(text.length); return undefined; }
    const id = setTimeout(() => setN((v) => Math.min(text.length, v + (text.length - v > 400 ? 9 : text.length - v > 150 ? 4 : 2))), 16);
    return () => clearTimeout(id);
  }, [n, text]);
  useEffect(() => { if (n > text.length) setN(0); }, [text, n]);
  return <>{text.slice(0, n)}{n < text.length && <span className="jm-caret" aria-hidden="true" />}</>;
}

function orbState(detail) { window.dispatchEvent(new CustomEvent("jarvis:orb-state", { detail })); }

// lato (6 dic 2026, solo computer): invece del tutto schermo, un pannello a destra che lascia la pagina visibile (si apre toccando una stanza della casa)
export default function JarvisMode({ onClose, initialAgent = null, initialMacBot = null, lato = false }) {
  const [text, setText] = useState("");
  const [avvio, setAvvio] = useState(!lato);              // la sequenza d'avvio all'apertura
  const [strumenti, setStrumenti] = useState([]);      // gli strumenti letti per la risposta in corso: decidono le schede intorno all'orb
  const [memoriaAperta, setMemoriaAperta] = useState(false);
  const [arancioneAperto, setArancioneAperto] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirmingRef = useRef(new Set());
  const [listening, setListening] = useState(false);
  const [agentState, setAgentState] = useState({});
  // L'arredo scelto da te (nel browser) e la modalità per cambiarlo
  const [arredo, setArredo] = useState([]);
  // gli oggetti da guadagnare già sbloccati (lib/casaArredo.js sbloccati): letti quando si apre la modalità arredo
  const [guadagnati, setGuadagnati] = useState(() => new Set());
  const [arreda, setArreda] = useState(false);
  useEffect(() => {
    if (!arreda) return;
    Promise.all([
      cachedFetch("/api/streak", { ttlMs: 60_000 }).catch(() => null),
      cachedFetch("/api/tasks", { ttlMs: 30_000 }).catch(() => null),
      cachedFetch("/api/profile", { ttlMs: 60_000 }).catch(() => null),
    ]).then(([str, tasks, prof]) => {
      const oggi = getTodayKey();
      setGuadagnati(sbloccati({
        recordStriscia: Math.max(str?.bestStreak || 0, str?.streak || 0),
        esamiPassati: (prof?.profile?.university?.exams || []).filter((e) => e?.date && e.date < oggi).length,
        taskChiusi: (Array.isArray(tasks) ? tasks : tasks?.tasks || []).filter((t) => t.completedAt).length,
      }));
    });
  }, [arreda]);
  const [piatto, setPiatto] = useState(null);   // { stato: "leggo" | "chiedo" | "salvato" | "errore", pasto? } — la foto di un piatto
  const fotoRef = useRef(null);
  const arredoBaseRef = useRef([]);    // l'arredo come sta sul profilo l'ultima volta che lo si è letto o salvato
  const daSalvareRef = useRef(false);   // c'è un cambio non ancora salvato nel profilo
  const [attrezzo, setAttrezzo] = useState("pianta");   // un tipo del catalogo, oppure "gomma"
  const [learn, setLearn] = useState(null);   // { fatto, stato: "chiedo" | "salvato" } — una cosa che Jarvis ha imparato
  const [activeId, setActiveId] = useState(null);
  const [provider, setProvider] = useState(null);
  const [latenzaMs, setLatenzaMs] = useState(null);
  const [statoMotori, setStatoMotori] = useState(null);
  const [capBrowser, setCapBrowser] = useState(null);
  const [feed, setFeed] = useState([]);
  const [answer, setAnswer] = useState("");
  const [answerAgent, setAnswerAgent] = useState(null);
  // La conversazione resta a vista: le risposte di prima salgono sopra (con la tua domanda) invece di sparire.
  const [storia, setStoria] = useState([]);       // [{ q, a, agente }] — le ultime
  const [domanda, setDomanda] = useState("");     // la domanda a cui sta rispondendo adesso
  const answerRef = useRef("");
  const answerAgentRef = useRef(null);
  const panelRef = useRef(null);
  const [actions, setActions] = useState([]);
  const [dateStudio, setDateStudio] = useState(null);
  const [appello, setAppello] = useState(null);
  const invioAttuale = useRef(null);
  invioAttuale.current = send;
  const [failed, setFailed] = useState(false);
  const [speakAll, setSpeakAll] = useState(false);
  const [voceId, setVoceId] = useState(VOCI_ITALIANE[0].id);
  const [esitoVoce, setEsitoVoce] = useState("");
  const [voceMenu, setVoceMenu] = useState(false);
  const [parlando, setParlando] = useState(false);
  const voceBarRef = useRef(null);
  // Come si vedono gli agenti: "casa" (pixel art, dall'alto) o "anello" (cerchio attorno all'orb).
  const [vista, setVista] = useState("anello");
  const [bubbles, setBubbles] = useState({});
  const [convo, setConvo] = useState(false);     // conversazione continua: dopo la risposta a voce si rimette in ascolto
  const [chosen, setChosen] = useState(!initialMacBot && initialAgent && initialAgent !== "operativo" ? initialAgent : null); // agente scelto toccando una stanza (resta finché non lo togli)
  const haBotMac = APP.id === "jarvis";
  const [macInfo, setMacInfo] = useState(null);
  const [docsAperti, setDocsAperti] = useState(false);
  const [chosenMacBot, setChosenMacBot] = useState(initialMacBot || null);
  useEffect(() => {
    setCapBrowser(rilevaCapacitaBrowser(window));
    let vivo = true;
    fetch("/api/stato-motori", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (vivo && d) setStatoMotori(d); })
      .catch(() => {});
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    if (initialMacBot) { setChosen(null); setChosenMacBot(initialMacBot); }
    else if (initialAgent && initialAgent !== "operativo") { setChosenMacBot(null); setChosen(initialAgent); }
  }, [initialAgent, initialMacBot]);
  const [failMsg, setFailMsg] = useState("");
  const [agentsData, setAgentsData] = useState(null); // registro delle risposte: lo leggono il Registro e i suggerimenti
  const [refreshKey, setRefreshKey] = useState(0); // fa rileggere i pannelli ai lati dopo ogni risposta
  const inputRef = useRef(null);
  const recRef = useRef(null);
  const abortRef = useRef(null);
  const busyRef = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose; // sempre l'ultima, senza far ripartire l'effetto a ogni render del genitore
  const rootRef = useRef(null);
  const keyRef = useRef(0);
  const activeRef = useRef(null);
  const historyRef = useRef([]);      // gli ultimi scambi: Jarvis li ricorda ("e domani?")
  const lastAgentRef = useRef(null);
  const lastQuestionRef = useRef("");
  const convoRef = useRef(false);
  const emptyRef = useRef(0);          // ascolti a vuoto di fila: due e la conversazione continua si ferma
  const closedRef = useRef(false);

  const ring = useMemo(() => {
    const n = AGENT_LIST.length;
    return AGENT_LIST.map((a, i) => {
      const ang = (-90 + (i * 360) / n) * (Math.PI / 180);
      return { ...a, x: 50 + 41 * Math.cos(ang), y: 50 + 41 * Math.sin(ang) };
    });
  }, []);

  useEffect(() => {
    closedRef.current = false;
    try { setSpeakAll(localStorage.getItem("jarvis:hud-voice") === "1"); } catch {}
    setVoceId(getVoceScelta());
    const onSpeak = (e) => setParlando(Boolean(e?.detail));
    window.addEventListener("jarvis:orb-speaking", onSpeak);
    try { setVista(localStorage.getItem("jarvis:hud-vista") === "casa" ? "casa" : "anello"); } catch { setVista("anello"); }
    try { setArredo(sanitizeArredo(JSON.parse(localStorage.getItem("jarvis:casa-arredo") || "[]"))); } catch {}
    // quello salvato nel profilo vince (è lo stesso su ogni dispositivo); se non c'è ancora, resta il locale
    leggiArredoRemoto().then((lista) => { if (lista && !daSalvareRef.current) { arredoBaseRef.current = lista; setArredo(lista); try { localStorage.setItem("jarvis:casa-arredo", JSON.stringify(lista)); } catch {} } }).catch(() => {});
    try { const on = localStorage.getItem("jarvis:hud-convo") === "1"; setConvo(on); convoRef.current = on; } catch {}
    const prevOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevOverscroll = document.documentElement.style.overscrollBehavior;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const opener = document.activeElement;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    document.documentElement.style.overscrollBehavior = "none";
    document.body.style.overscrollBehavior = "none";
    inputRef.current?.focus();
    function onKey(e) {
      if (e.key === "Escape") { closeRef.current(); return; }
      // il fuoco resta dentro la finestra: Tab e Maiusc+Tab girano fra i suoi controlli
      if (e.key === "Tab" && rootRef.current) {
        const items = [...rootRef.current.querySelectorAll("button:not([disabled]), input:not([disabled])")];
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        else if (!rootRef.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      closedRef.current = true;
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.documentElement.style.overscrollBehavior = prevOverscroll;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("jarvis:orb-speaking", onSpeak);
      stopSpeaking();
      abortRef.current?.abort();
      // il microfono non deve far partire una richiesta dopo la chiusura
      const rec = recRef.current;
      if (rec) { rec.onresult = null; rec.onerror = null; rec.onend = null; try { rec.stop(); } catch {} }
      orbState("idle");
      try { opener?.focus?.(); } catch {}
    };
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/api/agents").then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive) setAgentsData(d); }).catch(() => {});
    return () => { alive = false; };
  }, [refreshKey]);

  // Stato in diretta dei bot di OpenMausBot sul Mac (solo in Jarvis): accende la stanza giusta se stanno lavorando.
  useEffect(() => {
    if (!haBotMac) return undefined;
    let alive = true;
    const leggi = () => {
      if (document.hidden) return;
      fetch("/api/mausbot", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (alive && d) setMacInfo(d); })
        .catch(() => {});
    };
    const suVisibile = () => { if (!document.hidden) leggi(); };
    leggi();
    const id = setInterval(leggi, 25000);
    document.addEventListener("visibilitychange", suVisibile);
    return () => { alive = false; clearInterval(id); document.removeEventListener("visibilitychange", suVisibile); };
  }, [haBotMac, refreshKey]);

  const macBots = useMemo(() => (macInfo?.bots?.length ? macInfo.bots : BOT_MAC_PREDEFINITI), [macInfo]);
  const macBotScelto = useMemo(() => {
    if (!chosenMacBot) return null;
    return macBots.find((b) => b.nome.toLowerCase() === chosenMacBot.toLowerCase())
      || { nome: chosenMacBot, icona: "🤖", ruolo: "Bot sul Mac", stanza: stanzaPerBot(chosenMacBot) };
  }, [chosenMacBot, macBots]);

  // Se un bot sul Mac sta lavorando (anche chiamato da WhatsApp), la sua stanza nella Casa Pixel si illumina live.
  const liveAgentState = useMemo(() => {
    if (!haBotMac || !macInfo?.occupato) return agentState;
    const stanza = stanzaPerBot(macInfo.occupato);
    if (agentState[stanza] === "work") return agentState;
    return { ...agentState, [stanza]: "work" };
  }, [haBotMac, macInfo?.occupato, agentState]);

  const liveBubbles = useMemo(() => {
    if (!haBotMac || !macInfo?.occupato) return bubbles;
    const stanza = stanzaPerBot(macInfo.occupato);
    if (bubbles[stanza]) return bubbles;
    return { ...bubbles, [stanza]: `${macInfo.occupato} sul Mac…` };
  }, [haBotMac, macInfo?.occupato, bubbles]);

  // Tocchi una stanza (o un agente nell'anello): le prossime domande vanno a lui.
  // Ritoccarlo lo toglie. L'Esecutore non si sceglie: lo chiamano gli ordini.
  function pick(id) {
    if (id === "operativo") return;
    setChosenMacBot(null);
    if (id === null) { setChosen(null); return; }
    setChosen((c) => (c === id ? null : id));
    inputRef.current?.focus();
  }

  function pickMacBot(nome) {
    setChosen(null);
    setChosenMacBot((cur) => (cur === nome ? null : nome));
    inputRef.current?.focus();
  }

  // La foto di un piatto: Jarvis stima nome e calorie (gratis, con Groq) e le registra solo se tocchi Sì.
  async function leggiPiatto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPiatto({ stato: "leggo" });
    try {
      const { base64, mediaType } = await fileToCompressedImage(file);
      const res = await fetch("/api/nutrition/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: base64, mediaType }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "lettura fallita");
      setPiatto({ stato: "chiedo", pasto: d });
    } catch {
      setPiatto({ stato: "errore" });
    }
  }
  async function registraPiatto() {
    const m = piatto?.pasto;
    if (!m) return;
    setPiatto({ stato: "salvato", pasto: m });
    try {
      const res = await fetch("/api/nutrition/estimate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: m.name, macros: { calories: m.calories, protein: m.protein, carbs: m.carbs, fat: m.fat } }) });
      if (!res.ok) throw new Error("fallito");
      notifyCapture();
    } catch {
      // torna la domanda "lo registro?", così si può riprovare
      setPiatto({ stato: "chiedo", pasto: m });
      avvisaNonSalvato("il pasto");
    }
  }

  // Salva l'arredo nel profilo un attimo dopo l'ultimo cambio (così più tocchi di fila sono una sola scrittura)
  useEffect(() => {
    if (!daSalvareRef.current) return undefined;
    const t = setTimeout(() => {
      const dopo = arredo;
      salvaArredoRemoto(arredoBaseRef.current, dopo)
        .then((salvato) => {
          arredoBaseRef.current = salvato;
          // se intanto non si è toccato niente, lo schermo mostra quello salvato (con gli oggetti messi da un altro dispositivo)
          setArredo((cur) => {
            if (cur !== dopo) return cur;
            daSalvareRef.current = false;
            try { localStorage.setItem("jarvis:casa-arredo", JSON.stringify(salvato)); } catch {}
            return salvato;
          });
          notifyCapture();
        })
        .catch(() => {
          // non salvato: la casa torna com'è davvero sul profilo, e si dice
          daSalvareRef.current = false;
          const base = arredoBaseRef.current;
          setArredo(base);
          try { localStorage.setItem("jarvis:casa-arredo", JSON.stringify(base)); } catch {}
          avvisaNonSalvato("l'arredo della casa");
        });
    }, 900);
    return () => clearTimeout(t);
  }, [arredo]);

  // Modalità arredo: un tocco sulla casa mette l'oggetto scelto (o toglie quello vicino, con la gomma).
  function editArredo(x, y) {
    const next = attrezzo === "gomma" ? togli(arredo, x, y) : aggiungi(arredo, attrezzo, x, y, crypto.randomUUID());
    if (next === arredo) return;
    try { localStorage.setItem("jarvis:casa-arredo", JSON.stringify(next)); } catch {}
    daSalvareRef.current = true;
    setArredo(next);
  }

  function toggleVista() {
    const next = vista === "casa" ? "anello" : "casa";
    setVista(next);
    try { localStorage.setItem("jarvis:hud-vista", next); } catch {}
  }

  // Chiude il menu delle voci se si tocca fuori
  useEffect(() => {
    if (!voceMenu) return undefined;
    const onDown = (e) => { if (voceBarRef.current && !voceBarRef.current.contains(e.target)) setVoceMenu(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [voceMenu]);

  function toggleSpeakAll() {
    const next = !speakAll;
    setSpeakAll(next);
    try { localStorage.setItem("jarvis:hud-voice", next ? "1" : "0"); } catch {}
    if (!next) { setVoceMenu(false); stopSpeaking(); }
  }

  function cambiaVoce(id) {
    unlockAudioPlayback();
    const nome = VOCI_ITALIANE.find(v => v.id === id)?.nome;
    setEsitoVoce("Preparo " + nome + "…");
    provaVoce(id, esito => {
      if (esito === "errore") {
        setEsitoVoce("Impossibile ascoltare " + nome + ". Riprova.");
        return;
      }
      setVoceScelta(id);
      setVoceId(id);
      setEsitoVoce("Voce scelta · " + nome);
    });
  }

  const handleEvent = useCallback((ev) => {
    if (ev.type === "agente") {
      setActiveId(ev.id);
      activeRef.current = ev.id;
      lastAgentRef.current = ev.id;
      setAnswerAgent(ev);
      setAgentState((s) => ({ ...s, [ev.id]: "work" }));
      setBubbles((b) => ({ ...b, [ev.id]: "ci penso…" }));
      setFeed((f) => [...f, { k: `a${keyRef.current++}`, icona: ev.icona, testo: `${ev.nome} prende la domanda` }].slice(-5));
    } else if (ev.type === "squadra") {
      // più agenti insieme: la storia si ricorda col primo (sono tutti gratuiti)
      lastAgentRef.current = ev.agenti[0]?.id || null;
      setAnswerAgent({ icona: "🧩", nome: "Squadra" });
      setFeed((f) => [...f, { k: `q${keyRef.current++}`, icona: "🧩", testo: `Squadra: ${ev.agenti.map((a) => `${a.icona} ${a.nome}`).join(" + ")}` }].slice(-5));
    } else if (ev.type === "membro") {
      setAgentState((s) => ({ ...s, [ev.id]: ev.stato === "lavora" ? "meet" : "done" }));
      setBubbles((b) => (ev.stato === "lavora" ? { ...b, [ev.id]: "ci penso…" } : Object.fromEntries(Object.entries(b).filter(([k]) => k !== ev.id))));
    } else if (ev.type === "membro_strumenti") {
      setStrumenti((t) => [...new Set([...t, ...ev.nomi])]);
      setBubbles((b) => ({ ...b, [ev.id]: `legge ${ev.nomi.map((n) => TOOL_LABEL[n] || n).join(", ")}` }));
    } else if (ev.type === "provider") {
      setProvider(ev.provider);
    } else if (ev.type === "metriche") {
      if (ev.provider) setProvider(ev.provider);
      if (Number.isFinite(ev.durationMs)) setLatenzaMs(ev.durationMs);
    } else if (ev.type === "strumenti") {
      setStrumenti((t) => [...new Set([...t, ...ev.nomi])]);
      setBubbles((b) => (activeRef.current ? { ...b, [activeRef.current]: `legge ${ev.nomi.map((n) => TOOL_LABEL[n] || n).join(", ")}` } : b));
      setFeed((f) => [...f, { k: `s${keyRef.current++}`, icona: "›", testo: `legge ${ev.nomi.map((n) => TOOL_LABEL[n] || n).join(", ")}` }].slice(-5));
    } else if (ev.type === "testo") {
      setAnswer((a) => a + ev.testo);
    } else if (ev.type === "azione") {
      setActions((a) => [...a, { token: ev.token, testo: ev.testo, state: "pending" }]);
    } else if (ev.type === "errore") {
      setFailed(true);
    }
  }, []);

  async function proponiStudio(materia, signal, voce = false, dateExcel = [], dataScelta, origine = "") {
    setAnswer(passoAvanzamentoStudio("calendario"));
    const res = await fetch("/api/jarvis/studio", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({ operazione: "anteprima", materia, dateExcel, dataScelta }),
    });
    const data = await res.json();
    if (!res.ok) return data.error || "Calendario non disponibile.";
    if (data.opzioni) {
      setDateStudio({ materia, dateExcel, opzioni: data.opzioni, origine });
      return data.opzioni.every(o => o.passata)
        ? "Nessuna data futura. Aggiorna l’appello prima di pianificare."
        : "Ho trovato più date per " + materia + ". Quale uso per pianificare? La scelta vale solo per questa proposta.";
    }
    const limite = data.limite ? "Appello del " + data.limite.split("-").reverse().join("/") + ". " : "";
    if (!data.azioni.length) return limite + (data.limite
      ? "Non trovo un’ora libera questa settimana prima dell’appello tra le 9 e le 19."
      : "Non trovo un’ora libera entro domenica tra le 9 e le 19.");
    setActions(data.azioni.map(a => ({ ...a, state: "pending" })));
    const fasce = voce ? data.azioni.map(a => a.testo).join(". ") + ". " : "";
    return limite + fasce + "Nessuna sessione salvata. Puoi confermare una fascia o dire «solo la prima».";

  }

  async function scegliDataStudio(data) {
    if (!dateStudio || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    setDateStudio(null);
    try {
      const risultato = await proponiStudio(dateStudio.materia, controller.signal, false, dateStudio.dateExcel, data, dateStudio.origine);
      setAnswer(dateStudio.origine + risultato);
    } catch (e) {
      if (e.name !== "AbortError") setAnswer("Calendario non disponibile. Riprova tra poco.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function sendToMacBot({ bot, testo, domandaOriginale, viaVoice }) {
    busyRef.current = true;
    if (answerRef.current && lastQuestionRef.current) setStoria((s) => [...s, { q: lastQuestionRef.current, a: answerRef.current, agente: answerAgentRef.current }].slice(-4));
    lastQuestionRef.current = domandaOriginale;
    setDomanda(domandaOriginale);
    lastAgentRef.current = null;
    setFailMsg("");
    unlockAudioPlayback();
    stopSpeaking();
    setText("");
    setBusy(true); setFailed(false);
    setAnswer(""); setActions([]); setAppello(null); setDateStudio(null); setFeed([]); setProvider("nemotron"); setLearn(null); setStrumenti([]);
    setAgentState({}); setActiveId(null); setBubbles({}); activeRef.current = null;
    const vuoleVoce = !window.jarvisVoceInPausa && Boolean(viaVoice || speakAll || convoRef.current);

    if (eDatoPrivatoPerBotMac(testo)) {
      const msg = "Per la tua privacy, soldi e salute restano dentro Jarvis e non vanno ai bot sul Mac. Deseleziona il bot qui sopra e chiedilo direttamente a me.";
      setProvider(null);
      setAnswerAgent({ icona: "🔒", nome: "Privacy Jarvis" });
      setAnswer(msg);
      setBusy(false);
      busyRef.current = false;
      orbState("done");
      if (vuoleVoce) speakSmart(msg);
      return;
    }

    const infoBot = macBots.find((b) => b.nome.toLowerCase() === bot.toLowerCase()) || { nome: bot, icona: "🤖", stanza: stanzaPerBot(bot) };
    const stanza = infoBot.stanza || stanzaPerBot(bot);
    setAnswerAgent({ icona: infoBot.icona || "🤖", nome: `${infoBot.nome} · Mac` });
    setActiveId(stanza);
    setAgentState({ [stanza]: "work" });
    setBubbles({ [stanza]: `${infoBot.nome} sul Mac…` });
    setFeed([{ k: `m${keyRef.current++}`, icona: infoBot.icona || "🤖", testo: `Invio la richiesta a ${infoBot.nome} sul tuo Mac…` }]);
    orbState("processing");

    const controller = new AbortController();
    abortRef.current = controller;
    let rispostaFinale = "";
    try {
      const res = await fetch("/api/mausbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bot: infoBot.nome, testo }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.id) throw new Error(data?.error || "richiesta fallita");

      if (!data.macAcceso) {
        rispostaFinale = `💤 Il tuo Mac al momento è spento: ho messo la richiesta in coda per ${infoBot.nome}. Appena apri il Mac ci pensa lui e ti manda la risposta anche su WhatsApp!`;
        setAnswer(rispostaFinale);
        setFeed((f) => [...f, { k: `m${keyRef.current++}`, icona: "💤", testo: "In coda per quando accendi il Mac" }].slice(-5));
      } else {
        setFeed((f) => [...f, { k: `m${keyRef.current++}`, icona: "⚡", testo: `${infoBot.nome} si sta svegliando sul Mac (Nemotron 3)…` }].slice(-5));
        const scadenza = Date.now() + 4 * 60 * 1000;
        let trovato = false;
        while (Date.now() < scadenza && !controller.signal.aborted && !closedRef.current) {
          await new Promise((r) => setTimeout(r, 2500));
          if (controller.signal.aborted || closedRef.current) break;
          let poll;
          try {
            poll = await fetch(`/api/mausbot?id=${encodeURIComponent(data.id)}`, { cache: "no-store", signal: controller.signal });
          } catch (pollErr) {
            if (pollErr?.name === "AbortError") throw pollErr;
            continue;
          }
          if (!poll.ok) continue;
          const job = await poll.json().catch(() => null);
          if (!job) continue;
          if (job.stato === "fatto") {
            rispostaFinale = job.esito || "Fatto.";
            const materia = rispostaFinale.match(/^Sessioni di studio per: ([^\r\n]{1,90})$/mi)?.[1];
            if (materia && /\bsession[ie]\b/i.test(testo)) {
              const date = rispostaFinale.match(/^Appelli Excel: ([0-9, -]+)$/m)?.[1]?.split(", ") || [];
              const origine = rispostaFinale + "\n\n";
              rispostaFinale = origine + await proponiStudio(materia, controller.signal, vuoleVoce, date, undefined, origine);
            }
            void ricordaDialogo(testo,getPrivacyMode());
            setAnswer(rispostaFinale);
            trovato = true;
            break;
          }
          if (job.stato === "errore") {
            setFailed(true);
            setFailMsg(job.esito || `${infoBot.nome} non è riuscito a rispondere dal Mac.`);
            trovato = true;
            break;
          }
        }
        if (!trovato && !controller.signal.aborted && !closedRef.current) {
          rispostaFinale = `⏳ ${infoBot.nome} ci sta mettendo più del solito: puoi chiudere tranquillamente, appena finisce ti arriva la risposta su WhatsApp e nelle Notifiche.`;
          setAnswer(rispostaFinale);
        }
      }
    } catch (error) {
      if (error?.name !== "AbortError") {
        setFailed(true);
        setFailMsg(error?.message || "Non sono riuscito a contattare il bot sul Mac.");
      }
    } finally {
      busyRef.current = false;
      if (controller.signal.aborted) return;
      setBusy(false);
      setRefreshKey((k) => k + 1);
      setBubbles({});
      setAgentState((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v === "work" ? "done" : v])));
      orbState("done");
      if (vuoleVoce && rispostaFinale) speakSmart(rispostaFinale, {
        onEnd: () => { if (convoRef.current && !closedRef.current && !busyRef.current) startMic(); },
      });
    }
  }

  async function send(raw, viaVoice = false, dataOriginale) {
    const q = (raw ?? text).trim();
    if (!q || busyRef.current) return;
    if (actions.some(a => a.giornoStudio && a.state === "run")) return;
    const anticipo = haBotMac ? richiestaAnticipo(q) : null;
    const salvate = anticipo && dataOriginale ? actions.filter(a => a.spostamento && a.undo) : [];
    const materia = haBotMac ? materiaStudio(q) : null;
    const scelta = sceltaStudio(q, actions);
    if (scelta) {
      setText("");
      stopSpeaking();
      if (scelta.avviso) return setAnswer(scelta.avviso);
      if (scelta.annulla != null) return undo(scelta.annulla);
      actions.forEach((a, i) => { if (a.giornoStudio && i !== scelta.conferma) dismiss(i); });
      return confirm(scelta.conferma);
    }
    if (haBotMac && !materia && !anticipo) {
      const matchBot = estraiRichiestaBot(q, macBots.map((b) => b.nome));
      const targetBot = matchBot?.bot || chosenMacBot || null;
      if (targetBot) {
        return sendToMacBot({ bot: targetBot, testo: matchBot ? matchBot.testo : q, domandaOriginale: q, viaVoice });
      }
    }
    busyRef.current = true;
    // la risposta di prima passa nella storia, con la sua domanda
    if (answerRef.current && lastQuestionRef.current) setStoria((s) => [...s, { q: lastQuestionRef.current, a: answerRef.current, agente: answerAgentRef.current }].slice(-4));
    lastQuestionRef.current = q;
    setDomanda(q);
    lastAgentRef.current = null;
    setFailMsg("");
    unlockAudioPlayback();
    stopSpeaking();
    setText("");
    setBusy(true); setFailed(false);
    setAnswer(""); setActions(salvate); setAppello(null); setDateStudio(null); setFeed([]); setProvider(null); setLatenzaMs(null); setAnswerAgent(null); setLearn(null); setStrumenti([]);
    setAgentState({}); setActiveId(null); setBubbles({}); activeRef.current = null;
    orbState("processing");
    const controller = new AbortController();
    abortRef.current = controller;
    const vuoleVoce = !window.jarvisVoceInPausa && Boolean(viaVoice || speakAll || convoRef.current);
    const speaker = vuoleVoce
      ? createSpeechStream({
        // conversazione continua: finita la risposta a voce, si rimette in ascolto
        onEnd: () => { if (convoRef.current && !closedRef.current && !busyRef.current) startMic(); },
      })
      : null;
    let finalText = "";
    try {
      if (anticipo) {
        setAnswer(passoAvanzamentoStudio("anticipo"));
        const res = await fetch("/api/jarvis/studio", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
          body: JSON.stringify({ operazione: "anticipo", ...anticipo, dataOriginale }),
        });
        const data = await res.json();
        if (res.ok) {
          setAppello(data.quadro);
          setActions([...data.azioni.map(a => ({ ...a, state: "pending" })), ...salvate]);
          finalText = riepilogoAnticipo(data.quadro);
        } else finalText = data.error || "Non riesco a verificare il calendario.";
        setAnswer(finalText);
        speaker?.push(finalText + (data.azioni || []).map(a => " " + a.testo).join(". "));
        return;
      }
      if (materia) {
        const messaggio = await proponiStudio(materia, controller.signal, vuoleVoce);
        setAnswer(messaggio);
        finalText = messaggio;
        speaker?.push(messaggio);
        return;
      }
      const res = await fetch("/api/jarvis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: q, history: historyRef.current, agente: chosen, voce: vuoleVoce }), signal: controller.signal });
      if (!res.ok || !res.body) throw new Error("richiesta fallita");
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      const processaRiga = (rawLine) => {
        const line = rawLine.trim();
        if (!line) return;
        try {
          const ev = JSON.parse(line);
          if (ev.type === "testo") {
            finalText += ev.testo;
            speaker?.push(ev.testo);
          }
          handleEvent(ev);
        } catch {}
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          processaRiga(line);
        }
      }
      buf += dec.decode();
      if (buf.trim()) processaRiga(buf);
    } catch (error) {
      if (error?.name !== "AbortError") {
        setFailed(true);
        setFailMsg(typeof navigator !== "undefined" && navigator.onLine === false ? "Sei offline: controlla la connessione e riprova." : "Non sono riuscito a rispondere — riprova tra poco.");
      }
    } finally {
      busyRef.current = false;
      // chiuso o interrotto: niente stato, niente voce, niente festa dell'anello
      if (controller.signal.aborted) { speaker?.cancel(); return; }
      if (finalText.trim() && lastAgentRef.current) {
        historyRef.current = [...historyRef.current, { q, a: cleanText(finalText).replace(/\n\nPagine trovate[\s\S]*$/, "").slice(0, 700), agente: lastAgentRef.current }].slice(-3);
      }
      setBusy(false);
      // "cosa so di te": una proposta di cosa ricordare, solo dopo una domanda vera (una chiamata gratuita, mai al caricamento)
      if (!anticipo && !materia && window.jarvisRicordiDialogo) {
        if (finalText.trim()) ricordaDialogo(q,getPrivacyMode()).then(n => {
          if (n && !closedRef.current && !getPrivacyMode() && lastQuestionRef.current === q) setLearn({stato:"locale", n});
        });
      } else if (!anticipo && !materia && !getPrivacyMode() && finalText.trim().length > 20 && q.length >= 20) {
        fetch("/api/impara", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q, a: cleanText(finalText).slice(0, 500) }) })
          .then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.fatto && !closedRef.current) setLearn({ fatto: d.fatto, stato: "chiedo" }); }).catch(() => {});
      }
      setRefreshKey((k) => k + 1);
      setBubbles({});
      setAgentState((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v === "work" ? "done" : v])));
      orbState("done");
      if (speaker) {
        if (finalText) speaker.finish();
        else speaker.cancel();
      }
    }
  }

  async function confirm(i) {
    const act = actions[i];
    if (!act || act.state !== "pending" || confirmingRef.current.has(act.token)) return;
    confirmingRef.current.add(act.token);
    setActions((a) => a.map((x) => (x.token === act.token ? { ...x, state: "run" } : x)));
    try {
      const res = await fetch(act.giornoStudio ? "/api/jarvis/studio" : "/api/jarvis/azione", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: act.token, operazione: act.giornoStudio ? "conferma" : undefined }) });
      const data = await res.json().catch(() => ({}));
      setActions((a) => a.map((x) => (x.token === act.token ? { ...x, state: res.ok ? "ok" : "err", esito: data.esito || data.error, undo: data.undo || null } : x)));
      if (res.ok && data.undo && !act.giornoStudio) setTimeout(() => setActions((a) => a.map((x) => (x.token === act.token && x.state === "ok" ? { ...x, undo: null } : x))), 20000);
      if (act.giornoStudio && !act.spostamento) setAnswer(data.esito || data.error || "Controlla il calendario.");
      if (res.ok) { notifyCapture(); orbState("done"); }
    } catch {
      setActions((a) => a.map((x) => (x.token === act.token ? { ...x, state: "err", esito: "Errore di rete." } : x)));
    }
  }
  async function undo(i) {
    const act = actions[i];
    if (!act?.undo || confirmingRef.current.has(act.undo.token)) return;
    if (act.giornoStudio) confirmingRef.current.add(act.undo.token);
    setActions((a) => a.map((x) => (x.token === act.token ? { ...x, undo: null, state: "run", esito: null } : x)));
    try {
      const res = await fetch(act.giornoStudio ? "/api/jarvis/studio" : "/api/capture/undo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(act.undo) });
      const esito = act.spostamento ? await res.json().catch(() => ({})) : {};
      setActions((a) => a.map((x) => (x.token === act.token ? { ...x, state: res.ok ? "no" : "err", esito: res.ok ? esito.esito : esito.error || "Non sono riuscito ad annullare — controlla dalla scheda." } : x)));
      if (act.giornoStudio && !act.spostamento) setAnswer(res.ok ? "Sessione rimossa dal Calendario Jarvis." : "Controlla il calendario, la sessione potrebbe essere cambiata.");
      if (res.ok) notifyCapture();
    } catch {
      setActions((a) => a.map((x) => (x.token === act.token ? { ...x, state: "err", esito: "Errore di rete." } : x)));
    }
  }
  function dismiss(i) { setActions((a) => a.map((x, j) => (j === i && x.state === "pending" ? { ...x, state: "no" } : x))); }

  function toggleMic() {
    if (busyRef.current) return;
    unlockAudioPlayback();
    if (listening) { try { recRef.current?.stop(); } catch {} return; }
    emptyRef.current = 0;
    startMic();
  }

  function startMic() {
    if (closedRef.current || busyRef.current) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setFailed(true); setFailMsg("Questo browser non sa ascoltare: scrivi la domanda."); return; }
    stopSpeaking();
    const rec = new SR();
    rec.lang = "it-IT"; rec.interimResults = true; rec.continuous = false;
    let heard = "";
    rec.onstart = () => { setListening(true); orbState("listening"); };
    rec.onresult = (e) => {
      heard = Array.from(e.results).map((r) => r[0].transcript).join(" ");
      setText(heard);
      window.dispatchEvent(new Event("jarvis:orb-voice"));
    };
    rec.onerror = () => { setListening(false); orbState("idle"); };
    rec.onend = () => {
      setListening(false);
      if (heard.trim()) { emptyRef.current = 0; invioAttuale.current(heard, true); return; }
      orbState("idle");
      // ascolto a vuoto: in conversazione continua si riprova una volta, poi basta (niente microfono acceso all'infinito)
      emptyRef.current += 1;
      if (convoRef.current && emptyRef.current < 2 && !closedRef.current) startMic();
      else if (convoRef.current && emptyRef.current >= 2) { convoRef.current = false; setConvo(false); try { localStorage.setItem("jarvis:hud-convo", "0"); } catch {} }
    };
    recRef.current = rec;
    try { rec.start(); } catch { setListening(false); }
  }

  function toggleConvo() {
    const next = !convoRef.current;
    convoRef.current = next;
    setConvo(next);
    emptyRef.current = 0;
    try { localStorage.setItem("jarvis:hud-convo", next ? "1" : "0"); } catch {}
    if (next) { unlockAudioPlayback(); startMic(); }
    else { try { recRef.current?.stop(); } catch {} stopSpeaking(); }
  }

  // "Leggimi la giornata": il riepilogo lo scrive il codice (nessun modello), lo leggo a voce.
  async function readDay() {
    if (busyRef.current) return;
    unlockAudioPlayback();
    stopSpeaking();
    const get = (u) => cachedFetch(u, { ttlMs: 30_000 }).catch(() => null);
    const [cal, tasks, sum, prof] = await Promise.all([get("/api/calendar"), get("/api/tasks"), get("/api/today-summary"), get("/api/profile")]);
    const text = buildPodcastBriefing({ name: prof?.profile?.name || prof?.name || "", events: (cal && cal.events) || [], tasks: Array.isArray(tasks) ? tasks : (tasks && tasks.tasks) || [], exams: prof?.profile?.university?.exams || [], summary: sum, weather: (() => { try { return JSON.parse(localStorage.getItem("jarvis:weather"))?.data || null; } catch { return null; } })(), hidePrivate: getPrivacyMode() });
    if (answerRef.current && lastQuestionRef.current) setStoria((s) => [...s, { q: lastQuestionRef.current, a: answerRef.current, agente: answerAgentRef.current }].slice(-4));
    lastQuestionRef.current = "Leggimi la giornata";
    setDomanda("Leggimi la giornata");
    setFailed(false); setActions([]); setAppello(null); setDateStudio(null); setFeed([]); setProvider(null);
    setAnswerAgent({ icona: "🌅", nome: "Giornata" });
    setAnswer(text);
    orbState("done");
    speakSmart(text);
  }

  // la risposta che si scrive e le nuove righe restano in vista: il pannello scende da solo in fondo
  useEffect(() => {
    const el = panelRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [answer, storia.length, actions.length, feed.length, domanda]);

  const status = failed ?"Qualcosa non va" : listening ? "Ti ascolto…" : busy ? (answerAgent ? `${answerAgent.nome} al lavoro…` : "Elaboro…") : answer ? "Fatto" : "Pronto";
  // Le domande proposte: del bot Mac scelto, oppure della stanza toccata, oppure per l'ora del giorno.
  const quick = senzaStudio(
    macBotScelto
      ? (MAC_BOT_SUGGERIMENTI[macBotScelto.nome.toLowerCase()] || [`Chiedi a ${macBotScelto.nome}`])
      : chosen
        ? suggestionsFor(chosen, agentsData?.recent || [])
        : suggerimentiPerOra(faseDelGiorno(getCurrentHour())),
  );
  const titoloRapide = macBotScelto
    ? `Per ${macBotScelto.icona || "🤖"} ${macBotScelto.nome} · Mac`
    : chosen
      ? `Per ${AGENT_LIST.find((a) => a.id === chosen)?.icona || ""} ${AGENT_LIST.find((a) => a.id === chosen)?.nome || ""}`
      : "Per adesso";
  const showIntro = !busy && !answer && actions.length === 0 && !failed;
  // (6 dic) con l'invito e le domande proposte in vista, il pannello parte dall'inizio: scendere in fondo tagliava la prima riga
  // ("Chiedi a Finanze: …") quando si sceglie un agente
  useEffect(() => {
    if (showIntro && !storia.length) panelRef.current?.scrollTo({ top: 0 });
  }, [showIntro, chosen, storia.length]);
  answerRef.current = answer;
  answerAgentRef.current = answerAgent;

  return (
    <div ref={rootRef} className={`jm${busy ? " busy" : ""}${listening ? " listening" : ""}${showIntro ? "" : " parla"}${lato ? " jm-lato" : ""}`} role="dialog" aria-modal="true" aria-label="Modalità Jarvis">
      <div className="jm-bg" aria-hidden="true" />
      <div className="hud-griglia" aria-hidden="true" />
      {avvio && <HudAvvio nome={APP.nome} onFine={() => setAvvio(false)} />}
      {memoriaAperta && (
        <HudMemoria
          anteprima={nodiAppello(appello, actions)}
          onChiudi={() => setMemoriaAperta(false)}
          documenti={macInfo?.documenti || []}
          onChiedi={(q) => { setMemoriaAperta(false); send(q); }}
        />
      )}
      {haBotMac && arancioneAperto && (
        <TastoArancione
          onChiudi={() => setArancioneAperto(false)}
          macAcceso={Boolean(macInfo?.macAcceso)}
        />
      )}
      <header className="jm-top">
        {/* (6 dic 2026, foto 4 dell'utente) nome e stato insieme, gli strumenti raccolti, la X da sola: sul telefono in fila non ci stavano.
            I due contenitori sono "display: contents" fuori dalla nuova struttura, quindi lì non cambia niente. */}
        <span className="jm-chi">
          <span className="jm-brand">{APP.nome}</span>
          <HudOrologio />
          <span className="jm-status" aria-live="polite"><i className="jm-dot" />{status}{provider && <em> · {PROVIDER_LABEL[provider] || provider}{latenzaMs ? ` · ${formattaLatenza(latenzaMs)}` : ""}</em>}</span>
        </span>
        <span className="jm-attrezzi">
        {!lato && (
          <button type="button" className="jm-icon" onClick={toggleVista} aria-label={vista === "casa" ? "Mostra l'anello" : "Mostra la casa"} title={vista === "casa" ? "Vista: casa (tocca per l'anello)" : "Vista: anello (tocca per la casa)"}>
            {vista === "casa"
              ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="8" strokeDasharray="3 3" /></svg>
              : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11 12 3l9 8M5 10v10h14V10M10 20v-6h4v6" /></svg>}
          </button>
        )}
        {!lato && vista === "casa" && (
          <button type="button" className={`jm-icon${arreda ? " on" : ""}`} onClick={() => setArreda((v) => !v)} aria-pressed={arreda} aria-label={arreda ? "Finito di arredare" : "Arreda la casa"} title={arreda ? "Finito di arredare" : "Arreda la casa"}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4l6 6-9 9H5v-6z" /><path d="M13 5l6 6" /></svg>
          </button>
        )}
        <button type="button" className={`jm-icon${convo ? " on" : ""}`} onClick={toggleConvo} aria-pressed={convo} aria-label={convo ? "Spegni la conversazione continua" : "Conversazione continua a voce"} title={convo ? "Conversazione continua: accesa" : "Conversazione continua (microfono)"}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 7 7 7 7 0 0 0 7-7M12 18v3M3 8v6M21 8v6" /></svg>
        </button>
        <button type="button" className={`jm-icon${speakAll ? " on" : ""}`} onClick={toggleSpeakAll} aria-label={speakAll ? "Spegni la voce" : "Fammi rispondere a voce"} title={speakAll ? "Voce accesa" : "Voce spenta"}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5 6 9H3v6h3l5 4z" />{speakAll ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6m0-6-5 6" />}</svg>
        </button>
        {haBotMac && (
          <button
            type="button"
            className={`jm-icon${arancioneAperto ? " on" : ""}`}
            onClick={() => { setMemoriaAperta(false); setArancioneAperto((v) => !v); }}
            aria-pressed={arancioneAperto}
            aria-label="Tasto Arancione · Lancia bot sul Mac"
            title="Tasto Arancione · Manda un'idea o analisi al Mac"
            style={{ borderColor: "rgba(249, 115, 22, 0.7)", color: "#fb923c" }}
          >
            ⚡
          </button>
        )}
        <button type="button" className={`jm-icon${memoriaAperta ? " on" : ""}`} onClick={() => { setArancioneAperto(false); setMemoriaAperta((v) => !v); }} aria-pressed={memoriaAperta} aria-label="Cosa so di te" title="Cosa so di te (la memoria)">🧠</button>
        </span>
        <button type="button" className="jm-icon jm-chiudi" onClick={onClose} aria-label="Chiudi la Modalità Jarvis" title="Chiudi (Esc)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </header>

      <DomandeRapideBox
        titolo={titoloRapide}
        domande={quick}
        onAsk={(q) => send(q)}
        busy={busy}
        onReadDay={!chosen && !macBotScelto ? readDay : null}
        onVaiIncarichi={!chosen && !macBotScelto && haFunzione("struttura2") && haFunzione("incarichi") ? () => { onClose(); window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: "incarichi" })); } : null}
        onVaiAgenti={!chosen && !macBotScelto && APP.id === "jarvis" ? () => { onClose(); window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: "agenti" })); } : null}
      />
      <OggiBox refreshKey={refreshKey} />

      <div className={`jm-stage${vista === "casa" ? " casa-stage casa" : ""}`}>
        {vista === "casa" ? (
          <CasaPixel
            agentState={liveAgentState}
            bubbles={liveBubbles}
            selected={chosen}
            onPick={pick}
            arredo={arredo}
            edit={arreda}
            onEdit={editArredo}
            macBots={haBotMac ? macBots : []}
            macStatus={haBotMac ? macInfo : null}
            selectedMacBot={haBotMac ? chosenMacBot : null}
            onPickMacBot={haBotMac ? pickMacBot : null}
          />
        ) : (
          <>
          <div className="jm-ring r1" aria-hidden="true" />
          <div className="jm-ring r2" aria-hidden="true" />
          <svg className="jm-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {ring.map((a) => (
              <line key={a.id} x1="50" y1="50" x2={a.x} y2={a.y} className={`jm-link${liveAgentState[a.id] === "work" ? " work" : liveAgentState[a.id] === "done" ? " done" : ""}`} />
            ))}
          </svg>
          <div className="jm-orb"><JarvisOrb /></div>
          <div className="hud-onda" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></div>
          {ring.map((a) => (
            <button type="button" key={a.id} onClick={() => pick(a.id)} className={`jm-agent ${liveAgentState[a.id] || "idle"}${activeId === a.id ? " active" : ""}${chosen === a.id ? " chosen" : ""}`} style={{ left: `${a.x}%`, top: `${a.y}%` }} title={a.descrizione} aria-label={`Parla con ${a.nome}`}>
              <span className="jm-agent-ico" aria-hidden="true">{a.icona}</span>
              <span className="jm-agent-name">{a.nome.replace(" sul web", "").replace("Persone e memoria", "Persone").replace("Letture e viaggi", "Interessi")}</span>
            </button>
          ))}
          </>
        )}
        <i className="jm-corner tl" aria-hidden="true" /><i className="jm-corner tr" aria-hidden="true" /><i className="jm-corner bl" aria-hidden="true" /><i className="jm-corner br" aria-hidden="true" />
      </div>

      {haBotMac && !arreda && (
        <div className="jm-mac-bar" aria-label="Bot sul Mac">
          <span className="jm-mac-stato" title={macInfo?.macAcceso ? "Il tuo Mac è pronto: OpenMausBot si sveglia solo quando serve" : "Il Mac è spento: le richieste vanno in coda"}>
            <i className={`jm-mac-dot ${macInfo?.occupato ? "work" : macInfo?.macAcceso ? "on" : "off"}`} aria-hidden="true" />
            {macInfo?.occupato ? `${macInfo.occupato} al lavoro` : macInfo?.macAcceso ? "Mac pronto" : "Mac spento"}
          </span>
          <div className="jm-mac-bots">
            {macBots.map((b) => {
              const attivo = chosenMacBot?.toLowerCase() === b.nome.toLowerCase();
              const lavora = macInfo?.occupato?.toLowerCase() === b.nome.toLowerCase();
              return (
                <button
                  key={b.nome}
                  type="button"
                  className={`jm-mac-bot${attivo ? " on" : ""}${lavora ? " work" : ""}`}
                  aria-pressed={attivo}
                  title={`${b.nome} · ${b.ruolo || "Bot sul Mac"}`}
                  onClick={() => pickMacBot(b.nome)}
                >
                  <span aria-hidden="true">{b.icona || "🤖"}</span> {b.nome}
                </button>
              );
            })}
            <button
              type="button"
              className={`jm-mac-bot jm-mac-doc-btn${docsAperti ? " on" : ""}`}
              aria-expanded={docsAperti}
              title="Documenti del Secondo Cervello sul Mac (~/Jarvis-Documenti)"
              onClick={() => setDocsAperti((v) => !v)}
            >
              📚 {(macInfo?.docs || []).length > 0 ? `${macInfo.docs.length} file` : "Documenti"}
            </button>
          </div>
        </div>
      )}

      {haBotMac && !arreda && docsAperti && (
        <div className="jm-mac-docs" aria-label="Documenti del Secondo Cervello sul Mac">
          {(macInfo?.docs || []).length === 0 ? (
            <p className="jm-mac-docs-empty">
              Metti PDF, slide, Word o appunti in <b>Jarvis-Documenti</b> sul tuo Mac: appariranno qui e su WhatsApp con <b>/doc</b>.
            </p>
          ) : (
            <div className="jm-mac-docs-list">
              {(macInfo.docs || []).slice(0, 12).map((d) => (
                <button
                  key={`${d.cartella}/${d.nome}`}
                  type="button"
                  className="jm-mac-doc-chip"
                  title={`${d.cartella} · ${d.nome}`}
                  onClick={() => {
                    const { bot, prompt } = suggerisciPromptDocumento(d);
                    setChosen(null);
                    setChosenMacBot(bot);
                    setText(prompt);
                    setDocsAperti(false);
                    inputRef.current?.focus();
                  }}
                >
                  <span className="jm-mac-doc-dir">{d.cartella}</span>
                  <span>{d.nome}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {vista === "anello" && <HudSchede strumenti={strumenti} chiave={keyRef.current + (domanda || "")} />}

      {arreda && vista === "casa" && (
        <div className="jm-arredo" role="toolbar" aria-label="Arredo">
          {CATALOGO.map((c) => {
            // gli oggetti da guadagnare (idea 144): col lucchetto finché il traguardo non c'è, e il traguardo scritto
            const chiuso = c.sblocco && !guadagnati.has(c.tipo);
            return <button key={c.tipo} type="button" className={`${attrezzo === c.tipo ? "on" : ""}${chiuso ? " chiuso" : ""}`} aria-pressed={attrezzo === c.tipo} disabled={chiuso} title={chiuso ? `Si sblocca con ${c.sblocco}` : undefined} onClick={() => setAttrezzo(c.tipo)}>{chiuso ? "🔒" : c.icona} {c.nome}{chiuso ? <span className="jm-arredo-sblocco"> · {c.sblocco}</span> : null}</button>;
          })}
          <button type="button" className={attrezzo === "gomma" ? "on" : ""} aria-pressed={attrezzo === "gomma"} onClick={() => setAttrezzo("gomma")}>🧽 Gomma</button>
          <button type="button" onClick={() => setArreda(false)}>Fatto</button>
          {arredo.length > 0 && <button type="button" onClick={() => { daSalvareRef.current = true; setArredo([]); try { localStorage.removeItem("jarvis:casa-arredo"); } catch {} }}>Svuota</button>}
          <span className="jm-arredo-hint">Tocca la casa per mettere l'oggetto scelto, o per toglierne uno con la gomma. Si salva nel tuo profilo: lo ritrovi su ogni dispositivo.</span>
        </div>
      )}

      <div className="jm-panel" ref={panelRef}>
        {storia.map((t, i) => (
          <div key={i} className="jm-turno">
            <div className="jm-q">{t.q}</div>
            <div className="jm-a-mini">{t.agente && <b>{t.agente.icona} {t.agente.nome}</b>}<span>{cleanText(t.a)}</span></div>
          </div>
        ))}
        {!showIntro && domanda && <div className="jm-q">{domanda}</div>}
        {feed.length > 0 && (
          <ul className="jm-feed" aria-label="Cosa sta facendo">
            {feed.map((f) => <li key={f.k}><b>{f.icona}</b> {f.testo}</li>)}
          </ul>
        )}

        {showIntro && (
          <div className="jm-intro">
            <p>{macBotScelto ? `Chiedi a ${macBotScelto.nome} sul Mac (${macBotScelto.ruolo || "OpenMausBot"}): lavora gratis con Nemotron 3.` : chosen ? `Chiedi a ${AGENT_LIST.find((a) => a.id === chosen)?.nome}: ${AGENT_LIST.find((a) => a.id === chosen)?.descrizione}` : "Dimmi cosa ti serve: rispondo o preparo l'azione, e niente parte senza il tuo tocco."}</p>
            {(() => {
              const attivi = riepilogoCapacita({ browser: capBrowser, locale: statoMotori?.locale, macOnline: Boolean(macInfo?.online) });
              return attivi.length > 0 ? <p style={{ fontSize: "13px", color: "var(--text-dim)", marginTop: "4px" }}>Attivi: {attivi.join(" · ")}</p> : null;
            })()}
            <div className="jm-chips jm-solo-stretto">
              {quick.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}
              {!chosen && !macBotScelto && <button type="button" className="jm-day" onClick={readDay}>🌅 Leggimi la giornata</button>}
              {/* (6 dic 2026, barra Oggi · Task · Uni · Soldi · Vita) Incarichi e Agenti si aprono da qui, non più dal profilo */}
              {!chosen && !macBotScelto && haFunzione("struttura2") && haFunzione("incarichi") && <button type="button" className="jm-day" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: "incarichi" })); }}>📋 Incarichi in corso</button>}
              {!chosen && !macBotScelto && APP.id === "jarvis" && <button type="button" className="jm-day" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("jarvis:vai", { detail: "agenti" })); }}>🧠 Cosa fanno gli agenti</button>}
            </div>
          </div>
        )}

        {(answer || failed) && (
          <div className="jm-answer" aria-live="polite">
            {answerAgent && <div className="jm-answer-agent">{answerAgent.icona} {answerAgent.nome}</div>}
            <div className="jm-answer-text">{failed && !answer ? (failMsg || "Non sono riuscito a rispondere — riprova tra poco.") : <Reveal text={cleanText(answer)} />}</div>
            {failed && !busy && lastQuestionRef.current && <button type="button" className="jm-retry" onClick={() => send(lastQuestionRef.current)}>Riprova</button>}
          </div>
        )}

        {piatto && (
          <div className="jm-learn" role="status">
            {piatto.stato === "leggo" && <span>📷 Guardo il piatto…</span>}
            {piatto.stato === "errore" && <span>Non sono riuscito a leggere la foto: riprova con una più chiara.</span>}
            {piatto.stato === "chiedo" && (
              <>
                <span>📷 Sembra <b>{piatto.pasto.name}</b>: circa <b>{Math.round(piatto.pasto.calories)} kcal</b> (proteine {Math.round(piatto.pasto.protein)} g, carboidrati {Math.round(piatto.pasto.carbs)} g, grassi {Math.round(piatto.pasto.fat)} g). È una stima: lo registro?</span>
                <span className="jm-learn-btns"><button type="button" className="go" onClick={registraPiatto}>Sì, registralo</button><button type="button" onClick={() => setPiatto(null)}>No</button></span>
              </>
            )}
            {piatto.stato === "salvato" && <span>✓ Registrato nei pasti di oggi: {piatto.pasto.name}. Puoi correggere le calorie in Corpo.</span>}
          </div>
        )}

        {learn && (
          <div className="jm-learn" role="status">
            {learn.stato === "locale" ? <span>{learn.n === 1 ? "Un ricordo salvato" : "Due ricordi salvati"} in Obsidian sul Mac.</span> : learn.stato === "chiedo" ? (
              <>
                <span>💡 Ho imparato: <b>{learn.fatto}</b>. Lo ricordo?</span>
                <span className="jm-learn-btns">
                  <button type="button" className="go" onClick={async () => { const f = learn.fatto; setLearn({ fatto: f, stato: "salvato" }); try { const r = await fetch("/api/capture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: f, destinazione: "memoria" }) }); if (!r.ok) throw new Error("fallito"); } catch { setLearn((l) => (l?.fatto === f ? { fatto: f, stato: "chiedo" } : l)); avvisaNonSalvato("il ricordo"); } }}>Sì, ricordalo</button>
                  <button type="button" onClick={() => setLearn(null)}>No</button>
                </span>
              </>
            ) : <span>✓ Lo ricorderò. Lo trovi (e lo puoi correggere) in Review → Note.</span>}
          </div>
        )}

        {dateStudio && (
          <div className="jm-action-btns" style={{ flexWrap: "wrap" }}>
            {dateStudio.opzioni.map(o => (
              <button key={o.data} type="button" disabled={busy || o.passata} onClick={() => scegliDataStudio(o.data)}>
                {o.data.split("-").reverse().join("/")} · {o.fonte}{o.passata ? " · non futura" : ""}
              </button>
            ))}
          </div>
        )}
        {appello?.date?.length > 1 && (
          <div className="jm-action-btns" style={{ flexWrap: "wrap" }}>
            {appello.date.map(d => <button key={d} type="button" onClick={() => send(domanda, false, d)}>{d.split("-").reverse().join("/")}</button>)}
          </div>
        )}
        {appello?.nuova && (
          <div className="jm-action-btns">
            <button type="button" onClick={() => setMemoriaAperta(true)}>Vedi nella mappa</button>
            <button type="button" disabled={actions.some(a => a.state === "run")} onClick={() => send(domanda, false, appello.originale)}>Ricalcola</button>
          </div>
        )}
        {actions.map((a, i) => (
          <div key={a.token.slice(-12)} className={`jm-action ${a.state}`}>
            <div className="jm-action-text"><span aria-hidden="true">⚡</span> {a.testo}</div>
            {a.state === "pending" && (
              <div className="jm-action-btns">
                <button type="button" className="go" onClick={() => confirm(i)}>{a.spostamento ? "Sposta" : "Conferma"}</button>
                <button type="button" onClick={() => dismiss(i)}>No</button>
              </div>
            )}
            {a.state === "run" && <div className="jm-action-res">Lo faccio…</div>}
            {a.state === "ok" && (
              <div className="jm-action-res ok">
                ✓ {a.esito}
                {a.undo && <button type="button" className="jm-undo" onClick={() => undo(i)}>Annulla</button>}
              </div>
            )}
            {a.state === "err" && <div className="jm-action-res err">{a.esito || "Non riuscito."}</div>}
            {a.state === "no" && <div className="jm-action-res">{a.esito || (a.spostamento ? "Orario invariato." : "Annullata.")}</div>}
          </div>
        ))}
      </div>

      {!busy && !showIntro && (
        <div className="jm-quick jm-solo-stretto" aria-label={chosen ? "Altre domande per questa stanza" : "Altre domande"}>
          {quick.slice(0, 4).map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}
        </div>
      )}
      {(speakAll || convo || parlando) && (
        <div className="jm-voce-bar" ref={voceBarRef}>
          <button
            type="button"
            className={`jm-voce-btn${voceMenu ? " on" : ""}`}
            onClick={() => setVoceMenu((v) => !v)}
            aria-expanded={voceMenu}
            aria-haspopup="listbox"
            aria-label={`Voce: ${VOCI_ITALIANE.find((v) => v.id === voceId)?.nome || "Flavio"}`}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
            <span>{VOCI_ITALIANE.find((v) => v.id === voceId)?.nome || "Flavio"}</span>
            <svg className="jm-voce-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          {parlando && (
            <button type="button" className="jm-voce-stop" onClick={stopSpeaking} aria-label="Ferma la voce">Ferma</button>
          )}
          {voceMenu && (
            <div className="jm-voce-menu" role="listbox" aria-label="Scegli la voce di Jarvis">
              <div role="status" style={{gridColumn:"1 / -1",padding:"8px 12px",fontSize:13}}>{esitoVoce || "Tocca una voce per ascoltarla e sceglierla."}</div>
              {VOCI_ITALIANE.map((v) => {
                const on = v.id === voceId;
                return (
                  <button key={v.id} type="button" role="option" aria-selected={on} className={`jm-voce-opt${on ? " on" : ""}`} onClick={() => cambiaVoce(v.id)}>
                    <b>{v.nome}</b>
                    <span>{v.stile}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      {(chosen || macBotScelto) && (
        <div className="jm-chosen">
          Parli con <b>{macBotScelto ? `${macBotScelto.icona || "🤖"} ${macBotScelto.nome} (Mac)` : `${AGENT_LIST.find((a) => a.id === chosen)?.icona} ${AGENT_LIST.find((a) => a.id === chosen)?.nome}`}</b>
          <button type="button" onClick={() => { setChosen(null); setChosenMacBot(null); }} aria-label="Torna alla scelta automatica">✕</button>
        </div>
      )}
      <form className="jm-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <button type="button" className={`jm-mic${listening ? " on" : ""}`} onClick={toggleMic} disabled={busy} aria-label={listening ? "Smetti di ascoltare" : "Parla"} aria-pressed={listening}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </button>
        <button type="button" className="jm-mic" onClick={() => fotoRef.current?.click()} disabled={busy} aria-label="Foto del piatto" title="Foto del piatto: stimo le calorie">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
        </button>
        <input ref={fotoRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={leggiPiatto} />
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? "Ti ascolto…" : macBotScelto ? `Chiedi a ${macBotScelto.nome} sul Mac…` : chosen ? `Chiedi a ${AGENT_LIST.find((a) => a.id === chosen)?.nome}…` : `Chiedi a ${APP.nome}…`} aria-label="Scrivi a Jarvis" disabled={busy} maxLength={1000} />
        <button type="submit" className="jm-send" disabled={busy || !text.trim()} aria-label="Invia">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
        </button>
      </form>
    </div>
  );
}

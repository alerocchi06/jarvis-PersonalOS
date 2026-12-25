"use client";

import { useTelefono } from "@/lib/useTelefono";
import { useEffect, useRef, useState } from "react";
import { notifyCapture, notifyActivity } from "@/lib/useAutoRefresh";
import { getPrivacyMode } from "@/lib/privacyMode";
import { ricordaDialogo, escludiDialogo, fattoConversazione, domandaPersonale, comandoMemoria, preparaAutoMemoria, comandoRimuoviMemoria } from "@/lib/memoriaChat";
import { isQuestion } from "@/lib/question";
import { buildBookingMessage, buildWhatsAppUrl, normalizePhone, buildOpenTableUrl, buildMapsUrl, buildFlightSearchUrl, buildHotelSearchUrl, buildActivitiesSearchUrl } from "@/lib/booking";
import { apriTurno, seguitoVoce, contestoVoce } from "@/lib/turnoMac";
import { collegaVoceMacV2, creaCodaTestoVoce } from "@/lib/voceMacV2";
import { testoRichiestaConferma, creaAttesaConferma } from "@/lib/voceConferma";
import { applicaSeguitoMultiAzione } from "@/lib/dialogoMultiAzione";
import { creaEsecutoreAzioniBarra } from "@/lib/captureAzioni";
import { instradaTurnoVoce } from "@/lib/captureVoceGestore";
import { statoBatteria } from "@/lib/batteriaMac";
import dynamic from "next/dynamic";
import { createSpeechStream, provaVoceLocale, speakSmart, stopSpeaking, unlockAudioPlayback } from "@/lib/speech";
const VoiceLive = dynamic(() => import("@/components/VoiceLive"), { ssr: false });
import { MOVABLE_DESTINATIONS, UNDOABLE_DESTINATIONS } from "@/lib/captureDestinations";
import { APP, haFunzione } from "@/lib/app";
import FacciaJarvis from "./FacciaJarvis";
import { avvisaNonSalvato } from "@/lib/avviso";
import { normalizza, aggiungiPronta } from "@/lib/catturePronte";
import { avviaAscolto, riconoscitoreMac } from "@/lib/ascoltoAmbientale";
import { sembraCatturaParlata, confermaParlata } from "@/lib/siri";

import { DESTINATION_LABELS, SPOKEN_DESTINATION_LABELS, quickChipsFor, sembraPiuCose } from "@/lib/captureTesti";
import { PERSONALIZZA_STORAGE_KEY, abbinaComandoRapido, validaPersonalizza } from "@/lib/personalizzaUtente";
import CaptureProposte from "@/components/CaptureProposte";


// I quattro stati della barra di cattura — Parte 4: riposo, ascolto,
// elaborazione, fatto. La voce usa il riconoscimento vocale del browser,
// che può elaborare la voce anche sui server del fornitore.
export default function CaptureBar() {
  const telefono = useTelefono();
  const [text, setText] = useState("");
  const [status, setStatus] = useState("idle"); // idle | listening | processing | done | error
  const [resultLabel, setResultLabel] = useState(null);
  // Ultima cattura annullabile: { destinazione, recordId, label } per qualche secondo.
  const [undoState, setUndoState] = useState(null);
  const undoTimerRef = useRef(null);
  const [answer, setAnswer] = useState(null);
  // Quale agente ha risposto (intestazione X-Agente di /api/ask), per mostrarlo.
  const [answerAgent, setAnswerAgent] = useState(null);
  const [answerCopied, setAnswerCopied] = useState(false);
  const [emailDraft, setEmailDraft] = useState(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const sendingEmailRef = useRef(false);
  const [emailSentMsg, setEmailSentMsg] = useState(null);
  const [pulsing, setPulsing] = useState(false);
  const [focused, setFocused] = useState(false);
  // Catture pronte e automazioni suggerite (dic 2026, idee 8 e 224, lib/catturePronte.js): le pronte restano su questo
  // dispositivo; le frasi che scrivi spesso si leggono una volta sola, al primo tocco sulla barra (mai all'apertura).
  const [pronte, setPronte] = useState([]);
  const [suggerite, setSuggerite] = useState([]);
  const suggeriteLette = useRef(false);
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem("jarvis:catture-pronte") || "[]"); if (Array.isArray(v)) setPronte(v.filter((x) => typeof x === "string")); } catch {}
  }, []);
  useEffect(() => {
    if (!focused || suggeriteLette.current) return;
    suggeriteLette.current = true;
    fetch("/api/capture/ripetute", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setSuggerite(d?.ripetute || [])).catch(() => {});
  }, [focused]);
  function salvaPronte(lista) {
    setPronte(lista);
    try { localStorage.setItem("jarvis:catture-pronte", JSON.stringify(lista)); } catch {}
  }
  function scartaSuggerita(testo) {
    try {
      const v = JSON.parse(localStorage.getItem("jarvis:pronte-scartate") || "[]");
      localStorage.setItem("jarvis:pronte-scartate", JSON.stringify([...(Array.isArray(v) ? v : []), normalizza(testo)].slice(-50)));
    } catch {}
    setSuggerite((prev) => prev.filter((x) => normalizza(x.testo) !== normalizza(testo)));
  }
  // Chiesto solo quando la cattura è un evento che di solito richiede un
  // biglietto (classify.js, richiedeDocumento) — non per ogni appuntamento.
  const [ticketPrompt, setTicketPrompt] = useState(null); // { appointmentId, eventTitle } | null
  // "Limbo di classificazione a bassa confidenza": Jarvis ha scritto già
  // in una destinazione, ma non era sicuro — offre di spostarla, non
  // blocca la cattura per chiedere prima (Telegram non avrebbe come
  // rispondere a un blocco così).
  const [movePrompt, setMovePrompt] = useState(null); // { text, oldDestinazione, oldRecordId, newDestinazione } | null
  const [moveStatus, setMoveStatus] = useState("idle");
  // Jarvis non prenota un tavolo per davvero da nessuna parte (nessuna
  // API di prenotazione reale a disposizione) — prepara solo un
  // promemoria pronto, per non lasciare la cena senza nessuno che se ne
  // ricordi di chiamare.
  const [bookingPrompt, setBookingPrompt] = useState(null); // { title } | null
  const [bookingStatus, setBookingStatus] = useState("idle");
  const [callState, setCallState] = useState("idle"); // idle | confirm | calling | started | error
  const [callError, setCallError] = useState(null);
  // Solo un link di ricerca pronto (Google Voli) — niente API di volo né
  // automazione, la scelta della tratta/tariffa resta sempre umana.
  const [flightPrompt, setFlightPrompt] = useState(null); // { url } | null
  // Tre link di ricerca pronti (voli, hotel, cose da fare) per un viaggio
  // di più giorni — mai un itinerario costruito da sola: le scelte vere
  // (quale volo, quale hotel) restano tutte umane.
  const [tripPrompt, setTripPrompt] = useState(null); // { flightUrl, hotelUrl, activitiesUrl } | null
  // Una nota dettata di getto può contenere più di una cosa — mai divisa
  // in automatico: solo proposta, con la lista di quello che si è capito,
  // prima di registrare qualunque cosa.
  const [multiCapturePrompt, setMultiCapturePrompt] = useState(null); // { fragments, original } | null
  const [multiCaptureStatus, setMultiCaptureStatus] = useState("idle"); // idle | saving
  const [ticketStatus, setTicketStatus] = useState("idle"); // idle | uploading | done | error
  // Mentre scegli il file la domanda non deve sparire da sola: se spariva, il file scelto veniva perso senza un avviso.
  const [scegliendoFile, setScegliendoFile] = useState(false);
  const recognitionRef = useRef(null);
  // La registrazione vocale del browser (continuous=false) finisce da sola
  // a ogni pausa — questi due ref lasciano l'effetto di setup (montato una
  // sola volta) chiamare sempre l'INVIO PIÙ RECENTE con il TESTO PIÙ
  // RECENTE, non quello della primissima resa del componente: "parliamo
  // direttamente" (chiesto dall'utente) vuol dire nessun tocco su Invio a
  // ogni frase, non solo alla prima.
  const textRef = useRef("");
  textRef.current = text;
  const handleSendRef = useRef(() => {});
  handleSendRef.current = handleSend; // handleSend è una function declaration, sollevata: si può assegnare qui
  const resetTimerRef = useRef(null);
  const askAbortRef = useRef(null);
  const turnoRef = useRef(null);
  const [dialogoMac, setDialogoMac] = useState(false);
  const [statoVoceMac, setStatoVoceMac] = useState("");
  const [voceMacPronta, setVoceMacPronta] = useState(false);
  const [menuVoceAperto, setMenuVoceAperto] = useState(false);
  const menuVoceRef = useRef(null);
  const dialogoHistoryRef = useRef({ turns: [], fino: 0 });
  const voceV2Ref = useRef(null);
  const codaVoceV2Ref = useRef(null);
  const turnoV2AttivoRef = useRef({ id: null, domanda: "", agenteId: "", lettura: "", storia: [], completata: false });
  const confermaVocaleRef = useRef(null);
  const multiCapturePromptRef = useRef(null);
  const esecutoreAzioniRef = useRef(null);
  if (!esecutoreAzioniRef.current) esecutoreAzioniRef.current = creaEsecutoreAzioniBarra();
  const [attesaConfermaVoce, setAttesaConfermaVoce] = useState("");
  const [batteriaMac, setBatteriaMac] = useState(null);
  const [miniHudMac, setMiniHudMac] = useState(false);

  // Modalità mani libere ("Ehi Jarvis") — preferenza di questo telefono
  // (vedi ScreenSettings.js), non del profilo. statusRef e speakingRef
  // lasciano l'ascolto ambientale (impostato una volta sola, sotto)
  // leggere sempre il valore più recente senza doverlo ricreare a ogni
  // cambio di stato — ricrearlo ogni volta vorrebbe dire fermare e
  // riavviare il microfono ambientale in continuazione.
  const [handsFree, setHandsFree] = useState(APP.id === "jarvis");
  const voceV2Ponte = typeof window !== "undefined" && APP.id === "jarvis" && window.jarvisVoceV2 === 1
    ? window.webkit?.messageHandlers?.voceV2 || null
    : null;
  const mac = typeof window !== "undefined" && APP.id === "jarvis" && !voceV2Ponte ? window.webkit?.messageHandlers?.jarvisMac : null;

  // I suggerimenti dopo una cattura (prenota, voli, biglietto, sposta) non
  // devono restare lì all'infinito: dopo 20 secondi spariscono da soli, a
  // meno che stia succedendo qualcosa (caricamento, chiamata in corso).
  const anyPrompt = Boolean(ticketPrompt || movePrompt || bookingPrompt || flightPrompt || tripPrompt);
  const promptBusy =
    ticketStatus === "uploading" || (scegliendoFile && Boolean(ticketPrompt)) || moveStatus === "moving" || bookingStatus === "saving" || callState === "confirm" || callState === "calling";
  useEffect(() => {
    if (!anyPrompt || promptBusy) return undefined;
    const t = setTimeout(() => {
      setTicketPrompt(null);
      setMovePrompt(null);
      setBookingPrompt(null);
      setFlightPrompt(null);
      setTripPrompt(null);
    }, 20000);
    return () => clearTimeout(t);
  }, [anyPrompt, promptBusy, ticketPrompt, movePrompt, bookingPrompt, flightPrompt, tripPrompt]);
  const handsFreeRef = useRef(false);
  handsFreeRef.current = handsFree;
  const statusRef = useRef(status);
  statusRef.current = status;
  const speakingRef = useRef(false);
  const [avvisoVoce, setAvvisoVoce] = useState("");
  const [seguito, setSeguito] = useState(null);
  const [parlando, setParlando] = useState(false);
  const seguitoRef = useRef(null);
  seguitoRef.current = seguito;
  const [inPausa, setInPausa] = useState(false);
  const [dialogo, setDialogo] = useState(false);
  const wakeStopRef = useRef(() => {});
  const inputRef = useRef(null);
  const pulseTimerRef = useRef(null);
  const ticketFileRef = useRef(null);
  const chipTouchXRef = useRef(0);

  // L'orb della Home (il cervello) legge lo stato della cattura: mentre
  // ascolta i segnali corrono verso il nucleo, mentre elabora si fanno
  // fitti, a cattura salvata parte l'onda. Solo un evento: nessun legame
  // diretto tra i due componenti.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("jarvis:orb-state", { detail: status }));
  }, [status]);

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") {
        voceV2Ref.current?.ferma();
        codaVoceV2Ref.current?.cancel();
        turnoRef.current?.fine();
        askAbortRef.current?.abort();
        stopSpeaking();
        setAnswer(null);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Un clic su Jarvis (JarvisOrb) porta dritto qui — non solo lo mette a
  // fuoco, un breve bagliore fa capire che è stato lui a chiamare
  // l'attenzione sulla barra, non un caso.
  useEffect(() => {
    function onFocusCapture(e) {
      // Con un testo nel dettaglio (es. dal "+" del calendario: "Appuntamento
      // giovedì 18 ") lo si mette già scritto, cursore in fondo.
      const preset = e?.detail?.text;
      if (typeof preset === "string") {
        setText(preset);
        requestAnimationFrame(() => inputRef.current?.setSelectionRange(preset.length, preset.length));
      }
      inputRef.current?.focus();
      setPulsing(true);
      clearTimeout(pulseTimerRef.current);
      pulseTimerRef.current = setTimeout(() => setPulsing(false), 900);
    }
    window.addEventListener("jarvis:focus-capture", onFocusCapture);
    return () => {
      window.removeEventListener("jarvis:focus-capture", onFocusCapture);
      clearTimeout(pulseTimerRef.current);
      clearTimeout(resetTimerRef.current);
      clearTimeout(undoTimerRef.current);
      askAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (APP.id !== "jarvis") return undefined;
    function onProvaVoceLocale() {
      setResultLabel("Preparo la voce locale…");
      clearTimeout(resetTimerRef.current);
      provaVoceLocale((esito) => {
        setResultLabel(esito === "ok" ? "Voce locale attiva" : "Voce locale non disponibile");
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(() => setResultLabel(null), 4000);
      });
    }
    window.addEventListener("jarvis:prova-voce-locale", onProvaVoceLocale);
    return () => window.removeEventListener("jarvis:prova-voce-locale", onProvaVoceLocale);
  }, []);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = "it-IT";
    recognition.interimResults = true;
    recognition.continuous = false;

    // "continuous=false" dovrebbe far finire da sé l'ascolto a una pausa
    // (chiamando "onend" da solo) — ma su alcuni telefoni (Android in
    // particolare) non lo fa mai, o ci mette moltissimo: il microfono
    // restava acceso all'infinito, e con lui l'invio automatico (che
    // parte proprio da "onend") non scattava mai. Questo timer non
    // dipende dal browser: un po' di silenzio dopo l'ultima parola
    // sentita, e fermiamo noi l'ascolto — "onend" arriva comunque subito
    // dopo una .stop(), quello è affidabile ovunque.
    let silenceTimer = null;
    function armSilenceTimer() {
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        try { recognition.stop(); } catch {}
      }, 1600);
    }

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join("");
      setText(transcript);
      armSilenceTimer();
      // l'orb della Home fa salire la sua corona di barre a ogni parola
      // riconosciuta: si muove con la voce vera, non a caso
      window.dispatchEvent(new Event("jarvis:orb-voice"));
    };

    recognition.onend = () => {
      if (silenceTimer) { clearTimeout(silenceTimer); silenceTimer = null; }
      setStatus((current) => {
        if (current !== "listening") return current;
        // Pausa naturale (non il tocco sul microfono, che porta già lo
        // stato a "idle" prima che questo scatti — vedi toggleMic): con
        // del testo dentro, invia da solo. Rimandato a dopo questo
        // aggiornamento — un altro giro di stato non deve partire da
        // dentro l'updater di questo.
        if (textRef.current.trim()) {
          queueMicrotask(() => handleSendRef.current());
          return current;
        }
        return "idle";
      });
    };

    recognition.onerror = (e) => {
      if (silenceTimer) { clearTimeout(silenceTimer); silenceTimer = null; }
      setStatus("idle");
      // "aborted" è il tocco stesso che ferma l'ascolto (recognition.stop()
      // in toggleMic) — non un errore da segnalare. Il resto (permesso
      // negato, rete assente, nessun microfono) prima spariva senza
      // spiegazione: l'utente vedeva solo tornare la barra a riposo.
      if (e.error === "aborted") return;
      const message = e.error === "not-allowed" || e.error === "service-not-allowed"
        ? "Permesso al microfono negato"
        : e.error === "no-speech"
        ? "Non ho sentito niente — riprova"
        : "Microfono non disponibile — scrivi pure";
      setResultLabel(message);
      setStatus("error");
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        setStatus("idle");
        setResultLabel(null);
      }, 2200);
    };

    recognitionRef.current = recognition;
    return () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      recognition.stop();
    };
  }, []);

  // Punto d'ingresso per un Comando Apple (o qualunque link esterno):
  // ?voice=1 apre già in ascolto, senza dover prima toccare il microfono a
  // mano. Ripulisce subito l'URL — un "indietro" o un refresh non deve
  // riattivare il microfono da solo.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("voice") !== "1") return;
    window.history.replaceState({}, "", window.location.pathname);
    inputRef.current?.focus();
    toggleMic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => clearTimeout(resetTimerRef.current), []);

  // Legge la preferenza al montaggio e resta sincronizzato se viene
  // cambiata da ScreenSettings (schede diverse, stesso browser).
  useEffect(() => {
    if (APP.id === "jarvis") return;
    function sync() {
      try { setHandsFree(localStorage.getItem("jarvis:hands-free") === "1"); } catch {}
    }
    sync();
    window.addEventListener("jarvis:hands-free-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("jarvis:hands-free-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // L’ascolto ambientale lascia subito il microfono alla voce, alla dettatura
  // manuale e alle conversazioni aperte in una finestra dedicata.
  useEffect(() => {
    function voce(e) {
      speakingRef.current = Boolean(e.detail);
      if (e.detail) wakeStopRef.current();
      setParlando(Boolean(e.detail));
    }
    window.addEventListener("jarvis:orb-speaking", voce);
    return () => window.removeEventListener("jarvis:orb-speaking", voce);
  }, []);

  useEffect(() => {
    if (!handsFree) { setSeguito(null); setInPausa(false); return; }
    function controlla() {
      const sospeso = (!mac && !voceV2Ponte && document.hidden) || Boolean(document.querySelector(".live-overlay, .jm[role=dialog]"));
      if (sospeso) { wakeStopRef.current(); voceV2Ref.current?.ferma(); setSeguito(null); }
      setDialogo(sospeso);
    }
    controlla();
    const observer = new MutationObserver(controlla);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("visibilitychange", controlla);
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", controlla); };
  }, [handsFree]);

  useEffect(() => {
    if (!seguito) return;
    mac?.postMessage({ azione: "seguito", id: "barra" });
    const timer = setTimeout(() => setSeguito(null), Math.max(0, seguito.fino - Date.now()));
    return () => clearTimeout(timer);
  }, [seguito]);

  // Conferma locale e breve: nessun modello, nessuna voce che rientri nel microfono.
  const suonoRef = useRef(null);
  useEffect(() => {
    if (!handsFree || inPausa) return;
    function prepara() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        suonoRef.current ||= new Audio();
        if (suonoRef.current.state === "suspended") suonoRef.current.resume().catch(() => {});
      } catch {} // il segnale visivo resta disponibile
    }
    if (navigator.userActivation?.hasBeenActive) prepara();
    window.addEventListener("pointerup", prepara);
    window.addEventListener("keydown", prepara);
    return () => {
      window.removeEventListener("pointerup", prepara);
      window.removeEventListener("keydown", prepara);
      suonoRef.current?.close().catch(() => {});
      suonoRef.current = null;
    };
  }, [handsFree, inPausa]);

  useEffect(() => {
    if (dialogo || inPausa || !handsFree || status === "listening") turnoRef.current?.fine();
  }, [dialogo, inPausa, handsFree, status]);
  useEffect(() => () => turnoRef.current?.fine(), []);

  useEffect(() => {
    if (!menuVoceAperto) return undefined;
    function onOutside(e) {
      if (menuVoceRef.current && !menuVoceRef.current.contains(e.target)) setMenuVoceAperto(false);
    }
    function onEsc(e) {
      if (e.key === "Escape") setMenuVoceAperto(false);
    }
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, [menuVoceAperto]);

  const haVoceV2 = Boolean(voceV2Ponte);
  useEffect(() => {
    const ponte = typeof window !== "undefined" && APP.id === "jarvis" && window.jarvisVoceV2 === 1
      ? window.webkit?.messageHandlers?.voceV2 || null
      : null;
    if (!ponte) { setVoceMacPronta(false); return undefined; }
    setVoceMacPronta(true);
    const conn = collegaVoceMacV2({
      ponte,
      eventi: window,
      onStato: ({ stato }) => {
        setStatoVoceMac(stato || "");
        window.dispatchEvent(new CustomEvent("jarvis:orb-speaking", { detail: stato === "parla" }));
        window.dispatchEvent(new CustomEvent("jarvis:orb-state", {
          detail: stato === "pensa" ? "processing" : stato === "ascolta" ? "listening" : "idle",
        }));
        window.dispatchEvent(new CustomEvent("jarvis:voce-stato", {
          detail: { stato: stato || "attesa", agenteId: turnoV2AttivoRef.current.agenteId || "generale" },
        }));
        setInPausa(stato === "pausa");
        setDialogoMac(stato === "pensa" || stato === "parla" || stato === "ascolta");
        if (stato === "attesa" || stato === "pausa") {
          turnoV2AttivoRef.current = { id: null, domanda: "", agenteId: "", lettura: "", storia: [], completata: false };
          dialogoHistoryRef.current = { turns: [], fino: 0 };
        }
      },
      onParlato: ({ turnoId, testo }) => {
        const cur = turnoV2AttivoRef.current;
        if (!cur.id || cur.id !== turnoId || !testo) return;
        cur.lettura = `${cur.lettura} ${testo}`.trim().slice(-700);
      },
      onFerma: ({ turnoId }) => {
        const cur = turnoV2AttivoRef.current;
        if (turnoId && cur.id && cur.id !== turnoId) return;
        askAbortRef.current?.abort();
        codaVoceV2Ref.current?.cancel();
        codaVoceV2Ref.current = null;
        if (cur.id && cur.agenteId && !cur.completata) {
          dialogoHistoryRef.current = {
            turns: contestoVoce(cur.storia, cur.domanda, cur.lettura, cur.agenteId),
            fino: Date.now() + 10 * 60 * 1000,
          };
        }
        setStatus("idle");
      },
      onDomanda: ({ turnoId, testo, continua }) => {
        if (!turnoId || !testo) return;
        if (document.querySelector(".live-overlay, .jm[role=dialog]")) {
          conn.ferma();
          return;
        }
        const attesa = confermaVocaleRef.current;
        const multi = multiCapturePromptRef.current;
        const prec = continua ? (turnoV2AttivoRef.current.domanda || dialogoHistoryRef.current.turns.at(-1)?.q || "") : "";
        const instradamento = instradaTurnoVoce({
          testo,
          continua,
          precedente: prec,
          multiFragments: multi?.fragments || null,
          confermaMeta: attesa?.meta || null,
        });
        if (instradamento.azione === "ignora") return;
        if (instradamento.azione === "pausa") {
          confermaVocaleRef.current = null;
          setAttesaConfermaVoce("");
          setMultiCapturePrompt(null);
          conn.impostaPausa(true);
          return;
        }
        if (instradamento.azione === "fine") {
          conn.ferma();
          return;
        }
        if (instradamento.azione === "multi-esegui") {
          confermaVocaleRef.current = null;
          setAttesaConfermaVoce("");
          Promise.resolve(handleMultiCaptureConfirm(instradamento.fragments)).then((res) => {
            if (res?.saltata) return;
            const msg = res?.falliti?.length
              ? (res.offline ? "Rete assente, riprova appena torni online." : "Alcune attività non si sono salvate.")
              : (instradamento.tipoSeguito === "parziale" ? "Fatto, ho registrato solo quella scelta." : "Fatto, salvate tutte.");
            inviaBreveVoceV2(turnoId, msg);
          }).catch(() => {
            inviaBreveVoceV2(turnoId, "Non sono riuscito a completare l'operazione.");
          });
          return;
        }
        if (instradamento.azione === "multi-annulla") {
          confermaVocaleRef.current = null;
          setAttesaConfermaVoce("");
          setMultiCapturePrompt(null);
          inviaBreveVoceV2(turnoId, "Va bene, annullato.");
          return;
        }
        if (instradamento.azione === "conferma-si") {
          confermaVocaleRef.current = null;
          setAttesaConfermaVoce("");
          Promise.resolve(attesa?.onConferma?.()).then(() => {
            inviaBreveVoceV2(turnoId, attesa?.testoSi || "Fatto.");
          }).catch(() => {
            inviaBreveVoceV2(turnoId, "Non sono riuscito a completare l'operazione.");
          });
          return;
        }
        if (instradamento.azione === "conferma-no") {
          confermaVocaleRef.current = null;
          setAttesaConfermaVoce("");
          attesa?.onAnnulla?.();
          inviaBreveVoceV2(turnoId, attesa?.testoNo || "Va bene, annullato.");
          return;
        }
        if (instradamento.chiudiSospesi) {
          confermaVocaleRef.current = null;
          setAttesaConfermaVoce("");
          setMultiCapturePrompt(null);
        }
        setSeguito(null);
        setText(instradamento.frase);
        handleSendRef.current(instradamento.frase, true, Boolean(continua), turnoId);
      },
    });
    voceV2Ref.current = conn;
    return () => {
      codaVoceV2Ref.current?.cancel();
      codaVoceV2Ref.current = null;
      voceV2Ref.current = null;
      conn.scollega();
    };
  }, [haVoceV2]);

  useEffect(() => {
    const applica = (raw) => {
      const s = statoBatteria(raw);
      setBatteriaMac(s);
      if (s?.allarme) document.documentElement.dataset.batteria = "critica";
      else delete document.documentElement.dataset.batteria;
    };
    if (window.jarvisBatteria) applica(window.jarvisBatteria);
    const onBat = (e) => applica(e?.detail || window.jarvisBatteria);
    const onHud = (e) => setMiniHudMac(Boolean(e?.detail?.attivo));
    window.addEventListener("jarvis:batteria-mac", onBat);
    window.addEventListener("jarvis:mini-hud-mac", onHud);
    return () => {
      window.removeEventListener("jarvis:batteria-mac", onBat);
      window.removeEventListener("jarvis:mini-hud-mac", onHud);
      delete document.documentElement.dataset.batteria;
    };
  }, []);

  useEffect(() => {
    if (!miniHudMac) return;
    const espanso = Boolean(answer || menuVoceAperto || multiCapturePrompt || movePrompt || emailDraft);
    const medio = Boolean(resultLabel);
    const altezza = espanso ? 256 : medio ? 104 : 64;
    voceV2Ref.current?.ridimensionaHud?.(altezza);
  }, [miniHudMac, answer, menuVoceAperto, multiCapturePrompt, movePrompt, emailDraft, resultLabel]);

  multiCapturePromptRef.current = multiCapturePrompt;

  const prontoAscolto = !voceV2Ponte && !dialogoMac && handsFree && !inPausa && status === "idle" && !text && !parlando && !dialogo;
  const ascoltoMacV2Attivo = Boolean(voceV2Ponte && !inPausa && !dialogoMac && status === "idle" && !text && !dialogo);
  useEffect(() => {
    setAvvisoVoce("");
    if (!prontoAscolto) return;
    const SR = mac ? riconoscitoreMac(window, mac) : window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setAvvisoVoce("Ascolto non supportato dal browser"); return; }
    const stop = avviaAscolto({
      SR, nome: APP.nome, stato: setAvvisoVoce,
      attesaFinaleMs: mac ? 350 : 1600,
      heartbeatMs: mac ? 0 : 45000,
      richiamo: () => {
        const audio = suonoRef.current;
        if (audio?.state !== "running") return;
        const t = audio.currentTime;
        const nota = audio.createOscillator(), volume = audio.createGain();
        nota.frequency.setValueAtTime(660, t);
        nota.frequency.exponentialRampToValueAtTime(880, t + 0.12);
        volume.gain.setValueAtTime(0, t);
        volume.gain.linearRampToValueAtTime(0.055, t + 0.015);
        volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
        nota.connect(volume).connect(audio.destination);
        nota.start(t);
        nota.stop(t + 0.18);
      },
      consentito: () => handsFreeRef.current && statusRef.current === "idle" && !textRef.current &&
        (mac || !document.hidden) && !speakingRef.current && !document.querySelector(".live-overlay, .jm[role=dialog]"),
      precedente: () => seguitoRef.current?.fino > Date.now() ? seguitoRef.current.domanda : null,
      invia: (frase, continua) => {
        setSeguito(null);
        setText(frase);
        handleSendRef.current(frase, true, continua);
      },
      sospendi: () => { setSeguito(null); setInPausa(true); },
      rivedi: frase => {
        setSeguito(null);
        setText(frase);
        setResultLabel("Correzione incerta. Controlla il testo prima di inviare.");
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(() => setResultLabel(null), 5000);
      },
    });
    wakeStopRef.current = stop;
    return stop;
  }, [prontoAscolto]);

  // Push-to-talk da tastiera (desktop): Spazio tenuto premuto attiva il
  // microfono, il rilascio lo ferma e invia — solo quando non c'è niente
  // di preciso a fuoco (activeElement === body), altrimenti Spazio
  // resterebbe quello che è già ovunque nel sito: uno spazio se stai
  // scrivendo, l'attivazione di un pulsante se ne hai uno a fuoco. Su
  // telefono lo status quo resta il tocco sul microfono — non c'è una
  // tastiera fisica da tenere premuta.
  useEffect(() => {
    function isIdleFocus() {
      const el = document.activeElement;
      return !el || el === document.body;
    }
    function onKeyDown(e) {
      if (e.code !== "Space" || !isIdleFocus()) return;
      // Va bloccato ad OGNI ripetizione tenendo premuto, non solo alla
      // prima — un tasto tenuto giù manda giù pagina intera, non un
      // singolo keydown: bloccare solo quello ripetuto lo lasciava passare.
      e.preventDefault();
      if (e.repeat) return;
      startListening();
    }
    function onKeyUp(e) {
      if (e.code !== "Space" || !isIdleFocus()) return;
      stopListening();
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  function startListening() {
    const recognition = recognitionRef.current;
    if (!recognition) {
      // Niente SpeechRecognition in questo browser (Firefox, Safari senza
      // il flag) — prima il tocco sul microfono non faceva letteralmente
      // niente, senza nessun segnale che il problema è il browser e non
      // un tocco a vuoto.
      setResultLabel("Il tuo browser non supporta la voce — scrivi pure");
      setStatus("error");
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        setStatus("idle");
        setResultLabel(null);
      }, 2200);
      return;
    }
    if (status === "listening") return;
    voceV2Ref.current?.ferma();
    codaVoceV2Ref.current?.cancel();
    turnoRef.current?.fine();
    askAbortRef.current?.abort();
    stopSpeaking();
    unlockAudioPlayback(); // dentro un vero tocco: sblocca la voce per tutta la sessione
    // Ferma SUBITO l'ascolto ambientale (mani libere), non aspettare
    // l'effetto che lo farebbe comunque un attimo dopo — i browser
    // reggono un solo riconoscimento vocale attivo alla volta, i due
    // in contemporanea anche solo per un istante bastano a rompere
    // entrambi (capiva le parole ma poi non succedeva niente, scoperto
    // testando con la modalità mani libere ancora accesa).
    wakeStopRef.current();
    setText("");
    setStatus("listening");
    try {
      recognition.start();
    } catch {
      setStatus("idle");
    }
  }

  // Ferma l'ascolto senza decidere se inviare — quella scelta è già dentro
  // recognition.onend (c'è del testo? invialo; altrimenti torna a riposo),
  // così il pulsante del microfono e il rilascio di Spazio (push-to-talk)
  // si comportano allo stesso identico modo.
  function stopListening() {
    if (status !== "listening") return;
    recognitionRef.current?.stop();
  }

  function toggleMic() {
    if (voceV2Ref.current) {
      voceV2Ref.current.impostaPausa(!inPausa);
      setMenuVoceAperto(false);
      return;
    }
    if (inPausa) {
      setInPausa(false);
      return;
    }
    if (status === "listening") stopListening();
    else startListening();
  }

  const [memoriaDisponibile, setMemoriaDisponibile] = useState(false);
  useEffect(() => {
    setMemoriaDisponibile(Boolean(window.webkit?.messageHandlers?.memoriaMac));
  }, []);

  async function usaMemoria(comando, daRisposta = false) {
    if (status === "processing") return;
    const ponte = window.webkit?.messageHandlers?.memoriaMac;
    if (!ponte) return;
    clearTimeout(resetTimerRef.current);
    setStatus("processing");
    try {
      const risultato = await ponte.postMessage(comando);
      if (risultato?.locale) {
        setAnswer(null);
        setText("");
        return;
      }
      if (risultato?.assente) {
        setAnswerAgent("Obsidian · Sul Mac");
        setAnswer("Nessuna nota pertinente trovata. Premi Memoria per sfogliare le fonti o riformula la domanda.");
        return;
      }
      if (risultato?.fonte && risultato?.estratto) {
        const res = await fetch("/api/memoria-locale", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-jarvis-preview": "confirmed" },
          body: JSON.stringify({ domanda: comando.testo, fonte: risultato.fonte, estratto: risultato.estratto }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.risposta) throw new Error("risposta memoria fallita");
        setAnswerAgent(`Obsidian · ${data.fonte}`);
        setAnswer(data.risposta);
        setText("");
        return;
      }
      if (risultato?.stato) {
        if (daRisposta) {
          setResultLabel(risultato.stato);
          resetTimerRef.current = setTimeout(() => setResultLabel(null),3000);
        } else {
          setAnswerAgent("Obsidian · Sul Mac");
          setAnswer(risultato.stato);
          if (risultato.salvato) setText("");
        }
      }
    } catch {
      setAnswerAgent("Obsidian");
      setAnswer("Operazione non riuscita. Controlla la sessione e riprova.");
    } finally { setStatus("idle"); }
  }

  function inviaBreveVoceV2(turnoId, testoBreve) {
    if (!turnoId || !voceV2Ref.current) return false;
    const coda = creaCodaTestoVoce({ inviaPezzo: (t) => voceV2Ref.current?.inviaFrase(turnoId, t) });
    coda.push(testoBreve);
    coda.finish();
    voceV2Ref.current.fineRisposta(turnoId);
    return true;
  }

  async function handleSend(detto, ambientale = false, continua = false, voceV2TurnoId = null) {
    const value = (typeof detto === "string" ? detto : text).trim();
    if (!value || (status === "processing" && !continua && !voceV2TurnoId)) return;
    // Mark XII: seguito parziale anche scrivendo nella barra ("Solo la seconda alle nove")
    if (!voceV2TurnoId && multiCapturePromptRef.current?.fragments?.length) {
      const seguito = applicaSeguitoMultiAzione(multiCapturePromptRef.current.fragments, value);
      if (seguito.tipo === "parziale" || seguito.tipo === "tutte") {
        setText("");
        await handleMultiCaptureConfirm(seguito.fragments);
        return;
      }
      if (seguito.tipo === "annulla") {
        setText("");
        confermaVocaleRef.current = null;
        setAttesaConfermaVoce("");
        setMultiCapturePrompt(null);
        setResultLabel("Annullato");
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(() => setResultLabel(null), 2000);
        return;
      }
      // Cambio argomento: chiude la multi-cattura senza eseguirla
      confermaVocaleRef.current = null;
      setAttesaConfermaVoce("");
      setMultiCapturePrompt(null);
    }
    const memoria = !ambientale && !continua && window.webkit?.messageHandlers?.memoriaMac && comandoMemoria(value);
    if (memoria) return usaMemoria(memoria);
    if (!ambientale && !continua && window.jarvisMemoriaIX && window.webkit?.messageHandlers?.memoriaMac) {
      const fatto = !getPrivacyMode() && !escludiDialogo(value) && (!window.jarvisRicordiDialogo || !/[.!?]\s+\S/.test(value)) && fattoConversazione(value);
      if (fatto) return usaMemoria(fatto);
      if (domandaPersonale(value)) return usaMemoria({modo:"locale",testo:value});
    }
    turnoRef.current?.fine();
    // Jarvis reagisce nell'istante in cui premi invio, non quando torna
    // la risposta del server — quel giro (classificazione o domanda) può
    // metterci mezzo secondo buono, un ritardo che si sente.
    setSeguito(null);
    stopSpeaking();
    notifyActivity();

    // "Compra latte, uova" / "Lista: pane" → dritto nella lista della
    // spesa, senza modello: un alimento non ha bisogno di essere capito,
    // solo scritto. Più cose separate da virgola diventano più righe.
    const shoppingMatch = value.match(/^(?:compra|lista(?: della spesa)?)\s*:?\s+(.+)$/i);
    if (shoppingMatch && !continua) {
      setStatus("processing");
      const names = shoppingMatch[1].split(/\s*,\s*|\s+e\s+/).map((n) => n.trim()).filter(Boolean);
      try {
        for (const name of names) {
          const res = await fetch("/api/health/shopping-list", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          });
          if (!res.ok) throw new Error("scrittura fallita");
        }
        setResultLabel(`🛒 In lista: ${names.join(", ")}`);
        setStatus("done");
        setText("");
        notifyCapture();
        if (!inviaBreveVoceV2(voceV2TurnoId, "Aggiunto alla lista della spesa. " + names.join(", "))) {
          if (ambientale) speakSmart("Aggiunto alla lista della spesa. " + names.join(", "));
          else speakSmart(`Added to the shopping list: ${names.join(", ")}.`, { lingua: "en" });
        }
      } catch {
        setResultLabel("Non sono riuscito ad aggiungere alla lista — riprova");
        setStatus("error");
        if (!inviaBreveVoceV2(voceV2TurnoId, "Non sono riuscito ad aggiornare la lista.")) {
          if (ambientale) speakSmart("Non sono riuscito ad aggiornare la lista.");
          else speakSmart("I couldn't add that to the list, try again.", { lingua: "en" });
        }
      }
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        setStatus("idle");
        setResultLabel(null);
      }, 2200);
      return;
    }

    // Comandi rapidi personalizzati (0 ms, zero rete/AI): funziona anche per frasi che non sono domande.
    try {
      const pzRaw = localStorage.getItem(PERSONALIZZA_STORAGE_KEY);
      const pz = pzRaw ? validaPersonalizza(JSON.parse(pzRaw)) : null;
      const rapido = abbinaComandoRapido(value, pz?.comandi);
      if (rapido) {
        setText("");
        setStatus("idle");
        setAnswerAgent("⚡ Comando rapido");
        setAnswer(rapido.risposta);
        if (ambientale) speakSmart(rapido.risposta);
        return;
      }
    } catch {}

    if (continua || (ambientale ? !sembraCatturaParlata(value) : isQuestion(value))) {
      askAbortRef.current?.abort();
      const ac = new AbortController();
      askAbortRef.current = ac;
      setStatus("processing");
      setAnswer(null);
      let acc = "";
      const storiaAttiva = Date.now() <= dialogoHistoryRef.current.fino ? dialogoHistoryRef.current.turns : [];
      let turno, agenteId = "", lettura = "", codaV2 = null;
      if (voceV2TurnoId && voceV2Ref.current) {
        setText("");
        codaV2 = creaCodaTestoVoce({ inviaPezzo: (t) => voceV2Ref.current?.inviaFrase(voceV2TurnoId, t) });
        codaVoceV2Ref.current = codaV2;
        turnoV2AttivoRef.current = { id: voceV2TurnoId, domanda: value, agenteId: "", lettura: "", storia: storiaAttiva, completata: false };
      } else if (ambientale && mac && window.jarvisDialogoMac === 1) {
        wakeStopRef.current();
        setText("");
        setDialogoMac(true);
        const interrompi = () => {
          ac.abort();
          stopSpeaking();
          setStatus("idle");
        };
        turno = apriTurno({
          ponte: mac, eventi: window, interrompi,
          chiudi: esito => {
            if (turnoRef.current !== turno) return;
            turnoRef.current = null;
            setDialogoMac(false);
            interrompi();
            if (esito.tipo === "dialogo") {
              // Anche se la risposta era in corso, conserva il contesto del turno.
              if (agenteId) {
                dialogoHistoryRef.current = {
                  turns: contestoVoce(storiaAttiva, value, lettura, agenteId),
                  fino: Date.now() + 10 * 60 * 1000,
                };
              }
              handleSendRef.current(seguitoVoce(esito.testo, value), true, true);
            } else {
              dialogoHistoryRef.current = {turns: [], fino: 0};
              if (esito.tipo === "pausa") setInPausa(true);
            }
          }
        });
        turnoRef.current = turno;
      }
      const speaker = codaV2 || (ambientale
        ? createSpeechStream({
            lingua: "it",
            onFrase: testo => {
              if (!turno || ac.signal.aborted) return;
              lettura = (lettura + " " + testo).slice(-700);
              turno.lettura(testo);
            },
            onEnd: () => {
              if (turno) {
                if (!ac.signal.aborted) turno.ascolta();
                return;
              }
              if (!ac.signal.aborted && handsFreeRef.current && (mac || !document.hidden) &&
                  !document.querySelector(".live-overlay, .jm[role=dialog]") && !textRef.current) {
                setSeguito({ domanda: value, fino: Date.now() + 12000 });
              }
            },
          })
        : null);
      try {
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: value, voce: Boolean(ambientale), history: storiaAttiva }),
          signal: ac.signal,
        });
        if (!res.ok || !res.body) throw new Error("richiesta fallita");
        try { setAnswerAgent(decodeURIComponent(res.headers.get("X-Agente") || "") || null); } catch { setAnswerAgent(null); }
        agenteId = (res.headers.get("X-Agente-Id") || "").trim();
        if (voceV2TurnoId && turnoV2AttivoRef.current.id === voceV2TurnoId) {
          turnoV2AttivoRef.current.agenteId = agenteId;
          window.dispatchEvent(new CustomEvent("jarvis:voce-stato", {
            detail: { stato: "pensa", agenteId: agenteId || "generale" },
          }));
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done || ac.signal.aborted) break;
          const pezzo = decoder.decode(chunk, { stream: true });
          acc += pezzo;
          speaker?.push(pezzo);
          // La barra torna libera al primo pezzo di testo, non a risposta
          // finita: da lì in poi l'attesa si vede sullo schermo e tenere
          // l'input bloccato non protegge più da niente.
          setText("");
          if (!ambientale) setStatus("idle");
          setAnswer(acc);
        }
        if (ac.signal.aborted) { speaker?.cancel(); return; }
        const coda = decoder.decode();
        if (coda) {
          acc += coda;
          speaker?.push(coda);
        }
        const finalAnswer = acc.trim() || "Nessuna risposta.";
        if (!acc.trim()) speaker?.push(finalAnswer);
        setAnswer(finalAnswer);
        if (acc.trim() && !ac.signal.aborted) {
          ricordaDialogo(value,getPrivacyMode()).then(n => {
            if (!n || ac.signal.aborted || getPrivacyMode()) return;
            setResultLabel(n === 1 ? "Un ricordo salvato in Obsidian" : "Due ricordi salvati in Obsidian");
            clearTimeout(resetTimerRef.current);
            resetTimerRef.current = setTimeout(() => setResultLabel(null),3000);
          });
        }
        setText("");
        setStatus("idle");
        if (agenteId) {
          dialogoHistoryRef.current = {
            turns: [...storiaAttiva, { q: value.slice(0, 200), a: finalAnswer.slice(0, 700), agente: agenteId }].slice(-6),
            fino: Date.now() + 10 * 60 * 1000,
          };
        }
        if (ambientale) {
          speaker?.finish();
          if (voceV2TurnoId) {
            if (codaVoceV2Ref.current === codaV2) codaVoceV2Ref.current = null;
            if (turnoV2AttivoRef.current.id === voceV2TurnoId) turnoV2AttivoRef.current.completata = true;
            voceV2Ref.current?.fineRisposta(voceV2TurnoId);
          }
          return;
        }
        if (window.jarvisVoceInPausa) return;
        // Solo a risposta finita, mai sui pezzi che arrivano via via —
        // leggerla a spezzoni sarebbe incomprensibile. Tradotta in inglese
        // solo per la voce (schermo invariato, in italiano) — costo
        // trascurabile (Haiku, pochi decimi di centesimo a domanda). Se la
        // traduzione fallisce, translateToEnglishForSpeech ritorna
        // l'italiano com'era: mai muto per un errore qui.
        fetch("/api/translate-speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: finalAnswer }),
          signal: ac.signal,
        })
          .then((r) => (r.ok ? r.json() : {}))
          .then((d) => { if (!ac.signal.aborted) speakSmart(d.translated || finalAnswer, { lingua: d.translated ? "en" : "it" }); })
          .catch(() => { if (!ac.signal.aborted) speakSmart(finalAnswer); });
      } catch (err) {
        speaker?.cancel();
        if (codaV2 && codaVoceV2Ref.current === codaV2) codaVoceV2Ref.current = null;
        if (ac.signal.aborted || err?.name === "AbortError") return;
        turno?.fine();
        if (voceV2TurnoId) voceV2Ref.current?.errore(voceV2TurnoId, "errore rete");
        // A metà risposta il testo già arrivato resta: cancellarlo per
        // scriverci sopra un errore butterebbe via l'unica cosa utile.
        setAnswer(
          acc.trim()
            ? `${acc.trim()}\n\n— interrotto: riprova.`
            : "Non sono riuscito a rispondere — riprova."
        );
        setStatus("idle");
      }
      return;
    }

    // Sotto questa soglia non vale la pena di un giro in più al modello
    // solo per controllare — è quasi sempre "gelato 15 euro", una cosa
    // sola. Sopra, può essere una nota vocale dettata di getto.
    // (e solo se ci sono segni di più cose: lib/captureTesti.js sembraPiuCose — prima bastava la lunghezza, e ogni frase lunga aspettava due giri)
    if (sembraPiuCose(value)) {
      setStatus("processing");
      try {
        const splitRes = await fetch("/api/capture/split", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: value }),
        });
        const splitData = await splitRes.json();
        if (Array.isArray(splitData.fragments) && splitData.fragments.length > 1) {
          setMultiCapturePrompt({ fragments: splitData.fragments, original: value });
          setStatus("idle");
          const desc = `Ho capito ${splitData.fragments.length} cose diverse`;
          const domanda = testoRichiestaConferma(desc);
          confermaVocaleRef.current = {
            meta: creaAttesaConferma({ descrizione: desc, ttlMs: 30000 }),
            onConferma: () => handleMultiCaptureConfirm(splitData.fragments),
            onAnnulla: () => setMultiCapturePrompt(null),
            testoSi: "Fatto, salvate tutte.",
            testoNo: "Va bene, non le ho salvate.",
          };
          setAttesaConfermaVoce("Di’ «sì» o «no»");
          if (!inviaBreveVoceV2(voceV2TurnoId, domanda) && ambientale) speakSmart(domanda);
          return;
        }
      } catch {
        // Il controllo è un extra, non il percorso principale — se fallisce
        // si prosegue come cattura singola, non si blocca niente.
      }
    }

    await runSingleCapture(value, ambientale, voceV2TurnoId);
  }

  async function runSingleCapture(value, ambientale = false, voceV2TurnoId = null) {
    setStatus("processing");
    clearTimeout(undoTimerRef.current);
    setUndoState(null);
    setTicketPrompt(null);
    setMovePrompt(null);
    setBookingPrompt(null);
    setFlightPrompt(null);
    setTripPrompt(null);
    // Letto dopo, sempre — testo pensato per l'orecchio, non per lo schermo
    // (niente emoji/frecce). In inglese di proposito (vedi
    // SPOKEN_DESTINATION_LABELS): quello scritto sopra (resultLabel) resta
    // in italiano, solo la voce parla inglese.
    let spokenText = null;
    try {
      const res = await fetch("/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value }),
      });
      if (!res.ok) throw new Error("richiesta fallita");
      const data = await res.json();

      if (data.queued) {
        // Senza rete: la cattura è nella coda del telefono e verrà elaborata appena la rete torna.
        setResultLabel("📥 Salvato nel telefono — lo elaboro appena torna la rete");
        setStatus("done");
        setText("");
        inviaBreveVoceV2(voceV2TurnoId, "Salvato sul dispositivo, lo elaboro appena torna la rete.");
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(() => {
          setStatus("idle");
          setResultLabel(null);
        }, 2800);
        return;
      }

      if (data.azione === "elimina") {
        setResultLabel(
          data.trovato
            ? `🗑 Eliminato: ${data.titolo}`
            : data.ambiguo
            ? "Più di uno corrisponde — specifica meglio"
            : "Nessun appuntamento trovato"
        );
        spokenText = data.trovato ? `Deleted: ${data.titolo}.` : data.ambiguo ? "More than one matches, be more specific." : "I couldn't find that appointment.";
      } else if (data.destinazione === "email") {
        if (data.trovato) {
          setEmailDraft({ destinatario: data.destinatario, oggetto: data.oggetto, corpo: data.corpo });
          spokenText = "I've drafted an email — take a look before sending it.";
        } else {
          setResultLabel("Non sono riuscito a scrivere la mail — riprova");
          spokenText = "I couldn't write the email, try again.";
        }
      } else {
        // Jarvis dice quando è incerto (dic 2026, idea 13): se il classificatore era poco sicuro lo scrive accanto alla
        // destinazione, anche quando non c'è un'alternativa in cui spostarla (allora c'è Annulla, o la si sposta dalla scheda).
        const syncNota = data.destinazione === "calendario" && data.googleSync?.etichetta ? ` · ${data.googleSync.etichetta}` : "";
        const label = `→ ${DESTINATION_LABELS[data.destinazione] || data.destinazione}${syncNota}${data.sicurezza === "bassa" ? " · non ne sono sicuro" : ""}`;
        setResultLabel(label);
        if (data.recordId && UNDOABLE_DESTINATIONS.includes(data.destinazione)) {
          clearTimeout(undoTimerRef.current);
          setUndoState({ destinazione: data.destinazione, recordId: data.recordId, label });
          undoTimerRef.current = setTimeout(() => setUndoState(null), 8000);
        }
        spokenText = `Saved to ${SPOKEN_DESTINATION_LABELS[data.destinazione] || data.destinazione}${data.titolo ? `: ${data.titolo}` : ""}.`;
      }
      setStatus("done");
      setText("");
      if (data.destinazione !== "email") {
        notifyCapture();
        const autoMemoria = getPrivacyMode() || escludiDialogo(value) ? null : preparaAutoMemoria(data, value);
        if (autoMemoria && (!window.jarvisRicordiDialogo || data.destinazione !== "memoria")) {
          window.webkit?.messageHandlers?.memoriaMac?.postMessage(autoMemoria).catch(() => {});
        } else if (data.azione !== "elimina" && !["task","calendario","salute","finanze","nutrizione","debiti"].includes(data.destinazione)) {
          void ricordaDialogo(value,getPrivacyMode());
        }
      }
      const confermaIt = data.destinazione === "email"
        ? (data.trovato ? "Bozza pronta. Controllala prima di inviare." : "Non ho potuto preparare la bozza.")
        : confermaParlata(data);
      if (!inviaBreveVoceV2(voceV2TurnoId, confermaIt)) {
        if (ambientale) speakSmart(confermaIt);
        else if (spokenText) speakSmart(spokenText, { lingua: "en" });
      }
      // L'evento è di un tipo che di solito ha un biglietto (concerto,
      // volo...) — lo chiediamo subito, mentre l'evento è ancora fresco
      // in mente, non più tardi da qualche altra parte dell'app.
      if (data.destinazione === "calendario" && data.richiedeDocumento && data.recordId) {
        setScegliendoFile(false);
        setTicketPrompt({ appointmentId: data.recordId, eventTitle: data.titolo });
        setTicketStatus("idle");
      }
      if (data.destinazione === "calendario" && data.richiedePrenotazione && data.recordId) {
        // Se il locale è tra quelli registrati con un telefono, compaiono
        // WhatsApp e Chiama — una lettura sola, solo ora che serve.
        let contact = null;
        try {
          const wanted = String(data.locale || data.titolo || "").trim().toLowerCase();
          if (wanted) {
            const [rs, pr, callCfg] = await Promise.all([
              fetch("/api/restaurants").then((r) => (r.ok ? r.json() : [])),
              fetch("/api/profile?light=1").then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
              fetch("/api/phone/call").then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
            ]);
            const match = (Array.isArray(rs) ? rs : []).find((r) => {
              const n = String(r.name || "").trim().toLowerCase();
              return r.phone && n && (wanted.includes(n) || n.includes(wanted));
            });
            if (match) {
              const phone = normalizePhone(match.phone);
              contact = {
                name: match.name,
                restaurantId: match.id,
                canCall: Boolean(callCfg?.enabled) && Boolean(data.dataOra),
                dateTime: data.dataOra,
                partySize: data.numeroPersone || 2,
                telUrl: `tel:${phone}`,
                waUrl: buildWhatsAppUrl(phone, buildBookingMessage({ dataOra: data.dataOra, numeroPersone: data.numeroPersone, name: pr?.profile?.name })),
              };
            }
          }
        } catch {
          // senza contatto restano i link di sempre
        }
        setBookingPrompt({
          title: data.titolo,
          contact,
          openTableUrl: buildOpenTableUrl({ locale: data.locale, title: data.titolo, dataOra: data.dataOra, numeroPersone: data.numeroPersone }),
          mapsUrl: buildMapsUrl(data.locale, data.titolo),
        });
        setBookingStatus("idle");
        setCallState("idle");
        setCallError(null);
      }
      if (data.destinazione === "calendario" && data.origineVolo && data.destinazioneVolo) {
        setFlightPrompt({
          url: buildFlightSearchUrl({ origine: data.origineVolo, destinazione: data.destinazioneVolo, dataOra: data.dataOra }),
        });
      }
      if (data.destinazione === "calendario" && data.viaggioDestinazione) {
        setTripPrompt({
          destinazione: data.viaggioDestinazione,
          flightUrl: buildFlightSearchUrl({ destinazione: data.viaggioDestinazione, dataOra: data.dataOra }),
          hotelUrl: buildHotelSearchUrl({ destinazione: data.viaggioDestinazione, dataOra: data.dataOra, viaggioFine: data.viaggioFine }),
          activitiesUrl: buildActivitiesSearchUrl(data.viaggioDestinazione),
        });
      }
      if (
        data.sicurezza === "bassa" &&
        data.alternativa &&
        data.recordId &&
        MOVABLE_DESTINATIONS.includes(data.destinazione) &&
        MOVABLE_DESTINATIONS.includes(data.alternativa)
      ) {
        const movePayload = {
          text: value,
          oldDestinazione: data.destinazione,
          oldRecordId: data.recordId,
          newDestinazione: data.alternativa,
        };
        setMovePrompt(movePayload);
        setMoveStatus("idle");
        if (ambientale || voceV2TurnoId) {
          const desc = `Forse va in ${data.alternativa} invece di ${data.destinazione}`;
          confermaVocaleRef.current = {
            meta: creaAttesaConferma({ descrizione: desc, ttlMs: 30000 }),
            onConferma: () => handleMoveConfirm(movePayload),
            onAnnulla: () => setMovePrompt(null),
            testoSi: `Spostato in ${data.alternativa}.`,
            testoNo: `Perfetto, lo lascio in ${data.destinazione}.`,
          };
          setAttesaConfermaVoce(`Spostare in ${data.alternativa}? Di’ «sì» o «no»`);
        }
      }
    } catch {
      setResultLabel("Non sono riuscito a salvarla — riprova");
      setStatus("error");
      if (!inviaBreveVoceV2(voceV2TurnoId, "Non sono riuscito a salvare.")) {
        if (ambientale) speakSmart("Non sono riuscito a salvare.");
        else speakSmart("I couldn't save that, try again.", { lingua: "en" });
      }
    }

    clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      setStatus("idle");
      setResultLabel(null);
    }, 2200);
  }

  function handleTicketNo() {
    setScegliendoFile(false);
    setTicketPrompt(null);
  }

  function handleMoveDismiss() {
    setMovePrompt(null);
  }

  function handleBookingDismiss() {
    setBookingPrompt(null);
  }

  function handleFlightDismiss() {
    setFlightPrompt(null);
  }

  function handleTripDismiss() {
    setTripPrompt(null);
  }

  async function handleMultiCaptureConfirm(overrideFragments = null) {
    const fragments = Array.isArray(overrideFragments) ? overrideFragments : multiCapturePrompt?.fragments;
    if (!fragments?.length || multiCaptureStatus === "saving") return null;
    confermaVocaleRef.current = null;
    setAttesaConfermaVoce("");
    setMultiCaptureStatus("saving");
    const esito = await esecutoreAzioniRef.current.eseguiCattureInFila({ fragments });
    setMultiCaptureStatus("idle");
    if (esito.saltata) return esito;
    setMultiCapturePrompt(null);
    // Quelle non salvate tornano nella barra, così non si perdono e si possono rimandare.
    setText(esito.falliti.join(". "));
    const labelEsito = esito.falliti.length
      ? (esito.offline ? "⚠️ Rete assente — riprova quando torni online" : `⚠️ ${esito.count} di ${esito.totale} registrate`)
      : (esito.totale === 1 ? "✅ 1 attività registrata" : `✅ ${esito.count} di ${esito.totale} registrate`);
    setResultLabel(labelEsito);
    setStatus(esito.falliti.length ? "error" : "done");
    if (esito.falliti.length) avvisaNonSalvato(esito.falliti.length === 1 ? "una cattura" : `${esito.falliti.length} catture`);
    if (esito.count) notifyCapture();
    clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      setStatus("idle");
      setResultLabel(null);
    }, 2400);
    return esito;
  }

  // "No, è una sola cosa" non butta via quello che hai detto — lo registra
  // così com'era, come qualunque altra cattura.
  function handleMultiCaptureDismiss() {
    const original = multiCapturePrompt?.original;
    setMultiCapturePrompt(null);
    if (original) runSingleCapture(original);
  }

  async function handleCallStart() {
    const c = bookingPrompt?.contact;
    if (!c || callState === "calling") return;
    setCallState("calling");
    setCallError(null);
    try {
      const res = await fetch("/api/phone/call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId: c.restaurantId, partySize: c.partySize, dateTime: c.dateTime, confirm: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "non sono riuscito a far partire la chiamata");
      setCallState("started");
    } catch (e) {
      setCallError(e.message);
      setCallState("error");
    }
  }

  async function handleBookingConfirm() {
    if (!bookingPrompt || bookingStatus === "saving") return;
    setBookingStatus("saving");
    try {
      const res = await fetch("/api/capture/force", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: `Prenotare ${bookingPrompt.title}`, destinazione: "task" }),
      });
      if (!res.ok) throw new Error("promemoria fallito");
      setBookingStatus("done");
      notifyCapture();
      setTimeout(() => setBookingPrompt(null), 1600);
    } catch {
      setBookingStatus("error");
    }
  }

  async function handleUndo() {
    const u = undoState;
    if (!u) return;
    clearTimeout(undoTimerRef.current);
    setUndoState(null);
    try {
      await esecutoreAzioniRef.current.annullaUltimaCattura({ destinazione: u.destinazione, recordId: u.recordId });
      setResultLabel("↩️ Annullato");
      notifyCapture();
      const rimuovi = comandoRimuoviMemoria(u.destinazione, u.recordId);
      if (rimuovi) window.webkit?.messageHandlers?.memoriaMac?.postMessage(rimuovi).catch(() => {});
    } catch {
      // L'annullamento rifiutato: la cattura è ancora salvata, quindi torna il pulsante "Annulla" per riprovare.
      avvisaNonSalvato("l'annullamento");
      setUndoState(u);
      undoTimerRef.current = setTimeout(() => setUndoState(null), 8000);
      return;
    }
    clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => setResultLabel(null), 2200);
  }

  async function handleMoveConfirm(overridePayload = null) {
    const payload = overridePayload && overridePayload.oldRecordId ? overridePayload : movePrompt;
    if (!payload || moveStatus === "moving") return;
    confermaVocaleRef.current = null;
    setAttesaConfermaVoce("");
    setMoveStatus("moving");
    try {
      await esecutoreAzioniRef.current.spostaCattura({ payload });
      setMoveStatus("done");
      notifyCapture();
      setTimeout(() => setMovePrompt(null), 1600);
    } catch {
      setMoveStatus("error");
    }
  }

  function handleTicketYes() {
    setScegliendoFile(true);
    ticketFileRef.current?.click();
  }

  // FileReader invece di un upload multipart: il file arriva già in
  // base64 nel body JSON, coerente con come la rotta lo salva (vedi
  // app/api/appointments/[id]/documents).
  function handleTicketFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    setScegliendoFile(false);
    if (!file || !ticketPrompt) return;

    setTicketStatus("uploading");
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result;
      const base64 = typeof dataUrl === "string" ? dataUrl.split(",")[1] : null;
      if (!base64) {
        setTicketStatus("error");
        return;
      }
      try {
        const res = await fetch(`/api/appointments/${ticketPrompt.appointmentId}/documents`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: file.name, mimeType: file.type, dataBase64: base64 }),
        });
        if (!res.ok) throw new Error("upload fallito");
        setTicketStatus("done");
        setTimeout(() => setTicketPrompt(null), 2000);
      } catch {
        setTicketStatus("error");
      }
    };
    reader.onerror = () => setTicketStatus("error");
    reader.readAsDataURL(file);
  }

  // L'invio vero parte solo da qui — mai dalla cattura da sola (Parte 6 e
  // la regola di sicurezza generale: mandare un messaggio per conto
  // dell'utente vuole un sì esplicito, ogni volta).
  async function handleSendEmail() {
    if (!emailDraft || sendingEmail || sendingEmailRef.current) return;
    sendingEmailRef.current = true;
    setSendingEmail(true);
    try {
      const res = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: emailDraft.destinatario, subject: emailDraft.oggetto, body: emailDraft.corpo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "invio fallito");
      setEmailDraft(null);
      setEmailSentMsg(`✅ Mandata a ${emailDraft.destinatario}`);
      setTimeout(() => setEmailSentMsg(null), 3000);
    } catch (e) {
      setEmailSentMsg(`⚠️ ${e.message}`);
    } finally {
      sendingEmailRef.current = false;
      setSendingEmail(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!memoriaDisponibile || !comandoMemoria(text)) unlockAudioPlayback(); // dentro un vero tasto: sblocca la voce per tutta la sessione
      handleSend();
    }
  }

  const dotClass =
    status === "processing" || statoVoceMac === "pensa"
      ? "busy"
      : statoVoceMac === "parla"
      ? "parla"
      : statoVoceMac === "ascolta"
      ? "ascolta"
      : status === "error"
      ? "error"
      : "";
  const showChips = focused && !text && status === "idle" && !answer;
  const classeVoceBarra = voceMacPronta && statoVoceMac ? ` voce-${statoVoceMac}` : "";
  const etichettaVoceMac =
    attesaConfermaVoce
      ? attesaConfermaVoce
      : statoVoceMac === "pensa"
      ? "Sto pensando…"
      : statoVoceMac === "parla"
      ? "Sto parlando…"
      : statoVoceMac === "ascolta"
      ? "Ti ascolto…"
      : statoVoceMac === "pausa" || inPausa
      ? "Mic spento"
      : "In ascolto";
  const placeholderBarra =
    statoVoceMac === "pensa"
      ? "Sto pensando…"
      : statoVoceMac === "parla"
      ? "Sto parlando · interrompimi o di’ «fermati»"
      : dialogoMac
      ? "Ti ascolto · parla liberamente o di’ «fermati»"
      : inPausa
      ? "Microfono spento · clicca il microfono per riattivarlo"
      : (prontoAscolto || ascoltoMacV2Attivo)
      ? avvisoVoce || (seguito ? "Ti ascolto… («Approfondisci», «E domani?»)" : `Di’ «Ehi ${APP.nome}»…`)
      : haFunzione("struttura2")
      ? `Scrivi o parla a ${APP.nome}…`
      : telefono
      ? "Scrivi o parla…"
      : "Scrivi o parla — es. «ho pagato 340 euro di commercialista»";

  // un tocco su un chip: la × di una pronta la toglie; "rendi pronta" la salva (la × accanto la scarta); gli altri riempiono la barra
  function usaChip(chip, target) {
    const x = target?.closest?.(".capture-chip-x");
    if (chip.tipo === "pronta" && x) { salvaPronte(pronte.filter((p) => p !== chip.text)); return; }
    if (chip.tipo === "suggerita") { if (x) scartaSuggerita(chip.text); else salvaPronte(aggiungiPronta(pronte, chip.text)); return; }
    applyChip(chip);
  }

  function applyChip(chip) {
    setText(chip.text);
    // Il tocco sul chip toglie il fuoco dall'input — lo si rimette, con
    // il cursore in fondo al pezzo di frase appena messo.
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(chip.text.length, chip.text.length);
    });
  }

  return (
    <div id="capture-bar" className={`${pulsing ? "pulse" : ""}${text.trim() ? " con-testo" : ""}${classeVoceBarra}${batteriaMac?.allarme ? " batteria-critica" : ""}`}>
      {/* nuova struttura (5 dic 2026, come il prototipo): al posto del pallino la faccina di Jarvis, che dice lo stato con la sua classe */}
      {haFunzione("struttura2") ? <span className={`cb-faccia ${dotClass}`}><FacciaJarvis piccola /></span> : <span className={`status-dot ${dotClass}`}></span>}
      <input
        ref={inputRef}
        id="capture-input"
        type="text"
        aria-label="Cattura — scrivi o parla"
        placeholder={placeholderBarra}
        value={text}
        onChange={(e) => { voceV2Ref.current?.ferma(); turnoRef.current?.fine(); setText(e.target.value); }}
        onKeyDown={handleKeyDown}
        onFocus={() => { setSeguito(null); setFocused(true); }}
        onBlur={() => setFocused(false)}
        disabled={status === "processing"}
      />
      {showChips && (
        <div className="capture-chips" role="list">
          {[
            ...pronte.map((t) => ({ label: `⚡ ${t}`, text: t, tipo: "pronta" })),
            ...(() => {
              let scartate = [];
              try { scartate = JSON.parse(localStorage.getItem("jarvis:pronte-scartate") || "[]"); } catch {}
              const una = suggerite.find((x) => !pronte.some((p) => normalizza(p) === normalizza(x.testo)) && !scartate.includes(normalizza(x.testo)));
              return una ? [{ label: `＋ rendi pronta «${una.testo}»${una.giorno ? ` · la scrivi spesso di ${una.giorno}` : ""}`, text: una.testo, tipo: "suggerita" }] : [];
            })(),
            ...quickChipsFor(new Date().getHours()),
          ].map((chip, i) => (
            <button
              key={chip.label}
              type="button"
              className="capture-chip"
              role="listitem"
              style={{ "--i": i }}
              // mousedown, non click: il click arriva dopo il blur
              // dell'input, che avrebbe già tolto i chip dal DOM.
              onMouseDown={(e) => { e.preventDefault(); usaChip(chip, e.target); }}
              onTouchStart={(e) => { chipTouchXRef.current = e.touches[0].clientX; }}
              onTouchEnd={(e) => {
                // Un dito che ha fatto scorrere la fila di lato non è un
                // tocco sul chip: si applica solo se è rimasto quasi fermo.
                if (Math.abs(e.changedTouches[0].clientX - chipTouchXRef.current) > 8) return;
                e.preventDefault();
                usaChip(chip, document.elementFromPoint(e.changedTouches[0].clientX, e.changedTouches[0].clientY));
              }}
            >
              {chip.label}
              {(chip.tipo === "pronta" || chip.tipo === "suggerita") && <span className="capture-chip-x" aria-label={chip.tipo === "pronta" ? "Togli dalle pronte" : "Non proporla più"}>×</span>}
            </button>
          ))}
        </div>
      )}
      {prontoAscolto && avvisoVoce.startsWith("Eccomi") && <div className="sr-only" role="status">{avvisoVoce}</div>}
      <VoiceLive />
      {batteriaMac?.allarme && (
        <span className="cb-batteria-badge" role="status" title="Batteria del Mac sotto il 20%: collega il caricatore">
          🔋 {batteriaMac.percentuale}%
        </span>
      )}
      {miniHudMac && (
        <button
          type="button"
          className="cb-hud-espandi"
          onClick={() => voceV2Ref.current?.miniHud()}
          title="Torna alla finestra completa (⌘⇧U)"
          aria-label="Torna alla finestra completa"
        >
          ⤢
        </button>
      )}
      {voceMacPronta && (
        <div className="cb-voce-wrap" ref={menuVoceRef}>
          {(statoVoceMac === "pensa" || statoVoceMac === "parla") && (
            <button
              type="button"
              className="cb-voce-stop"
              onClick={() => { voceV2Ref.current?.ferma(); codaVoceV2Ref.current?.cancel(); askAbortRef.current?.abort(); setStatus("idle"); }}
              title="Ferma risposta (Esc)"
            >
              Ferma
            </button>
          )}
          <button
            type="button"
            className={`cb-voce-pill ${statoVoceMac || (inPausa ? "pausa" : "attesa")}`}
            aria-expanded={menuVoceAperto}
            aria-haspopup="menu"
            title="Controlli voce e Mac"
            onClick={() => setMenuVoceAperto((v) => !v)}
          >
            {statoVoceMac === "parla" ? (
              <span className="cb-onde" aria-hidden="true"><i /><i /><i /></span>
            ) : (
              <span className="cb-voce-dot" aria-hidden="true" />
            )}
            <span>{etichettaVoceMac}</span>
          </button>
          {menuVoceAperto && (
            <div className="cb-voce-menu" role="menu" aria-label="Controlli voce sul Mac">
              <div className="cb-voce-menu-titolo">Voce e Mac · v1.8.9</div>
              <button
                type="button"
                role="menuitem"
                onClick={() => { voceV2Ref.current?.impostaPausa(!inPausa); setMenuVoceAperto(false); }}
              >
                <span>{inPausa ? "Riattiva microfono" : "Spegni microfono"}</span>
                <span className="dim">{inPausa ? "Off" : "On"}</span>
              </button>
              {dialogoMac && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { voceV2Ref.current?.ferma(); codaVoceV2Ref.current?.cancel(); askAbortRef.current?.abort(); setStatus("idle"); setMenuVoceAperto(false); }}
                >
                  <span>Ferma risposta</span>
                  <span className="dim">Esc</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => { voceV2Ref.current?.riprova(); setMenuVoceAperto(false); }}
              >
                <span>Riprova microfono</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => { voceV2Ref.current?.prova(); setMenuVoceAperto(false); }}
              >
                <span>Prova voce locale</span>
              </button>
              <div className="cb-voce-menu-sep" />
              <button
                type="button"
                role="menuitem"
                onClick={() => { voceV2Ref.current?.miniHud(); setMenuVoceAperto(false); }}
              >
                <span>{miniHudMac ? "Esci da Mini-HUD vetro" : "Mini-HUD vetro"}</span>
                <span className="dim">⌘⇧U</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => { voceV2Ref.current?.schermo(); setMenuVoceAperto(false); }}
              >
                <span>Freefall · Leggi schermo…</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => { voceV2Ref.current?.permessi(); setMenuVoceAperto(false); }}
              >
                <span>Permessi Mac…</span>
              </button>
            </div>
          )}
        </div>
      )}
      <button
        className={`mic-btn${status === "listening" || statoVoceMac === "ascolta" || (prontoAscolto && avvisoVoce.includes("ascolto…")) ? " listening" : ""}${(prontoAscolto && (!avvisoVoce || avvisoVoce.includes("ascolto…"))) || ascoltoMacV2Attivo ? " hands-free" : ""}`}
        aria-label={voceMacPronta ? (inPausa ? "Riattiva microfono" : "Spegni microfono") : inPausa ? "Riprendi ascolto" : status === "listening" ? "Ferma la registrazione" : "Registra"}
        title={voceMacPronta ? (inPausa ? "Clicca per riattivare il microfono" : "Clicca per spegnere il microfono") : inPausa ? "Riprendi ascolto" : (prontoAscolto || ascoltoMacV2Attivo) ? `Di’ «${APP.nome}» per iniziare` : "Registra"}
        onClick={toggleMic}
        type="button"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
        </svg>
      </button>
      {memoriaDisponibile && <button type="button" className="capture-chip" style={{flexShrink:0}}
        disabled={status === "processing"} title="Cerca in Obsidian usando la domanda scritta, oppure sfoglia le note"
        onClick={() => usaMemoria(comandoMemoria(text) || {modo:"cerca",testo:text.trim()})}>Memoria</button>}
      <button
        className="send-btn"
        aria-label="Invia"
        title="Invia"
        onClick={() => { if (!memoriaDisponibile || !comandoMemoria(text)) unlockAudioPlayback(); handleSend(); }}
        disabled={!text.trim() || status === "processing"}
        type="button"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="22" y1="2" x2="11" y2="13" />
          <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
      </button>
      {/* role="status": chi usa un lettore di schermo sente «→ Task» dopo
          una cattura, invece di non sapere se è successo qualcosa. */}
      {undoState && (
        <div className="result-toast" role="status">
          {undoState.label}
          <button type="button" className="undo-btn" onClick={handleUndo}>Annulla</button>
        </div>
      )}
      {resultLabel && !undoState && <div className="result-toast" role="status">{resultLabel}</div>}
      {emailSentMsg && <div className="result-toast" role="status">{emailSentMsg}</div>}
      <CaptureProposte
        ticketPrompt={ticketPrompt}
        ticketFileRef={ticketFileRef}
        handleTicketFileChange={handleTicketFileChange}
        ticketStatus={ticketStatus}
        handleTicketYes={handleTicketYes}
        handleTicketNo={handleTicketNo}
        movePrompt={movePrompt}
        moveStatus={moveStatus}
        handleMoveConfirm={handleMoveConfirm}
        handleMoveDismiss={handleMoveDismiss}
        bookingPrompt={bookingPrompt}
        bookingStatus={bookingStatus}
        callState={callState}
        setCallState={setCallState}
        handleCallStart={handleCallStart}
        callError={callError}
        handleBookingConfirm={handleBookingConfirm}
        handleBookingDismiss={handleBookingDismiss}
        flightPrompt={flightPrompt}
        handleFlightDismiss={handleFlightDismiss}
        tripPrompt={tripPrompt}
        handleTripDismiss={handleTripDismiss}
        multiCapturePrompt={multiCapturePrompt}
        multiCaptureStatus={multiCaptureStatus}
        handleMultiCaptureConfirm={handleMultiCaptureConfirm}
        handleMultiCaptureDismiss={handleMultiCaptureDismiss}
        emailDraft={emailDraft}
        setEmailDraft={setEmailDraft}
        handleSendEmail={handleSendEmail}
        sendingEmail={sendingEmail}
        salvaNota={memoriaDisponibile && status !== "processing" && answerAgent !== "Obsidian · Sul Mac"
          ? () => usaMemoria({modo:"Ricordi",testo:answer},true) : null}
        answer={answer}
        setAnswer={(val) => {
          if (!val) {
            voceV2Ref.current?.ferma();
            codaVoceV2Ref.current?.cancel();
            turnoRef.current?.fine();
            askAbortRef.current?.abort();
            stopSpeaking();
          }
          setAnswer(val);
        }}
        answerAgent={answerAgent}
        answerCopied={answerCopied}
        setAnswerCopied={setAnswerCopied}
      />
    </div>
  );
}

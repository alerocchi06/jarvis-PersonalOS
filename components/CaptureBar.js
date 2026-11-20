"use client";

import { useTelefono } from "@/lib/useTelefono";
import { useEffect, useRef, useState } from "react";
import { notifyCapture, notifyActivity } from "@/lib/useAutoRefresh";
import { isQuestion } from "@/lib/question";
import { buildBookingMessage, buildWhatsAppUrl, normalizePhone, buildOpenTableUrl, buildMapsUrl, buildFlightSearchUrl, buildHotelSearchUrl, buildActivitiesSearchUrl } from "@/lib/booking";
import { speakSmart, unlockAudioPlayback } from "@/lib/speech";
import VoiceLive from "@/components/VoiceLive";
import { MOVABLE_DESTINATIONS, UNDOABLE_DESTINATIONS } from "@/lib/captureDestinations";
import { APP } from "@/lib/app";

const DESTINATION_LABELS = {
  task: "Task",
  persone: "Persone",
  finanze: "Finanze",
  nutrizione: "Nutrizione",
  salute: "Salute",
  obiettivi: "Obiettivi",
  memoria: "Memoria",
  debiti: "Debiti e crediti",
  calendario: "Calendario",
};

// Solo per quello che Jarvis dice a voce (spokenText, mai mostrato a
// schermo) — l'utente scrive in italiano, la conferma a schermo resta in
// italiano (DESTINATION_LABELS sopra), ma quello che sente detto ad alta
// voce è in inglese: gli piace di più su questa voce (ElevenLabs) che
// sull'italiano ci fa un accento marcato.
const SPOKEN_DESTINATION_LABELS = {
  task: "tasks",
  persone: "people",
  finanze: "finances",
  nutrizione: "nutrition",
  salute: "health",
  obiettivi: "goals",
  memoria: "memory",
  debiti: "debts and credits",
  calendario: "calendar",
};

// Le liste vivono in lib/captureDestinations.js (le usano anche le rotte):
// qui servono solo a decidere se mostrare "Annulla" e "Sposta", la
// sicurezza vera sta nelle rotte.

// Spunti rapidi sopra la barra quando è a fuoco e vuota — come i
// suggerimenti degli assistenti che si vedono in giro, ma con le frasi
// vere che Jarvis capisce. Cambiano con l'ora: la mattina il peso e la
// colazione, la sera la cena. Un tocco mette il pezzo di frase e lascia
// il cursore alla fine: si finisce di scrivere, mai inviato da solo.
function quickChipsFor(hour) {
  const chips = [];
  if (hour >= 5 && hour < 11) {
    chips.push({ label: "⚖️ Peso", text: "Pesato " });
    chips.push({ label: "🥐 Colazione", text: "A colazione ho mangiato " });
  } else if (hour >= 11 && hour < 15) {
    chips.push({ label: "🍝 Pranzo", text: "A pranzo ho mangiato " });
  } else if (hour >= 18 && hour < 24) {
    chips.push({ label: "🍽️ Cena", text: "A cena ho mangiato " });
  } else {
    chips.push({ label: "🍎 Spuntino", text: "Ho mangiato " });
  }
  chips.push({ label: "💶 Spesa", text: "Ho speso " });
  chips.push({ label: "🛒 Lista", text: "Compra " });
  chips.push({ label: "✅ Task", text: "Devo " });
  chips.push({ label: "📅 Evento", text: "Appuntamento " });
  chips.push({ label: "🤝 Debito", text: "Devo dare " });
  chips.push({ label: "❓ Domanda", text: "Quanto " });
  return chips;
}

// Caratteri, non parole — una frase come "gelato 15 euro" resta ben sotto,
// una nota vocale dettata di getto la supera quasi sempre.
const MULTI_CAPTURE_MIN_LENGTH = 60;


// I quattro stati della barra di cattura — Parte 4: riposo, ascolto,
// elaborazione, fatto. La voce usa il riconoscimento vocale del browser,
// zero servizi esterni, funziona in Chrome.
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
  const [emailSentMsg, setEmailSentMsg] = useState(null);
  const [pulsing, setPulsing] = useState(false);
  const [focused, setFocused] = useState(false);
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

  // Modalità mani libere ("Ehi Jarvis") — preferenza di questo telefono
  // (vedi ScreenSettings.js), non del profilo. statusRef e speakingRef
  // lasciano l'ascolto ambientale (impostato una volta sola, sotto)
  // leggere sempre il valore più recente senza doverlo ricreare a ogni
  // cambio di stato — ricrearlo ogni volta vorrebbe dire fermare e
  // riavviare il microfono ambientale in continuazione.
  const [handsFree, setHandsFree] = useState(false);

  // I suggerimenti dopo una cattura (prenota, voli, biglietto, sposta) non
  // devono restare lì all'infinito: dopo 20 secondi spariscono da soli, a
  // meno che stia succedendo qualcosa (caricamento, chiamata in corso).
  const anyPrompt = Boolean(ticketPrompt || movePrompt || bookingPrompt || flightPrompt || tripPrompt);
  const promptBusy =
    ticketStatus === "uploading" || moveStatus === "moving" || bookingStatus === "saving" || callState === "confirm" || callState === "calling";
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
  const wakeMaybeStartRef = useRef(() => {});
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
      if (e.key === "Escape") setAnswer(null);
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
    };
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
    function sync() {
      try { setHandsFree(localStorage.getItem("jarvis:hands-free") === "1"); } catch {}
    }
    sync();
    window.addEventListener("jarvis:hands-free-change", sync);
    return () => window.removeEventListener("jarvis:hands-free-change", sync);
  }, []);

  // "sta parlando" (da lib/speech.js) — l'ascolto ambientale deve tacere
  // mentre Jarvis parla, altrimenti sentirebbe la sua stessa voce dallo
  // speaker del telefono e potrebbe scambiarla per un comando.
  useEffect(() => {
    function onSpeaking(e) {
      speakingRef.current = Boolean(e.detail);
      if (!e.detail) wakeMaybeStartRef.current();
    }
    window.addEventListener("jarvis:orb-speaking", onSpeaking);
    return () => window.removeEventListener("jarvis:orb-speaking", onSpeaking);
  }, []);

  // Accende/spegne l'ascolto ambientale quando la preferenza cambia, o
  // quando torna "idle" dopo una cattura/domanda (durante non deve
  // competere per il microfono con quella vera).
  useEffect(() => {
    if (!handsFree || status !== "idle") wakeStopRef.current();
    else wakeMaybeStartRef.current();
  }, [handsFree, status]);

  // Il motore dell'ascolto ambientale — impostato una volta sola: un
  // riconoscimento "continuous" separato da quello del tocco/push-to-talk
  // (che resta a frasi singole), pensato per restare acceso a lungo
  // aspettando "Ehi Jarvis" in mezzo al silenzio. Si ferma da solo quando
  // la scheda non è in primo piano (schermo bloccato, altra app) — mai
  // ad ascoltare quando non puoi vederlo fare.
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return undefined;

    // Tollera qualche modo diverso di dire la stessa cosa, e qualche
    // trascrizione imprecisa del nome (non è una parola italiana).
    const WAKE_RE = /\b(?:e[ih]?|hey|ok|ciao)[,]?\s*(?:jarvis|giarvis|jarves)\b[,.]?\s*(.*)$/i;

    const wake = new SpeechRecognition();
    wake.lang = "it-IT";
    wake.continuous = true;
    wake.interimResults = true;

    let silenceTimer = null;
    let restartTimer = null;
    let tornDown = false;

    function clearTimers() {
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = null;
    }

    function finalize(command) {
      clearTimers();
      try { wake.stop(); } catch {}
      if (command) {
        setText(command);
        queueMicrotask(() => handleSendRef.current());
      }
    }

    wake.onresult = (event) => {
      const transcript = Array.from(event.results).map((r) => r[0].transcript).join(" ");
      const match = transcript.match(WAKE_RE);
      if (!match) return;
      const command = match[1].trim();
      clearTimers();
      // "Continuous" non si ferma da solo a una pausa (a differenza del
      // riconoscimento a frase singola) — un po' di silenzio dopo l'ultima
      // parola sentita, dopo "Ehi Jarvis", e il comando si considera
      // finito. Più margine se non ha ancora detto nulla dopo la parola
      // d'attivazione: potrebbe solo aver fatto una pausa per pensare.
      silenceTimer = setTimeout(() => finalize(command), command ? 1500 : 4000);
    };

    // "not-allowed"/"service-not-allowed" (permesso negato) non si risolve
    // mai da solo riprovando — senza questa guardia, onend riprovava ogni
    // 400ms all'infinito finché la modalità restava accesa: batteria
    // sprecata per un ascolto che non potrà mai partire, scoperto in
    // questo giro di controllo.
    let permissionDenied = false;

    wake.onend = () => {
      clearTimers();
      if (!tornDown && !permissionDenied) restartTimer = setTimeout(maybeStart, 400);
    };
    // Silenzioso per il resto di proposito: "nessun microfono" o un giro
    // senza parlato non devono interrompere niente — onend segue comunque
    // e decide lui se ha senso riprovare.
    wake.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") permissionDenied = true;
    };

    function maybeStart() {
      if (tornDown || permissionDenied) return;
      if (!handsFreeRef.current || statusRef.current !== "idle" || speakingRef.current || document.hidden) return;
      try { wake.start(); } catch {}
    }

    function stop() {
      clearTimers();
      try { wake.stop(); } catch {}
    }

    wakeMaybeStartRef.current = maybeStart;
    wakeStopRef.current = stop;

    function onVisibilityChange() {
      if (document.hidden) stop();
      else maybeStart();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      tornDown = true;
      clearTimers();
      if (restartTimer) clearTimeout(restartTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      try { wake.stop(); } catch {}
    };
  }, []);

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
    recognition.start();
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
    if (status === "listening") stopListening();
    else startListening();
  }

  async function handleSend() {
    const value = text.trim();
    if (!value || status === "processing") return;
    // Jarvis reagisce nell'istante in cui premi invio, non quando torna
    // la risposta del server — quel giro (classificazione o domanda) può
    // metterci mezzo secondo buono, un ritardo che si sente.
    notifyActivity();

    // "Compra latte, uova" / "Lista: pane" → dritto nella lista della
    // spesa, senza modello: un alimento non ha bisogno di essere capito,
    // solo scritto. Più cose separate da virgola diventano più righe.
    const shoppingMatch = value.match(/^(?:compra|lista(?: della spesa)?)\s*:?\s+(.+)$/i);
    if (shoppingMatch) {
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
        speakSmart(`Added to the shopping list: ${names.join(", ")}.`, { lingua: "en" });
      } catch {
        setResultLabel("Non sono riuscito ad aggiungere alla lista — riprova");
        setStatus("error");
        speakSmart("I couldn't add that to the list, try again.", { lingua: "en" });
      }
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        setStatus("idle");
        setResultLabel(null);
      }, 2200);
      return;
    }

    if (isQuestion(value)) {
      setStatus("processing");
      setAnswer(null);
      let acc = "";
      try {
        const res = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: value }),
        });
        if (!res.ok || !res.body) throw new Error("richiesta fallita");
        try { setAnswerAgent(decodeURIComponent(res.headers.get("X-Agente") || "") || null); } catch { setAnswerAgent(null); }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          acc += decoder.decode(chunk, { stream: true });
          // La barra torna libera al primo pezzo di testo, non a risposta
          // finita: da lì in poi l'attesa si vede sullo schermo e tenere
          // l'input bloccato non protegge più da niente.
          setText("");
          setStatus("idle");
          setAnswer(acc);
        }
        acc += decoder.decode();
        const finalAnswer = acc.trim() || "Nessuna risposta.";
        setAnswer(finalAnswer);
        setText("");
        setStatus("idle");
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
        })
          .then((r) => r.json())
          .then((d) => speakSmart(d.translated || finalAnswer, { lingua: d.translated ? "en" : "it" }))
          .catch(() => speakSmart(finalAnswer));
      } catch {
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
    if (value.length >= MULTI_CAPTURE_MIN_LENGTH) {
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
          return;
        }
      } catch {
        // Il controllo è un extra, non il percorso principale — se fallisce
        // si prosegue come cattura singola, non si blocca niente.
      }
    }

    await runSingleCapture(value);
  }

  async function runSingleCapture(value) {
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
        const label = `→ ${DESTINATION_LABELS[data.destinazione] || data.destinazione}`;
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
      if (data.destinazione !== "email") notifyCapture();
      if (spokenText) speakSmart(spokenText, { lingua: "en" });
      // L'evento è di un tipo che di solito ha un biglietto (concerto,
      // volo...) — lo chiediamo subito, mentre l'evento è ancora fresco
      // in mente, non più tardi da qualche altra parte dell'app.
      if (data.destinazione === "calendario" && data.richiedeDocumento && data.recordId) {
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
        setMovePrompt({
          text: value,
          oldDestinazione: data.destinazione,
          oldRecordId: data.recordId,
          newDestinazione: data.alternativa,
        });
        setMoveStatus("idle");
      }
    } catch {
      setResultLabel("Non sono riuscito a salvarla — riprova");
      setStatus("error");
      speakSmart("I couldn't save that, try again.", { lingua: "en" });
    }

    resetTimerRef.current = setTimeout(() => {
      setStatus("idle");
      setResultLabel(null);
    }, 2200);
  }

  function handleTicketNo() {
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

  async function handleMultiCaptureConfirm() {
    if (!multiCapturePrompt || multiCaptureStatus === "saving") return;
    setMultiCaptureStatus("saving");
    let count = 0;
    // Una alla volta, mai in parallelo: ogni /api/capture fa un giro
    // leggi-tutto-modifica-riscrivi-tutto su updateState() (vedi
    // lib/store.js), non una scrittura atomica su una riga sola. Due
    // fetch insieme leggerebbero lo stesso stato di partenza e l'ultima a
    // tornare sovrascriverebbe quello che ha scritto la prima — esattamente
    // il bug già preso una volta con i debiti (vedi applyDebtIncrement).
    for (const fragment of multiCapturePrompt.fragments) {
      const res = await fetch("/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: fragment }),
      }).catch(() => null);
      if (res?.ok) count += 1;
    }
    setMultiCaptureStatus("idle");
    setMultiCapturePrompt(null);
    setText("");
    setResultLabel(`✅ ${count} di ${multiCapturePrompt.fragments.length} registrate`);
    setStatus("done");
    notifyCapture();
    resetTimerRef.current = setTimeout(() => {
      setStatus("idle");
      setResultLabel(null);
    }, 2200);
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
      const res = await fetch("/api/capture/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinazione: u.destinazione, recordId: u.recordId }),
      });
      if (!res.ok) throw new Error("annullamento fallito");
      setResultLabel("↩️ Annullato");
      notifyCapture();
    } catch {
      setResultLabel("Non sono riuscito ad annullare — riprova dalla scheda");
    }
    clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => setResultLabel(null), 2200);
  }

  async function handleMoveConfirm() {
    if (!movePrompt || moveStatus === "moving") return;
    setMoveStatus("moving");
    try {
      const res = await fetch("/api/capture/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(movePrompt),
      });
      if (!res.ok) throw new Error("spostamento fallito");
      setMoveStatus("done");
      notifyCapture();
      setTimeout(() => setMovePrompt(null), 1600);
    } catch {
      setMoveStatus("error");
    }
  }

  function handleTicketYes() {
    ticketFileRef.current?.click();
  }

  // FileReader invece di un upload multipart: il file arriva già in
  // base64 nel body JSON, coerente con come la rotta lo salva (vedi
  // app/api/appointments/[id]/documents).
  function handleTicketFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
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
    if (!emailDraft || sendingEmail) return;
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
      setSendingEmail(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      unlockAudioPlayback(); // dentro un vero tasto: sblocca la voce per tutta la sessione
      handleSend();
    }
  }

  const dotClass = status === "processing" ? "busy" : status === "error" ? "error" : "";
  const showChips = focused && !text && status === "idle" && !answer;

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
    <div id="capture-bar" className={pulsing ? "pulse" : ""}>
      <span className={`status-dot ${dotClass}`}></span>
      <input
        ref={inputRef}
        id="capture-input"
        type="text"
        aria-label="Cattura — scrivi o parla"
        placeholder={telefono ? "Scrivi o parla…" : "Scrivi o parla — es. «ho pagato 340 euro di commercialista»"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        disabled={status === "processing"}
      />
      {showChips && (
        <div className="capture-chips" role="list">
          {quickChipsFor(new Date().getHours()).map((chip, i) => (
            <button
              key={chip.label}
              type="button"
              className="capture-chip"
              role="listitem"
              style={{ "--i": i }}
              // mousedown, non click: il click arriva dopo il blur
              // dell'input, che avrebbe già tolto i chip dal DOM.
              onMouseDown={(e) => { e.preventDefault(); applyChip(chip); }}
              onTouchStart={(e) => { chipTouchXRef.current = e.touches[0].clientX; }}
              onTouchEnd={(e) => {
                // Un dito che ha fatto scorrere la fila di lato non è un
                // tocco sul chip: si applica solo se è rimasto quasi fermo.
                if (Math.abs(e.changedTouches[0].clientX - chipTouchXRef.current) > 8) return;
                e.preventDefault();
                applyChip(chip);
              }}
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}
      <VoiceLive />
      <button
        className={`mic-btn${status === "listening" ? " listening" : ""}${handsFree ? " hands-free" : ""}`}
        aria-label={status === "listening" ? "Ferma la registrazione" : "Registra"}
        title={handsFree ? `Registra — modalità mani libere attiva, di' "Ehi ${APP.nome}"` : "Registra"}
        onClick={toggleMic}
        type="button"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
        </svg>
      </button>
      <button
        className="send-btn"
        aria-label="Invia"
        title="Invia"
        onClick={() => { unlockAudioPlayback(); handleSend(); }}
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
      {ticketPrompt && (
        <div className="ticket-prompt">
          <input
            ref={ticketFileRef}
            type="file"
            accept="image/*,application/pdf"
            style={{ display: "none" }}
            onChange={handleTicketFileChange}
          />
          {ticketStatus === "idle" && (
            <>
              <span>Vuoi caricare i biglietti per «{ticketPrompt.eventTitle}»?</span>
              <button type="button" onClick={handleTicketYes}>Sì</button>
              <button type="button" className="ghost" onClick={handleTicketNo}>No</button>
            </>
          )}
          {ticketStatus === "uploading" && <span>Carico…</span>}
          {ticketStatus === "done" && <span>✅ Biglietto salvato — lo trovi nel riepilogo del giorno</span>}
          {ticketStatus === "error" && (
            <>
              <span>⚠️ Caricamento fallito</span>
              <button type="button" onClick={handleTicketYes}>Riprova</button>
              <button type="button" className="ghost" onClick={handleTicketNo}>Annulla</button>
            </>
          )}
        </div>
      )}
      {movePrompt && (
        <div className="move-prompt">
          {moveStatus === "idle" && (
            <>
              <span>
                Non ero sicurissimo — l'ho messo in <b>{DESTINATION_LABELS[movePrompt.oldDestinazione]}</b>, ma potrebbe
                essere <b>{DESTINATION_LABELS[movePrompt.newDestinazione]}</b>.
              </span>
              <button type="button" onClick={handleMoveConfirm}>Sposta</button>
              <button type="button" className="ghost" onClick={handleMoveDismiss}>Va bene così</button>
            </>
          )}
          {moveStatus === "moving" && <span>Sposto…</span>}
          {moveStatus === "done" && <span>✅ Spostato in {DESTINATION_LABELS[movePrompt.newDestinazione]}</span>}
          {moveStatus === "error" && (
            <>
              <span>⚠️ Spostamento fallito</span>
              <button type="button" onClick={handleMoveConfirm}>Riprova</button>
              <button type="button" className="ghost" onClick={handleMoveDismiss}>Annulla</button>
            </>
          )}
        </div>
      )}
      {bookingPrompt && (
        <div className="booking-prompt">
          {(bookingStatus === "idle" || bookingStatus === "saving") && callState === "idle" && (
            <>
              <span>Prenotare «{bookingPrompt.title}»?</span>
              {bookingPrompt.contact && (
                <>
                  <a href={bookingPrompt.contact.waUrl} target="_blank" rel="noopener noreferrer" className="booking-link">
                    Scrivi su WhatsApp
                  </a>
                  <a href={bookingPrompt.contact.telUrl} className="booking-link">
                    Chiama
                  </a>
                  {bookingPrompt.contact.canCall && callState === "idle" && (
                    <button type="button" className="booking-link" onClick={() => setCallState("confirm")}>
                      Fai chiamare da me
                    </button>
                  )}
                </>
              )}
              <a href={bookingPrompt.mapsUrl} target="_blank" rel="noopener noreferrer" className="booking-link">
                Apri su Google Maps
              </a>
              <a href={bookingPrompt.openTableUrl} target="_blank" rel="noopener noreferrer" className="booking-link ghost">
                Cerca su OpenTable
              </a>
              <button type="button" className="ghost" onClick={handleBookingConfirm} disabled={bookingStatus === "saving"}>
                {bookingStatus === "saving" ? "…" : "Solo un promemoria"}
              </button>
              <button type="button" className="ghost" onClick={handleBookingDismiss} title="Chiudi" aria-label="Chiudi">✕</button>
            </>
          )}
          {bookingPrompt.contact?.canCall && callState !== "idle" && (
            <>
              {callState === "confirm" && (
                <>
                  <span>
                    Chiamo {bookingPrompt.contact.name} per {bookingPrompt.contact.partySize}{" "}
                    {bookingPrompt.contact.partySize === 1 ? "persona" : "persone"}? Dirò che sono un assistente virtuale.
                  </span>
                  <button type="button" onClick={handleCallStart}>Sì, chiama</button>
                  <button type="button" className="ghost" onClick={() => setCallState("idle")}>No</button>
                </>
              )}
              {callState === "calling" && <span>📞 Avvio la chiamata…</span>}
              {callState === "started" && <span>📞 Sto chiamando {bookingPrompt.contact.name} — ti scrivo l'esito con una notifica</span>}
              {(callState === "started" || callState === "error") && (
                <button type="button" className="ghost" onClick={handleBookingDismiss} title="Chiudi" aria-label="Chiudi">✕</button>
              )}
              {callState === "error" && (
                <>
                  <span>⚠️ {callError}</span>
                  <button type="button" onClick={handleCallStart}>Riprova</button>
                </>
              )}
            </>
          )}
          {bookingStatus === "done" && <span>✅ Promemoria creato tra i task</span>}
          {bookingStatus === "error" && (
            <>
              <span>⚠️ Non ci sono riuscito</span>
              <button type="button" onClick={handleBookingConfirm}>Riprova</button>
              <button type="button" className="ghost" onClick={handleBookingDismiss}>Annulla</button>
            </>
          )}
        </div>
      )}
      {flightPrompt && (
        <div className="booking-prompt">
          <span>Cercare i voli?</span>
          <a href={flightPrompt.url} target="_blank" rel="noopener noreferrer" className="booking-link">
            Apri su Google Voli
          </a>
          <button type="button" className="ghost" onClick={handleFlightDismiss} title="Chiudi" aria-label="Chiudi">✕</button>
        </div>
      )}
      {tripPrompt && (
        <div className="booking-prompt">
          <span>Organizzare il viaggio a {tripPrompt.destinazione}?</span>
          <a href={tripPrompt.flightUrl} target="_blank" rel="noopener noreferrer" className="booking-link">
            ✈️ Voli
          </a>
          <a href={tripPrompt.hotelUrl} target="_blank" rel="noopener noreferrer" className="booking-link ghost">
            🏨 Hotel
          </a>
          <a href={tripPrompt.activitiesUrl} target="_blank" rel="noopener noreferrer" className="booking-link ghost">
            🗺️ Cose da fare
          </a>
          <button type="button" className="ghost" onClick={handleTripDismiss} title="Chiudi" aria-label="Chiudi">✕</button>
        </div>
      )}
      {multiCapturePrompt && (
        <div className="multi-capture-prompt">
          {multiCaptureStatus === "idle" ? (
            <>
              <span className="multi-capture-label">Ho sentito {multiCapturePrompt.fragments.length} cose distinte:</span>
              <ul className="multi-capture-list">
                {multiCapturePrompt.fragments.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
              <div className="multi-capture-actions">
                <button type="button" onClick={handleMultiCaptureConfirm}>Registrale separatamente</button>
                <button type="button" className="ghost" onClick={handleMultiCaptureDismiss}>No, è una sola cosa</button>
              </div>
            </>
          ) : (
            <span>Registro…</span>
          )}
        </div>
      )}
      {emailDraft && (
        <div className="email-draft-panel">
          <button className="answer-close" onClick={() => setEmailDraft(null)} title="Chiudi">✕</button>
          <div className="email-draft-label">Bozza email — controllala prima di mandarla</div>
          <label className="email-draft-field">
            <span>A</span>
            <input
              type="email"
              value={emailDraft.destinatario}
              onChange={(e) => setEmailDraft((d) => ({ ...d, destinatario: e.target.value }))}
            />
          </label>
          <label className="email-draft-field">
            <span>Oggetto</span>
            <input
              type="text"
              value={emailDraft.oggetto}
              onChange={(e) => setEmailDraft((d) => ({ ...d, oggetto: e.target.value }))}
            />
          </label>
          <textarea
            className="email-draft-body"
            value={emailDraft.corpo}
            onChange={(e) => setEmailDraft((d) => ({ ...d, corpo: e.target.value }))}
            rows={6}
          />
          <div className="email-draft-actions">
            <button type="button" onClick={handleSendEmail} disabled={sendingEmail}>
              {sendingEmail ? "Mando…" : "Manda"}
            </button>
            <button type="button" className="ghost" onClick={() => setEmailDraft(null)} disabled={sendingEmail}>
              Annulla
            </button>
          </div>
        </div>
      )}
      {answer && (
        <div className="answer-panel">
          <button className="answer-close" onClick={() => setAnswer(null)} title="Chiudi">✕</button>
          {answerAgent && <div className="answer-agent">{answerAgent}</div>}
          <div className="answer-text">{answer}</div>
          {/* Copia o condividi la risposta: foglio del telefono dove c'è,
              altrimenti appunti. */}
          <div className="answer-actions">
            <button
              type="button"
              onClick={async () => {
                try {
                  if (navigator.share) await navigator.share({ text: answer });
                  else {
                    await navigator.clipboard.writeText(answer);
                    setAnswerCopied(true);
                    setTimeout(() => setAnswerCopied(false), 1500);
                  }
                } catch {}
              }}
            >
              {answerCopied ? "Copiata ✓" : "↗ Copia"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

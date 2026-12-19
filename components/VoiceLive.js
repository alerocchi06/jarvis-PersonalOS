"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { notifyCapture, notifyActivity } from "@/lib/useAutoRefresh";
import { ricordaDialogo } from "@/lib/memoriaChat";
import { getPrivacyMode } from "@/lib/privacyMode";
import { APP } from "@/lib/app";

// Conversazione a voce in tempo reale: tocchi, parli, Jarvis risponde a voce
// subito, senza premere altro. La voce passa direttamente tra il browser e
// OpenAI (WebRTC) con un permesso temporaneo nato su /api/voice-live/session;
// i dati veri (domande, spese, task) restano nel cervello di Jarvis: il
// modello vocale li chiede con due strumenti — chiedi_a_jarvis (/api/ask) e
// salva (/api/capture) — e li racconta a voce. Tetti di tempo: vedi
// lib/voiceLive.js. Niente parte da solo: serve il tocco sul pulsante.
const PREFIX = "jarvis";
const IDLE_END_MS = 45000;
const HIDDEN_END_MS = 15000;

function fmt(s) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function VoiceLive() {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState("idle"); // connecting | listening | thinking | speaking | error
  const [caption, setCaption] = useState("");
  const [heard, setHeard] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [limit, setLimit] = useState(180);
  const [leftMin, setLeftMin] = useState(null);
  const [message, setMessage] = useState("");
  const live = useRef(null);

  function emitOrb(state) {
    window.dispatchEvent(new CustomEvent(`${PREFIX}:orb-state`, { detail: state }));
  }
  function emitSpeaking(on) {
    window.dispatchEvent(new CustomEvent(`${PREFIX}:orb-speaking`, { detail: on }));
  }

  async function runTool(name, args) {
    try {
      if (name === "chiedi_a_jarvis") {
        const res = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: String(args.domanda || "") }) });
        const text = await res.text();
        return res.ok ? text.slice(0, 4000) : "Non sono riuscito a leggere i dati.";
      }
      if (name === "salva") {
        notifyActivity();
        const res = await fetch("/api/capture", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: String(args.testo || "") }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return "Non sono riuscito a salvare.";
        notifyCapture();
        return `Salvato in ${data.destinazione || "memoria"}${data.titolo ? `: ${data.titolo}` : ""}.`;
      }
    } catch {
      return "Errore di rete.";
    }
    return "Strumento sconosciuto.";
  }

  async function start() {
    if (live.current) return;
    setOpen(true);
    setPhase("connecting");
    setCaption("");
    setHeard("");
    setMessage("");
    setElapsed(0);
    const state = { pc: null, dc: null, stream: null, audio: null, reserved: 0, startedAt: 0, ended: false, timers: [], lastActivity: Date.now(), hiddenAt: 0 };
    live.current = state;
    try {
      const sessionRes = await fetch("/api/voice-live/session", { method: "POST" });
      if (sessionRes.status === 429) throw new Error("Hai finito i minuti di conversazione di questo mese. Ricominciano il primo del mese.");
      if (sessionRes.status === 503) throw new Error("La conversazione a voce non è ancora attiva qui.");
      if (!sessionRes.ok) throw new Error("Non riesco ad avviare la conversazione. Riprova tra poco.");
      const session = await sessionRes.json();
      // Chiusa mentre si collegava: i minuti appena prenotati si restituiscono e non si va avanti (il microfono restava acceso).
      if (state.ended) { rendiSecondi(session.reserved, 0); return; }
      state.reserved = session.reserved;
      setLimit(session.reserved);
      setLeftMin(Math.floor(session.remainingAfter / 60));

      state.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (state.ended) { state.stream.getTracks().forEach((t) => t.stop()); return; }
      const pc = new window.RTCPeerConnection();
      state.pc = pc;
      state.audio = document.createElement("audio");
      state.audio.autoplay = true;
      pc.ontrack = (e) => { state.audio.srcObject = e.streams[0]; };
      pc.addTrack(state.stream.getAudioTracks()[0], state.stream);
      pc.onconnectionstatechange = () => {
        if (["failed", "disconnected", "closed"].includes(pc.connectionState) && !state.ended) stop("La connessione è caduta.");
      };
      const dc = pc.createDataChannel("oai-events");
      state.dc = dc;
      dc.onmessage = (e) => {
        try { handleEvent(JSON.parse(e.data)); } catch {}
      };
      // Registrato PRIMA di createOffer/setRemoteDescription: evita la race se il canale apre subito
      dc.onopen = () => {
        if (state.ended || live.current !== state) return;
        state.startedAt = Date.now();
        setPhase("listening");
        emitOrb("listening");
        // Il saluto parte da lui: dice una frase breve e poi ascolta.
        if (dc.readyState === "open") {
          dc.send(JSON.stringify({ type: "response.create", response: { instructions: "Saluta in una frase brevissima e chiedi come puoi aiutare." } }));
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const answer = await fetch("https://api.openai.com/v1/realtime/calls", {
        method: "POST",
        body: offer.sdp,
        headers: { Authorization: `Bearer ${session.token}`, "Content-Type": "application/sdp" },
        signal: typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(15000) : undefined,
      });
      if (state.ended) return;
      if (!answer.ok) throw new Error("Non riesco a collegarmi alla voce. Riprova tra poco.");
      await pc.setRemoteDescription({ type: "answer", sdp: await answer.text() });

      state.timers.push(
        setInterval(() => {
          if (!state.startedAt) return;
          const sec = Math.floor((Date.now() - state.startedAt) / 1000);
          setElapsed(sec);
          if (sec >= state.reserved) stop("Tempo della conversazione finito. Tocca di nuovo per continuare.");
          else if (Date.now() - state.lastActivity > IDLE_END_MS) stop("Conversazione chiusa: non ti sentivo più.");
          else if (state.hiddenAt && Date.now() - state.hiddenAt > HIDDEN_END_MS) stop("Conversazione chiusa: eri in un'altra app.");
        }, 500)
      );
    } catch (error) {
      // già chiusa a mano: niente errore, e non toccare una conversazione aperta dopo
      if (state.ended) return;
      cleanup(0);
      live.current = null;
      setPhase("error");
      setMessage(error?.name === "NotAllowedError" ? "Serve il permesso del microfono per parlare." : error.message || "Qualcosa è andato storto.");
      emitOrb("idle");
    }
  }

  function handleEvent(ev) {
    const state = live.current;
    if (!state) return;
    switch (ev.type) {
      case "input_audio_buffer.speech_started":
        state.lastActivity = Date.now();
        setPhase("listening");
        setCaption("");
        emitOrb("listening");
        emitSpeaking(false);
        break;
      case "input_audio_buffer.speech_stopped":
        setPhase("thinking");
        emitOrb("processing");
        break;
      case "conversation.item.input_audio_transcription.completed":
        if (ev.transcript) {
          setHeard(ev.transcript.trim());
          if (!window.jarvisVoceInPausa) void ricordaDialogo(ev.transcript,getPrivacyMode());
        }
        break;
      case "output_audio_buffer.started":
        state.lastActivity = Date.now();
        setPhase("speaking");
        emitOrb("idle");
        emitSpeaking(true);
        break;
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared":
        state.lastActivity = Date.now();
        emitSpeaking(false);
        setPhase("listening");
        emitOrb("listening");
        break;
      case "response.output_audio_transcript.done":
        if (ev.transcript) setCaption(ev.transcript.trim());
        break;
      case "response.function_call_arguments.done": {
        state.lastActivity = Date.now();
        setPhase("thinking");
        emitOrb("processing");
        let args = {};
        try { args = JSON.parse(ev.arguments || "{}"); } catch {}
        runTool(ev.name, args).then((output) => {
          if (live.current !== state || state.ended || state.dc?.readyState !== "open") return;
          state.dc.send(JSON.stringify({ type: "conversation.item.create", item: { type: "function_call_output", call_id: ev.call_id, output } }));
          state.dc.send(JSON.stringify({ type: "response.create" }));
        });
        break;
      }
      case "error":
        console.error("voce in tempo reale:", ev.error);
        break;
      default:
    }
  }

  function cleanup(usedSeconds) {
    const state = live.current;
    if (!state || state.ended) return;
    state.ended = true;
    state.timers.forEach((t) => clearInterval(t));
    try { state.dc?.close(); } catch {}
    try { state.pc?.close(); } catch {}
    state.stream?.getTracks().forEach((t) => t.stop());
    if (state.audio) state.audio.srcObject = null;
    emitSpeaking(false);
    emitOrb("idle");
    if (state.reserved) rendiSecondi(state.reserved, usedSeconds);
  }

  // restituisce i secondi prenotati e non usati
  function rendiSecondi(reserved, used) {
    fetch("/api/voice-live/end", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reserved, used }) }).catch(() => {});
  }

  function stop(why) {
    const state = live.current;
    if (!state) return;
    const used = state.startedAt ? Math.min(state.reserved, Math.ceil((Date.now() - state.startedAt) / 1000)) : 0;
    cleanup(used);
    live.current = null;
    setPhase("idle");
    setMessage(typeof why === "string" ? why : "");
    if (typeof why !== "string") setOpen(false);
  }

  useEffect(() => {
    function onVisibility() {
      const state = live.current;
      if (!state) return;
      state.hiddenAt = document.hidden ? Date.now() : 0;
    }
    function onPageHide() {
      const state = live.current;
      if (state) stop();
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      if (live.current) stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const label = { connecting: "Mi collego…", listening: "Ti ascolto", thinking: "Ci penso…", speaking: "Ti rispondo", error: "Non è partita", idle: "Conversazione chiusa" }[phase];

  return (
    <>
      <button className="live-btn" type="button" onClick={() => (live.current ? stop() : start())} aria-label={`Parla con ${APP.nome} a voce`} title={`Parla con ${APP.nome} a voce`}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="4" y1="10" x2="4" y2="14" /><line x1="8" y1="6" x2="8" y2="18" /><line x1="12" y1="3" x2="12" y2="21" /><line x1="16" y1="7" x2="16" y2="17" /><line x1="20" y1="10" x2="20" y2="14" />
        </svg>
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div className="live-overlay" role="dialog" aria-label="Conversazione a voce">
          <div className={`live-card live-${phase}`}>
            <div className="live-status">{label}</div>
            <div className="live-bars" aria-hidden="true"><span /><span /><span /><span /><span /></div>
            {phase !== "idle" && phase !== "error" && <div className="live-timer">{fmt(elapsed)} / {fmt(limit)}</div>}
            {caption && phase !== "error" && <p className="live-caption">{caption}</p>}
            {heard && phase !== "error" && <p className="live-heard">Tu: {heard}</p>}
            {message && <p className="live-message">{message}</p>}
            {leftMin !== null && phase !== "error" && <p className="live-left">Restano circa {leftMin} min di conversazione questo mese</p>}
            <div className="live-actions">
              {(phase === "idle" || phase === "error") ? (
                <>
                  <button type="button" className="live-primary" onClick={start}>Riprova</button>
                  <button type="button" onClick={() => { setOpen(false); setMessage(""); setPhase("idle"); }}>Chiudi</button>
                </>
              ) : (
                <button type="button" className="live-primary" onClick={() => stop()}>Termina</button>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

"use client";

import { estraiFrasiPronte, preparaTestoVoce, unisciFrasiCorte } from "./voceTesto.js";
import { cleanText } from "./cleanText.js";

// Voce di Jarvis, gratis: la Web Speech API del browser (speechSynthesis),
// non un servizio a pagamento come ElevenLabs — voci di sistema, non
// registrate apposta, ma zero costi e zero chiave API. Su Safari (Mac e
// iPhone) le voci italiane sono buone; su Chrome/Android variano.

let cachedVoice;

// Le voci del browser si caricano in modo asincrono (a volte con un giro
// di ritardo dopo il primo caricamento della pagina) — leggerle subito
// spesso restituisce un elenco vuoto. "voiceschanged" avvisa quando sono
// pronte; da lì in poi la scelta resta la stessa per tutta la sessione.
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoice = undefined;
  };
}

function pickItalianVoice() {
  if (cachedVoice !== undefined) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  const italian = voices.filter((v) => v.lang?.toLowerCase().startsWith("it"));
  if (italian.length === 0) {
    // Ancora non caricate: non cachiamo "niente" in modo permanente,
    // il prossimo giro (o voiceschanged) potrebbe trovarle.
    return null;
  }
  // Le voci locali (non di rete) sono in genere più pronte e senza
  // latenza; tra quelle, le "enhanced"/"premium" (scaricabili a parte in
  // Impostazioni di sistema) suonano meno robotiche di quella di default.
  cachedVoice =
    italian.find((v) => v.localService && /enhanced|premium|alice|federica/i.test(v.name)) ||
    italian.find((v) => v.localService) ||
    italian[0];
  return cachedVoice;
}

export function isSpeechSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

// Safari su iPhone (e alcuni Android) permettono audio/voce avviati da
// codice SOLO se la primissima volta, in tutta la sessione della pagina,
// parte dentro un vero gesto dell'utente (un tocco, un tasto) — non da un
// "onend" del riconoscimento vocale, che per il browser non conta come
// gesto. Senza questo sblocco, la lettura dopo una cattura resta muta in
// silenzio (l'orb si anima comunque: quella parte non dipende dall'audio
// vero) — scoperto testando su telefono vero, non riproducibile qui.
// Va richiamata da OGNI punto che parte da un tocco/tasto reale (microfono,
// Invio, pulsante invia): una sola farà comunque effetto, le altre sono
// no-op grazie al flag.
//
// Importante: lo sblocco vale per l'ELEMENTO <audio> preciso che l'ha
// ottenuto, non per "audio in generale" nella pagina — un new Audio() creato
// più tardi per la voce vera parte da zero, di nuovo bloccato. Un solo
// elemento condiviso, creato qui e riusato sempre dopo (solo il .src
// cambia), porta lo sblocco a ogni lettura successiva.
let audioUnlocked = false;
let sharedAudioEl = null;
let interrompiAudio = null;

function getSharedAudioEl() {
  if (!sharedAudioEl && typeof window !== "undefined") sharedAudioEl = new Audio();
  return sharedAudioEl;
}

// Un piccolo audio muto REALE: su iPhone un <audio> senza sorgente rifiuta il play() e quindi non si sblocca mai (era il motivo per cui
// la voce restava muta sul telefono). Con questo suona un istante di silenzio dentro il tocco, e da lì l'elemento è sbloccato.
const SILENZIO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

export function unlockAudioPlayback() {
  if (audioUnlocked || typeof window === "undefined") return;
  try {
    const el = getSharedAudioEl();
    el.muted = false;
    el.src = SILENZIO;
    // il flag si alza solo se il play() è davvero riuscito: se questo tocco non è bastato, il prossimo ci riprova
    el.play().then(() => { audioUnlocked = true; }).catch(() => {});
  } catch {}
  try {
    if (isSpeechSupported()) {
      const utter = new SpeechSynthesisUtterance(" ");
      utter.volume = 0;
      window.speechSynthesis.speak(utter);
    }
  } catch {}
}

// Chrome ha un bug vecchio e mai risolto: su un'unica frase che supera
// circa 15 secondi di lettura, "onend" spesso non scatta mai — verificato
// davvero (un riepilogo di 6 frasi restava bloccato su "sto parlando" per
// sempre, anche a sintesi già finita: speechSynthesis.speaking tornava
// false ma l'evento non arrivava). Frasi più corte (una conferma di
// cattura, poche parole) non hanno il problema. La cura più semplice ed
// affidabile: spezzare il testo alla punteggiatura e metterlo in coda come
// tante utterance brevi, incatenate — non un'unica lunga che Chrome può
// perdere per strada.
function splitIntoSentences(text) {
  // Non spezza la frase sul punto dentro un numero (es. 1.250 o 15.99) e unisce micro-frasi corte.
  const parts = text.match(/(?:[^.!?]|\.(?=\d))+[.!?]*(?:\s+|$)/g);
  return unisciFrasiCorte((parts || [text]).map((s) => s.trim()).filter(Boolean), 22);
}

// Un numero che cambia ad ogni speak()/stopSpeaking(): la coda in corso lo
// controlla prima di passare alla frase successiva, così un'interruzione
// (o una nuova lettura che ne prende il posto) ferma davvero la catena
// invece di continuare a parlare in sottofondo.
let sessionToken = 0;

function speakQueue(sentences, index, token, { rate, onStart, onEnd }) {
  if (token !== sessionToken) return; // interrotta o sostituita nel frattempo
  if (index >= sentences.length) {
    if (onEnd) onEnd();
    return;
  }
  const utter = new SpeechSynthesisUtterance(sentences[index]);
  const voice = pickItalianVoice();
  if (voice) utter.voice = voice;
  utter.lang = "it-IT";
  utter.rate = rate;
  if (index === 0 && onStart) utter.onstart = onStart;
  utter.onend = () => speakQueue(sentences, index + 1, token, { rate, onEnd });
  // Un errore su una frase (voce rimossa, sintesi interrotta dal sistema)
  // non deve bloccare per sempre chi aspetta "onEnd" — meglio chiudere lì
  // la lettura che restare a metà per sempre.
  utter.onerror = () => {
    if (token === sessionToken && onEnd) onEnd();
  };
  window.speechSynthesis.speak(utter);
}

// Canale suo (jarvis:orb-speaking), non il jarvis:orb-state che usa
// CaptureBar per idle/listening/processing: quel ciclo torna a "idle" da
// solo dopo un tempo fisso (2200ms, a prescindere da quanto dura la
// lettura vera) — condividerlo faceva rimpicciolire l'orb a metà frase
// per le risposte più lunghe, capitava "ogni tanto" solo perché le
// risposte brevi finivano prima di quei 2200ms. Con un canale a parte
// l'orb resta grande finché la lettura non è DAVVERO finita.
// Un tetto massimo, non aggirabile da nessun percorso: se per qualunque
// motivo (un browser che non manda mai "onended"/"onend", una promessa di
// play() che resta appesa) l'orb non tornasse mai a riposo da solo, dopo
// 20 secondi si spegne comunque — nessuna risposta vera dura così a lungo.
let speakingSafetyTimer = null;

function setOrbSpeaking(active) {
  if (typeof window === "undefined") return;
  if (speakingSafetyTimer) {
    clearTimeout(speakingSafetyTimer);
    speakingSafetyTimer = null;
  }
  if (active) {
    speakingSafetyTimer = setTimeout(() => {
      speakingSafetyTimer = null;
      window.dispatchEvent(new CustomEvent("jarvis:orb-speaking", { detail: false }));
    }, 20000);
  }
  window.dispatchEvent(new CustomEvent("jarvis:orb-speaking", { detail: active }));
}

// Interrompe qualunque lettura in corso prima di iniziarne una nuova —
// altrimenti due letture si accavallano e diventano incomprensibili.
export function speak(text, { rate = 1, onEnd, onStart } = {}) {
  if (!isSpeechSupported() || !text) return;
  window.speechSynthesis.cancel();
  sessionToken += 1;
  const sentences = splitIntoSentences(text);
  speakQueue(sentences, 0, sessionToken, {
    rate,
    onStart: () => {
      setOrbSpeaking(true);
      onStart?.();
    },
    onEnd: () => {
      setOrbSpeaking(false);
      onEnd?.();
    },
  });
}

export function stopSpeaking() {
  setOrbSpeaking(false);
  sessionToken += 1; // la catena in corso si vede scavalcata e si ferma da sola
  interrompiAudio?.();
  try { Promise.resolve(voceLocaleMac()?.postMessage("__ferma__")).catch(() => {}); } catch {}
  try { sharedAudioEl?.pause(); } catch {}
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

// Nome dell'evento con cui il banner in Impostazioni/Home si accorge che
// la quota mensile gratuita di ElevenLabs (10.000 caratteri) è finita —
// non un errore da nascondere, l'utente ha chiesto di saperlo.
export const VOICE_QUOTA_EVENT = "jarvis:voice-quota-exceeded";

// Un'unica voce per tutte e tre le app. In ordine: Deepgram (voce neurale italiana, credito gratuito; frase per frase, così non si
// taglia e parte subito) → ElevenLabs (ripiego se Deepgram manca o non risponde) → voce del sistema. Se ElevenLabs dice "quota
// finita" non lo si ritenta per tutta la sessione. lingua: "it" (predefinita) o "en" per le conferme brevi in inglese.
// Le voci italiane disponibili su Deepgram (Aura-2). La scelta si salva in localStorage ("jarvis:voce")
// e viene mandata a /api/voce a ogni chiamata, così puoi cambiarla in diretta senza ripubblicare.
export const VOCI_ITALIANE = [
  { id: "aura-2-flavio-it", nome: "Flavio", stile: "profonda" },
  { id: "gemini-charon", nome: "Charon (Gemini)", stile: "profonda · gratis" },
  { id: "aura-2-elio-it", nome: "Elio", stile: "calma" },
  { id: "aura-2-dionisio-it", nome: "Dionisio", stile: "vivace" },
  { id: "aura-2-perseo-it", nome: "Perseo", stile: "chiara" },
  { id: "aura-2-cesare-it", nome: "Cesare", stile: "morbida" },
  { id: "aura-2-livia-it", nome: "Livia", stile: "brillante" },
  { id: "aura-2-cinzia-it", nome: "Cinzia", stile: "calda" },
  { id: "aura-2-maia-it", nome: "Maia", stile: "giovane" },
];
const VOCE_DEFAULT = "aura-2-flavio-it";

export function getVoceScelta() {
  if (typeof window === "undefined") return VOCE_DEFAULT;
  try {
    const v = localStorage.getItem("jarvis:voce");
    return VOCI_ITALIANE.some((x) => x.id === v) ? v : VOCE_DEFAULT;
  } catch {
    return VOCE_DEFAULT;
  }
}

export function setVoceScelta(id) {
  if (!VOCI_ITALIANE.some((x) => x.id === id)) return;
  try { localStorage.setItem("jarvis:voce", id); } catch {}
}

let elevenKo = false;
let voceNonConfigurata = false;

function spezza(testo, max = 320) {
  const frasi = splitIntoSentences(testo);
  const out = [];
  let cur = "";
  for (const f of frasi) {
    if ((cur + " " + f).trim().length > max && cur) { out.push(cur); cur = f; } else cur = (cur + " " + f).trim();
  }
  if (cur) out.push(cur);
  return out.flatMap((c) => (c.length > max + 80 ? c.match(new RegExp(`.{1,${max}}(\\s|$)`, "g")).map((x) => x.trim()) : [c]));
}

async function urlAudio(endpoint, body) {
  const r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) { const e = new Error("tts"); e.status = r.status; throw e; }
  return URL.createObjectURL(await r.blob());
}

function voceLocaleMac() {
  return typeof window !== "undefined" ? window.webkit?.messageHandlers?.voceMac || null : null;
}

async function urlAudioLocale(testo) {
  const mac = voceLocaleMac();
  if (!mac) throw new Error("voce locale assente");
  const pulito = preparaTestoVoce(String(testo || "").trim().slice(0, 500), "it").slice(0, 780).trim();
  if (!pulito) return null;
  const base64 = await mac.postMessage(pulito);
  if (typeof base64 !== "string" || !base64) throw new Error("audio locale vuoto");
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}

const FRASE_PROVA = "Eccomi. Hai un momento? Ti racconto come possiamo organizzare la giornata.";

function suona(url, primaVolta) {
  return new Promise((resolve, reject) => {
    const a = getSharedAudioEl();
    let chiuso = false;
    function completa(errore) {
      if (chiuso) return;
      chiuso = true;
      interrompiAudio = null;
      a.onplaying = a.onended = a.onerror = null;
      URL.revokeObjectURL(url);
      if (errore) reject(errore);
      else resolve();
    }
    interrompiAudio = () => completa(new Error("interrotta"));
    a.onplaying = () => {
      a.onplaying = null;
      setOrbSpeaking(true);
      primaVolta?.();
    };
    a.onended = () => completa();
    a.onerror = () => completa(new Error("audio"));
    a.src = url;
    a.play().catch(completa);
  });
}

// Il confronto usa sempre la stessa frase e mai una voce di riserva.
export async function provaVoce(id, conferma) {
  stopSpeaking();
  const token = sessionToken;
  try {
    const url = await urlAudio("/api/voce", {
      voce: id, lingua: "it", anteprima: true,
      testo: FRASE_PROVA,
    });
    if (token !== sessionToken) { URL.revokeObjectURL(url); return; }
    await suona(url, () => {
      if (token === sessionToken) conferma("ok");
    });
  } catch {
    if (token === sessionToken) conferma("errore");
  } finally {
    if (token === sessionToken) setOrbSpeaking(false);
  }
}

// Prova solo la voce locale del Mac (Kokoro), mai una voce online di riserva.
export async function provaVoceLocale(onEsito) {
  stopSpeaking();
  const token = sessionToken;
  try {
    const url = await urlAudioLocale(FRASE_PROVA);
    if (!url) throw new Error("audio locale vuoto");
    if (token !== sessionToken) { URL.revokeObjectURL(url); return; }
    await suona(url, () => {
      if (token === sessionToken) onEsito?.("ok");
    });
  } catch {
    if (token === sessionToken) onEsito?.("errore");
  } finally {
    if (token === sessionToken) setOrbSpeaking(false);
  }
}

export async function speakSmart(text, { onEnd, onStart, lingua = "it" } = {}) {
  if (typeof window !== "undefined" && window.jarvisVoceInPausa) { onEnd?.(); return; }
  if (!text) return;
  const token = ++sessionToken;
  interrompiAudio?.();
  try { window.speechSynthesis?.cancel(); getSharedAudioEl()?.pause(); } catch {}
  let partito = false;
  const avvio = () => { if (!partito) { partito = true; onStart?.(); } };
  const finito = () => { setOrbSpeaking(false); onEnd?.(); };
  let bloccato = false;
  let giaSuonato = false;
  // 0) Voce italiana locale sul Mac (Kokoro): zero rete e zero costi;
  //    se fallisce prima di parlare passa alla voce online.
  if (lingua === "it" && voceLocaleMac()) {
    try {
      const pezzi = spezza(text);
      let prossimo = urlAudioLocale(pezzi[0]);
      for (let i = 0; i < pezzi.length; i++) {
        const url = await prossimo;
        if (token !== sessionToken) { if (url) URL.revokeObjectURL(url); return; }
        prossimo = i + 1 < pezzi.length ? urlAudioLocale(pezzi[i + 1]) : null;
        prossimo?.then((u) => { if (u && token !== sessionToken) URL.revokeObjectURL(u); }, () => {});
        if (!url) continue;
        await suona(url, () => { giaSuonato = true; avvio(); });
        if (token !== sessionToken) return;
      }
      finito();
      return;
    } catch (e) {
      if (e?.name === "NotAllowedError") bloccato = true;
      if (token !== sessionToken) return;
      if (giaSuonato) { finito(); return; }
    }
  }
  // 1) Deepgram (voce unica, a pezzi brevi): se un pezzo ha un singhiozzo temporaneo riprova una volta
  //    senza mai saltare a ElevenLabs (che cambierebbe voce a caso tra una risposta e l'altra).
  if (!bloccato && !voceNonConfigurata) {
    try {
      const pezzi = spezza(text);
      const voceScelta = getVoceScelta();
      const chiediPezzo = async (pezzo) => {
        try { return await urlAudio("/api/voce", { testo: pezzo, lingua, voce: voceScelta }); }
        catch (e) {
          if (e?.status === 503) { voceNonConfigurata = true; throw e; }
          return urlAudio("/api/voce", { testo: pezzo, lingua, voce: voceScelta });
        }
      };
      let prossimo = chiediPezzo(pezzi[0]);
      for (let i = 0; i < pezzi.length; i++) {
        const url = await prossimo;
        if (token !== sessionToken) { URL.revokeObjectURL(url); return; }
        prossimo = i + 1 < pezzi.length ? chiediPezzo(pezzi[i + 1]) : null;
        prossimo?.catch(() => {});
        await suona(url, () => { giaSuonato = true; avvio(); });
        if (token !== sessionToken) return;
      }
      finito();
      return;
    } catch (e) {
      if (e?.name === "NotAllowedError") bloccato = true;
      if (token !== sessionToken) return;
      if (giaSuonato) { finito(); return; }
    }
  }
  // 2) ElevenLabs: SOLO se /api/voce non è proprio configurato (503), mai come sostituto casuale di Deepgram
  if (!bloccato && voceNonConfigurata && !elevenKo) {
    try {
      const url = await urlAudio("/api/voice", { text });
      if (token !== sessionToken) return;
      await suona(url, avvio);
      finito();
      return;
    } catch (e) {
      if (e?.status === 429) { elevenKo = true; if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(VOICE_QUOTA_EVENT)); }
      if (e?.name === "NotAllowedError") bloccato = true;
      if (token !== sessionToken) return;
    }
  }
  // 3) la voce del sistema (ultima spiaggia)
  if (!bloccato) speak(text, { onEnd, onStart });
  else finito();
}

// Lettura in streaming: inizia a far partire la voce già dalla PRIMA frase completa
// mentre l'AI sta ancora scrivendo il resto, con al massimo 1 frase preparata in anticipo
// (prefetch intelligente: zero ingorghi su Deepgram, zero pause tra una frase e l'altra).
export function createSpeechStream({ lingua = "it", onStart, onEnd, onFrase } = {}) {
  const token = ++sessionToken;
  interrompiAudio?.();
  try { window.speechSynthesis?.cancel(); getSharedAudioEl()?.pause(); } catch {}
  const voceScelta = getVoceScelta();
  let partito = false;
  let chiuso = false;
  let arrivoFinito = false;
  let ignoraResto = false;
  let primaEstratta = false;
  let buffer = "";
  let inRiproduzione = false;
  let bloccato = false;
  const coda = []; // [{ testo, promessa: Promise<string> | null }]

  const avvio = () => { if (!partito) { partito = true; onStart?.(); } };
  const termina = () => {
    if (chiuso) return;
    chiuso = true;
    setOrbSpeaking(false);
    if (token === sessionToken) onEnd?.();
  };

  const chiediPezzo = async (pezzo) => {
    if (chiuso || token !== sessionToken) return null;
    if (lingua === "it" && voceLocaleMac()) {
      try { return await urlAudioLocale(pezzo); }
      catch {
        if (chiuso || token !== sessionToken) return null;
        if (voceNonConfigurata) throw Object.assign(new Error("503"), { status: 503 });
      }
    }
    if (chiuso || token !== sessionToken) return null;
    if (voceNonConfigurata) throw Object.assign(new Error("503"), { status: 503 });
    try { return await urlAudio("/api/voce", { testo: pezzo, lingua, voce: voceScelta }); }
    catch (e) {
      if (chiuso || token !== sessionToken) return null;
      if (e?.status === 503) { voceNonConfigurata = true; throw e; }
      return urlAudio("/api/voce", { testo: pezzo, lingua, voce: voceScelta });
    }
  };

  // Avvia il fetch solo se non è già partito (max 1 frase in anticipo oltre a quella in riproduzione)
  function preparaVoce(voce) {
    if (!voce || voce.promessa || chiuso || token !== sessionToken || bloccato) return;
    voce.promessa = chiediPezzo(voce.testo);
    voce.promessa.catch(() => {});
  }

  function liberaCoda() {
    // Anche una sintesi già in corso può restituire un URL dopo lo stop.
    for (const voce of coda.splice(0)) {
      voce.promessa?.then(url => { if (url) URL.revokeObjectURL(url); }, () => {});
    }
  }

  function accodaTesto(grezzo) {
    const pulito = cleanText(grezzo).trim();
    if (!pulito || chiuso || token !== sessionToken || bloccato) return;
    for (const pezzo of spezza(pulito)) {
      coda.push({ testo: pezzo, promessa: null });
    }
    // Prepara subito la prima voce in coda (e la seconda solo se stiamo già suonando la prima)
    if (coda.length > 0) preparaVoce(coda[0]);
    drena();
  }

  async function drena() {
    if (inRiproduzione || chiuso || token !== sessionToken) return;
    inRiproduzione = true;
    try {
      while (coda.length > 0) {
        if (chiuso || token !== sessionToken) break;
        const voce = coda.shift();
        preparaVoce(voce);
        // Mentre questa frase si prepara/suona, prepara solo la prossima in coda (max 1 prefetch)
        if (coda.length > 0) preparaVoce(coda[0]);
        try {
          const url = await voce.promessa;
          if (chiuso || token !== sessionToken) { if (url) URL.revokeObjectURL(url); break; }
          if (coda.length > 0) preparaVoce(coda[0]);
          if (url) await suona(url, () => { onFrase?.(preparaTestoVoce(voce.testo, lingua)); avvio(); });
        } catch (e) {
          if (e?.name === "NotAllowedError") { bloccato = true; liberaCoda(); break; }
          if (voceNonConfigurata && !bloccato && token === sessionToken) {
            try {
              if (!elevenKo) {
                const url = await urlAudio("/api/voice", { text: voce.testo });
                if (chiuso || token !== sessionToken) { URL.revokeObjectURL(url); break; }
                await suona(url, () => { onFrase?.(preparaTestoVoce(voce.testo, lingua)); avvio(); });
              }
            } catch (err) {
              if (err?.status === 429) elevenKo = true;
              if (err?.name === "NotAllowedError") { bloccato = true; liberaCoda(); break; }
            }
          }
        }
      }
    } finally {
      if (chiuso || token !== sessionToken) liberaCoda();
      inRiproduzione = false;
      if (arrivoFinito && coda.length === 0) termina();
    }
  }

  return {
    push(chunk) {
      if (!chunk || chiuso || ignoraResto || token !== sessionToken) return;
      buffer += chunk;
      const idxFonti = buffer.indexOf("\n\nPagine trovate");
      if (idxFonti >= 0) {
        buffer = buffer.slice(0, idxFonti);
        ignoraResto = true;
      }
      // Prima frase: soglia più bassa (14 caratteri) così la voce parte ancora prima
      const { frasi, resto } = estraiFrasiPronte(buffer, { minChars: primaEstratta ? 24 : 14 });
      // Sul Mac avvia subito la prima frase. Raggruppa le successive
      // finché arriva altro testo, poi finish scarica anche il resto breve.
      if (lingua === "it" && voceLocaleMac() && frasi.length) {
        if (!primaEstratta) {
          primaEstratta = true;
          accodaTesto(frasi.shift());
        }
        const gruppo = frasi.join(" ");
        buffer = resto;
        if (gruppo.length >= 140) accodaTesto(gruppo);
        else if (gruppo) buffer = gruppo + " " + resto;
        return;
      }
      buffer = resto;
      if (frasi.length) primaEstratta = true;
      for (const f of frasi) accodaTesto(f);
    },
    finish() {
      if (chiuso || token !== sessionToken) return;
      arrivoFinito = true;
      if (buffer.trim()) {
        const codaFinale = buffer;
        buffer = "";
        accodaTesto(codaFinale);
      }
      if (!inRiproduzione && coda.length === 0) termina();
    },
    cancel() {
      chiuso = true;
      liberaCoda();
      if (token === sessionToken) stopSpeaking();
    },
  };
}

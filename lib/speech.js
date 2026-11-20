"use client";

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
  const parts = text.match(/[^.!?]+[.!?]*(\s+|$)/g);
  return (parts || [text]).map((s) => s.trim()).filter(Boolean);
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
  try { sharedAudioEl?.pause(); } catch {}
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

// Nome dell'evento con cui il banner in Impostazioni/Home si accorge che
// la quota mensile gratuita di ElevenLabs (10.000 caratteri) è finita —
// non un errore da nascondere, l'utente ha chiesto di saperlo.
export const VOICE_QUOTA_EVENT = "jarvis:voice-quota-exceeded";

// Un'unica voce per tutte e tre le app. In ordine: ElevenLabs (la voce scelta, a quota mensile) → Deepgram (voce neurale, credito
// gratuito; frase per frase, così non si taglia e parte subito) → voce del sistema. Se ElevenLabs dice "quota finita" non lo si ritenta
// per tutta la sessione (niente attesa inutile a ogni frase). lingua: "it" (predefinita) o "en" per le conferme brevi in inglese.
let elevenKo = false;

function spezza(testo, max = 420) {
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

function suona(url, primaVolta) {
  return new Promise((resolve, reject) => {
    const a = getSharedAudioEl();
    a.onplay = () => { setOrbSpeaking(true); primaVolta?.(); };
    a.onended = () => { URL.revokeObjectURL(url); resolve(); };
    a.onerror = () => { URL.revokeObjectURL(url); reject(new Error("audio")); };
    a.src = url;
    a.play().catch(reject);
  });
}

export async function speakSmart(text, { onEnd, onStart, lingua = "it" } = {}) {
  if (!text) return;
  const token = ++sessionToken;
  try { window.speechSynthesis?.cancel(); getSharedAudioEl()?.pause(); } catch {}
  let partito = false;
  const avvio = () => { if (!partito) { partito = true; onStart?.(); } };
  const finito = () => { setOrbSpeaking(false); onEnd?.(); };
  let bloccato = false;
  // 1) ElevenLabs
  if (!elevenKo) {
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
  // 2) Deepgram, a pezzi, il pezzo dopo già in preparazione mentre suona il primo
  if (!bloccato) {
    try {
      const pezzi = spezza(text);
      let prossimo = urlAudio("/api/voce", { testo: pezzi[0], lingua });
      for (let i = 0; i < pezzi.length; i++) {
        const url = await prossimo;
        if (token !== sessionToken) { URL.revokeObjectURL(url); return; }
        prossimo = i + 1 < pezzi.length ? urlAudio("/api/voce", { testo: pezzi[i + 1], lingua }) : null;
        prossimo?.catch(() => {});
        await suona(url, avvio);
        if (token !== sessionToken) return;
      }
      finito();
      return;
    } catch (e) {
      if (token !== sessionToken) return;
    }
  }
  // 3) la voce del sistema
  speak(text, { onEnd, onStart });
}

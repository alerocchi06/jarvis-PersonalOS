import { comandoSveglia, interpretaAscolto } from "./sveglia.js";

// Una sessione per volta. Le frasi di fondo non entrano nella barra e non
// vengono passate a invia. Una nuova sessione invalida tutti i vecchi eventi.
export function avviaAscolto({ SR, nome, stato, richiamo, invia, precedente, rivedi, sospendi, consentito = () => true, attesaFinaleMs = 1600, heartbeatMs = 0, ripartenzaHeartbeatMs = 250 }) {
  let attivo = true, corrente, pausa, ripresa, battito, errori = 0;
  function chiudi() {
    clearTimeout(pausa);
    clearTimeout(ripresa);
    clearTimeout(battito);
    const vecchio = corrente;
    corrente = null;
    try { vecchio?.abort(); } catch {}
  }
  function riparti(ms = 400) {
    chiudi();
    stato("");
    if (attivo) ripresa = setTimeout(avvia, ms);
  }
  function avvia(prefisso = null) {
    if (!attivo || !consentito()) return;
    const rec = new SR();
    corrente = rec;
    rec.lang = "it-IT";
    rec.continuous = true;
    rec.interimResults = true;
    let inAttesa = false, incompleto = null, segnalato = prefisso === "";
    const attesaNome = 8000;
    if (prefisso !== null) pausa = setTimeout(() => riparti(), prefisso === "" ? attesaNome - 400 : 5100);
    const valido = () => attivo && corrente === rec && consentito();
    // Battito anti-sospensione (solo browser web): se Safari/Chrome addormenta il microfono
    // senza inviare onend/onerror, riaggancia in silenzio quando non c'è una frase in corso.
    function armaBattito() {
      clearTimeout(battito);
      if (!(heartbeatMs > 0)) return;
      battito = setTimeout(() => {
        if (!valido() || inAttesa) return;
        riparti(ripartenzaHeartbeatMs);
      }, heartbeatMs);
    }
    rec.onresult = e => {
      if (!valido()) return;
      clearTimeout(pausa);
      armaBattito();
      errori = 0;
      inAttesa = false;
      incompleto = null;
      let comando = prefisso, definitivo = true;
      const prima = precedente();
      for (const r of Array.from(e.results)) {
        const frase = r[0].transcript.trim();
        const diretto = comandoSveglia(frase, nome);
        if (diretto !== null) comando = diretto;
        else if (comando !== null) comando = (comando + " " + frase).trim();
        if (!r.isFinal) definitivo = false;
      }
      const ultima = e.results[e.results.length - 1]?.[0]?.transcript || "";
      const seguito = comando === null;
      if (seguito && (!prima || interpretaAscolto(ultima, prima).tipo !== "domanda")) {
        stato("");
        return;
      }
      const azione = interpretaAscolto(comando ?? ultima, prima);
      if (definitivo && azione.tipo === "attendi") incompleto = comando;
      if (definitivo && azione.tipo === "pausa") { chiudi(); sospendi(); return; }
      if (definitivo && azione.tipo === "annulla") { riparti(); return; }
      const soloNome = comando === "" && definitivo;
      if (soloNome && !segnalato) {
        segnalato = true;
        richiamo?.();
      }
      stato(soloNome ? "Eccomi, ti ascolto…" : azione.tipo === "attendi" ? "Ti ascolto ancora…" : "Ti ascolto…");
      inAttesa = true;
      pausa = setTimeout(() => {
        if (!valido()) return;
        if (!definitivo || azione.tipo === "attendi" || (seguito && precedente() !== prima)) { riparti(); return; }
        chiudi();
        stato("");
        if (azione.tipo === "rivedi") rivedi(azione.testo);
        else invia(azione.testo, azione.tipo === "domanda");
      }, soloNome ? attesaNome : !definitivo || azione.tipo === "attendi" ? 5500 : attesaFinaleMs);
    };
    rec.onend = () => {
      if (!valido()) return;
      // Alcuni browser terminano da soli alla prima pausa. Conserva solo un
      // richiamo definitivo e incompleto, per una singola ripartenza breve.
      if (incompleto !== null && prefisso === null) {
        chiudi();
        ripresa = setTimeout(() => avvia(incompleto), 400);
      } else if (!inAttesa) riparti();
    };
    rec.onerror = e => {
      if (!valido()) return;
      if (["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error)) {
        chiudi();
        stato(e.error === "audio-capture" ? "Microfono non disponibile" : "Serve il permesso del microfono");
        return;
      }
      if (e.error !== "no-speech") errori++;
      if (errori >= 4) { chiudi(); stato("Ascolto interrotto. Riattiva Mani libere."); return; }
      riparti(500 * 2 ** errori);
    };
    try { rec.start(); armaBattito(); } catch { rec.onerror({ error: "avvio" }); }
  }
  avvia();
  return () => { attivo = false; chiudi(); };
}

// L'app Mac riconosce in locale il richiamo. Il sito riusa le stesse
// regole di pausa, correzione e annullamento della barra del browser.
export function riconoscitoreMac(eventi, ponte) {
  return class {
    start() {
      this.id = crypto.randomUUID();
      this.ricevi = e => {
        if (e.detail?.id !== this.id || typeof e.detail.frase !== "string") return;
        const risultato = [{ transcript: e.detail.frase }];
        risultato.isFinal = true;
        this.onresult({ results: [risultato] });
      };
      this.annulla = () => this.onerror?.({ error: "no-speech" });
      eventi.addEventListener("jarvis:mac-annulla", this.annulla);
      eventi.addEventListener("jarvis:mac-frase", this.ricevi);
      ponte.postMessage({ azione: "inizia", id: this.id });
    }
    abort() {
      eventi.removeEventListener("jarvis:mac-annulla", this.annulla);
      eventi.removeEventListener("jarvis:mac-frase", this.ricevi);
      ponte.postMessage({ azione: "fine", id: this.id });
    }
  };
}

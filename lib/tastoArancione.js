// "Tasto Arancione" (lancio rapido dei bot locali del Mac da iPhone/web in sicurezza):
// trasforma un'idea volante in una richiesta sicura per i bot Mac (/api/mausbot),
// applicando sempre lo scudo privacy (mai soldi, salute, posta o segreti).
import { eDatoPrivatoPerBotMac } from "./mausbotPonte.js";

export const MODELLI_TASTO_ARANCIONE = [
  {
    id: "idea-jarvis",
    titolo: "Idea per Jarvis",
    bot: "Einstein",
    placeholder: "Es. aggiungi un comando rapido per esportare i voti degli esami…",
    prefisso: "Analizza questa nuova idea per Jarvis e prepara una bozza chiara passo passo (solo analisi/bozza, senza modificare segreti o fare push):",
  },
  {
    id: "doc-mac",
    titolo: "Documento Mac",
    bot: "Archimede",
    placeholder: "Es. riassumi i punti chiave del file di Fisica 1 e prepara 5 flashcard…",
    prefisso: "Cerca nei miei Documenti del Secondo Cervello sul Mac e rispondi in italiano semplice:",
  },
  {
    id: "piano-rapido",
    titolo: "Piano rapido",
    bot: "MausBot",
    placeholder: "Es. imposta la struttura per un progetto o risolvi un blocco tecnico…",
    prefisso: "Prepara una proposta operativa chiara in 3 passi concreti (senza toccare file sensibili):",
  },
];

export const BOT_TASTO_ARANCIONE = ["Einstein", "MausBot", "Archimede", "Clover", "Ivy", "Kiwi"];

export function preparaRichiestaArancione({ bot, testo, modelloId = null } = {}) {
  const richiesta = String(testo || "").trim();
  if (!richiesta) return { ok: false, error: "Scrivi prima l'idea o la richiesta da mandare al Mac." };
  if (richiesta.length > 1000) return { ok: false, error: "Richiesta troppo lunga (massimo 1000 caratteri)." };
  if (eDatoPrivatoPerBotMac(richiesta)) {
    return { ok: false, error: "Per privacy soldi, salute e dati sensibili restano dentro Jarvis e non vanno ai bot del Mac." };
  }
  const modello = MODELLI_TASTO_ARANCIONE.find((m) => m.id === modelloId) || null;
  const botScelto = BOT_TASTO_ARANCIONE.includes(bot) ? bot : (modello?.bot || "Einstein");
  const corpo = modello ? `${modello.prefisso}\n\n${richiesta}` : richiesta;
  return {
    ok: true,
    bot: botScelto,
    testo: corpo.slice(0, 1450),
  };
}

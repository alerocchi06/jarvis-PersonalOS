// I comandi che Jarvis può mandare al tuo Mac. Una lista CHIUSA: niente
// scrittura di file, niente shell, niente cancellazioni, niente accesso ai
// tuoi dati. Pura (nessuna rete): la usano il server (per accettare solo
// comandi validi) E il programma che gira sul Mac (che li ricontrolla da
// solo, e rifiuta qualunque cosa fuori lista anche se il server fosse
// compromesso). Il programma del Mac esegue con execFile, mai con una shell.

// Nomi di app e di "Comandi rapidi": lettere, numeri, spazi e pochi segni.
// Niente virgolette, backslash, $, ;, &, |, `, <, >, newline.
const SAFE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._'’()+-]{0,59}$/u;

export const MUSIC_ACTIONS = ["play_pausa", "prossima", "precedente"];

export const MAC_COMMANDS = {
  apri_app: { descrizione: "Apri un'app", argomento: "il nome dell'app, come in Applicazioni (es. Spotify, Safari)" },
  musica: { descrizione: "Controlla la musica", argomento: "play_pausa, prossima o precedente" },
  volume: { descrizione: "Imposta il volume", argomento: "un numero da 0 a 100" },
  notifica: { descrizione: "Mostra una notifica sul Mac", argomento: "il testo, al massimo 120 caratteri" },
  comando_rapido: { descrizione: "Avvia un tuo Comando rapido (app Comandi)", argomento: "il nome esatto del comando rapido" },
};

// Restituisce { comando, argomento } normalizzato, oppure null se non è nella lista.
export function validateMacCommand(input) {
  const comando = typeof input?.comando === "string" ? input.comando.trim() : "";
  const raw = input?.argomento;
  const arg = raw === undefined || raw === null ? "" : String(raw).trim();
  switch (comando) {
    case "apri_app":
    case "comando_rapido":
      return SAFE_NAME.test(arg) ? { comando, argomento: arg } : null;
    case "musica":
      return MUSIC_ACTIONS.includes(arg) ? { comando, argomento: arg } : null;
    case "volume": {
      if (!/^\d{1,3}$/.test(arg)) return null;
      const n = Number(arg);
      return n >= 0 && n <= 100 ? { comando, argomento: String(n) } : null;
    }
    case "notifica":
      // Non può cominciare con "-": verrebbe letto da osascript come un'opzione.
      return arg.length >= 1 && arg.length <= 120 && !arg.startsWith("-") && !/[\u0000-\u001f]/.test(arg) ? { comando, argomento: arg } : null;
    default:
      return null;
  }
}

// La frase che vedi sul pulsante di conferma.
export function describeMacCommand({ comando, argomento }) {
  switch (comando) {
    case "apri_app": return `Sul Mac: apri ${argomento}`;
    case "musica": return `Sul Mac: musica — ${{ play_pausa: "play / pausa", prossima: "brano successivo", precedente: "brano precedente" }[argomento]}`;
    case "volume": return `Sul Mac: volume al ${argomento}%`;
    case "notifica": return `Sul Mac: mostra la notifica «${argomento}»`;
    case "comando_rapido": return `Sul Mac: avvia il Comando rapido «${argomento}»`;
    default: return "Sul Mac: comando sconosciuto";
  }
}

// Come si esegue, SENZA shell: { file, args }. Ogni valore passa da qui dopo
// la validazione, e va a execFile come elemento di un array (mai incollato in
// una stringa di comando). `musicApp`: "Music" (predefinita) o "Spotify".
export function execFor(cmd, { musicApp = "Music" } = {}) {
  const v = validateMacCommand(cmd);
  if (!v) return null;
  const app = musicApp === "Spotify" ? "Spotify" : "Music";
  switch (v.comando) {
    case "apri_app": return { file: "open", args: ["-a", v.argomento] };
    case "comando_rapido": return { file: "shortcuts", args: ["run", v.argomento] };
    case "volume": return { file: "osascript", args: ["-e", `set volume output volume ${v.argomento}`] };
    case "musica": {
      const verb = { play_pausa: "playpause", prossima: "next track", precedente: "previous track" }[v.argomento];
      return { file: "osascript", args: ["-e", `tell application "${app}" to ${verb}`] };
    }
    case "notifica":
      // Il testo viaggia come argomento dello script, non dentro il suo codice.
      return { file: "osascript", args: ["-e", "on run argv", "-e", 'display notification (item 1 of argv) with title "Jarvis"', "-e", "end run", "--", v.argomento] };
    default: return null;
  }
}

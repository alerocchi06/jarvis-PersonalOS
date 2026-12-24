// Mark XII · Instradamento puro dei turni vocali/testuali della barra comandi,
// separato dalla componente UI e dall'esecuzione delle azioni.
// Garantisce che pausa, stop, conferme Sì/No, selezioni parziali ("Solo la seconda alle nove")
// e cambi argomento vengano gestiti sempre nello stesso ordine deterministico.
import { classificaComandoVoce } from "./voceMacV2.js";
import { classificaConfermaVocale, eConfermaAttiva } from "./voceConferma.js";
import { applicaSeguitoMultiAzione } from "./dialogoMultiAzione.js";
import { seguitoVoce } from "./turnoMac.js";

export function instradaTurnoVoce({
  testo,
  continua = false,
  precedente = "",
  multiFragments = null,
  confermaMeta = null,
  now = Date.now(),
} = {}) {
  const grezzo = String(testo || "").trim();
  if (!grezzo) return { azione: "ignora" };

  // 1) I comandi diretti di pausa/stop hanno sempre la precedenza assoluta:
  // non chiamano mai l'AI e non confermano mai azioni in sospeso.
  const cmd = classificaComandoVoce(grezzo);
  if (cmd.tipo === "pausa") return { azione: "pausa", chiudiSospesi: true };
  if (cmd.tipo === "fine") return { azione: "fine", chiudiSospesi: false };
  const testoPulito = cmd.tipo === "domanda" ? cmd.testo : grezzo;

  // 2) Se è aperta una multi-cattura, verifica selezioni/modifiche parziali ("Solo la seconda alle nove"),
  // conferma totale o annullamento prima di trattare la frase come nuova domanda.
  if (Array.isArray(multiFragments) && multiFragments.length > 0) {
    const seguito = applicaSeguitoMultiAzione(multiFragments, testoPulito);
    if (seguito.tipo === "parziale" || seguito.tipo === "tutte") {
      return {
        azione: "multi-esegui",
        tipoSeguito: seguito.tipo,
        fragments: seguito.fragments,
        indici: seguito.indici || multiFragments.map((_, i) => i),
        modifica: seguito.modifica || "",
      };
    }
    if (seguito.tipo === "annulla") {
      return { azione: "multi-annulla" };
    }
    // Cambio argomento: chiude la multi-cattura senza eseguire nulla e prosegue con la nuova domanda.
    const frase = continua && precedente ? seguitoVoce(testoPulito, precedente) : testoPulito;
    return { azione: "domanda", frase, chiudiSospesi: true };
  }

  // 3) Se è aperta un'altra conferma vocale esplicita (es. spostamento categoria), intercetta Sì/No.
  if (confermaMeta) {
    if (eConfermaAttiva(confermaMeta, now)) {
      const esito = classificaConfermaVocale(testoPulito);
      if (esito === "si") return { azione: "conferma-si" };
      if (esito === "no") return { azione: "conferma-no" };
    }
    const frase = continua && precedente ? seguitoVoce(testoPulito, precedente) : testoPulito;
    return { azione: "domanda", frase, chiudiSospesi: true };
  }

  // 4) Domanda o cattura normale
  const frase = continua && precedente ? seguitoVoce(testoPulito, precedente) : testoPulito;
  return { azione: "domanda", frase, chiudiSospesi: false };
}

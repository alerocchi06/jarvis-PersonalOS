// La posta: cerca e riassume le tue email (Gmail, SOLA LETTURA). Può usare
// l'AI gratuita (come gli altri, tranne i soldi: se il discorso tocca cifre o conti passa a Claude). Lavora nell'Ufficio agenda
// (stanza condivisa con il Pianificatore, vedi lib/casaPixel.js).
export default {
  id: "posta",
  icona: "✉️",
  nome: "Posta",
  descrizione: "Cerca nelle tue email (Gmail, solo lettura): chi ti ha scritto, cosa non hai letto, quando arriva un pacco.",
  suggerimenti: [
    "Quali sono le email importanti di oggi?",
    "Ho email non lette importanti?",
    "Cosa mi ha scritto Marco di recente?",
    "Cerca nelle email: biglietto",
    "Cosa mi ha scritto l'ultima persona?",
    "Scrivimi una bozza di risposta all'ultima mail",
  ],
  ruolo: "Rispondi sulle email dell'utente: cerca e riassumi, senza mai inventare. Parti dall'anteprima; se serve il contenuto preciso di UNA email (es. «cosa dice la mail di Marco») usa leggi_email con il suo id. Riassumi: non ripetere i testi interi. Se ti chiede una risposta a una mail, leggila con leggi_email e scrivi una BOZZA breve e cortese in italiano, da copiare: tu non puoi inviare niente (la posta è in sola lettura) e lo devi dire. Se Gmail non è collegato, dillo.",
  tools: ["email_recenti", "cerca_email", "leggi_email"],
  gratis: true,
  priorita: 1,
  trigger: /(\bemail\b|\be-mail\b|\bmail\b|\bposta\b|gmail|casella|\bmessaggi\b.*\bricevut|ti ha scritto|mi ha scritto|ho ricevuto|\bpacc[oh]|spedizion|tracciament|bozza (di )?risposta|scrivi.{0,20}risposta a)/i,
};

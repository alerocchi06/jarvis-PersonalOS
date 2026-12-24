// Mark XIV.1 (D01–D04) — Logica pura per il prototipo interno «Nuova Scheda» di Jarvis.
// Dati solo sintetici per il confronto tra Variante A (anello centrale) e Variante B (prossimo impegno).
// Rispetta modalità schermo condiviso (nasconde dettagli privati) e Spunti disattivati.

export const COLLEGAMENTI_DEFAULT = Object.freeze([
  { id: "orario", nome: "Università", url: "https://didattica.universita.it" },
  { id: "mail", nome: "Posta", url: "https://mail.google.com" },
  { id: "cal", nome: "Calendario", url: "https://calendar.google.com" },
  { id: "jarvis", nome: "Apri Jarvis", url: "/" },
]);

export const DATI_SINTETICI_SCHEDA = Object.freeze({
  prossimoImpegno: {
    titolo: "Lezione Fisica I · Aula B",
    orario: "14:15 – 15:45",
    tipo: "universita",
    privato: false,
  },
  ripresa: {
    etichetta: "Riprendi",
    descrizione: "Piano studio Fisica I · 2 fasce da confermare",
    azione: "/?vai=universita",
    privato: true,
  },
});

export function preparaStatoNuovaScheda({
  variante = "A",
  impegno = DATI_SINTETICI_SCHEDA.prossimoImpegno,
  ripresa = DATI_SINTETICI_SCHEDA.ripresa,
  schermoCondiviso = false,
  spuntiAttivi = true,
  autenticato = true,
  serverRaggiungibile = true,
} = {}) {
  const v = variante === "B" ? "B" : "A";
  // D03: dopo uscita o con server irraggiungibile nessun dato personale mostrato
  if (!autenticato) {
    return {
      variante: v,
      mostraDatiPersonali: false,
      impegnoVisibile: null,
      azionePrincipale: { etichetta: "Accedi a Jarvis", href: "/login" },
      statoConnessione: "disconnesso",
    };
  }

  const impegnoVisibile = !schermoCondiviso && serverRaggiungibile && impegno
    ? impegno
    : null;

  const mostraRipresa = spuntiAttivi && !schermoCondiviso && serverRaggiungibile && Boolean(ripresa);

  const azionePrincipale = mostraRipresa
    ? { etichetta: ripresa.etichetta || "Riprendi", descrizione: ripresa.descrizione, href: ripresa.azione || "/" }
    : { etichetta: "Nuova richiesta", descrizione: "Chiedi o segna qualcosa su Jarvis", href: "/" };

  return {
    variante: v,
    mostraDatiPersonali: !schermoCondiviso,
    impegnoVisibile,
    azionePrincipale,
    statoConnessione: serverRaggiungibile ? "online" : "offline",
  };
}

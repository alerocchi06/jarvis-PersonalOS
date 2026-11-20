// Le regole dell'offline vero (nov 2026, fase E punto 45), in un file solo che serve a due posti: il service worker
// (public/sw.js, via importScripts) e i test (tests/offline.test.mjs). Nessuna rete e nessun browser qui: solo "questa
// richiesta va messa in coda se manca la rete?", "questa lettura si tiene in cache?" e "questa risposta si riprova?".
(function (radice) {
  // Scritture che si possono fare senza rete e mandare dopo: tutte semplici e, rimandate, danno lo stesso risultato
  // (le abitudini impostano un valore; una cattura, un compito o una spesa sono voci nuove che l'utente ha già deciso).
  var CODA = [
    ["POST", /^\/api\/capture$/],
    ["POST", /^\/api\/tasks$/],
    ["POST", /^\/api\/tasks\/[^/]+\/complete$/],
    ["POST", /^\/api\/habits$/],
    ["POST", /^\/api\/expenses$/],
    ["POST", /^\/api\/health\/mood$/],
    ["POST", /^\/api\/medicines$/],                   // farmaco preso: imposta un valore
    ["PATCH", /^\/api\/profile$/],                    // le impostazioni a campi: il profilo si aggiorna anche nella copia offline
    ["PATCH", /^\/api\/health\/shopping-list$/],     // spunte alla spesa: imposta un valore, si riprova uguale
  ];
  // Letture da tenere per quando la rete manca (solo l'ultima risposta buona, usata SOLO se la rete non risponde).
  // Tutto ciò che l'app legge da /api, TRANNE accessi, flussi in diretta, chiamate che costano o agiscono (AI, voce, cron, Mac,
  // telefono, esportazioni, ricerche): quelle servono solo in diretta.
  var NON_LETTURE = /^\/api\/(auth|login|cron|mac|voice|voice-live|jarvis|ask|ricerche|ricerca|mcp|link|backup|export|widget|telegram|phone|transcribe|translate|translate-speech|push|usage-stats|search|interroga|ripasso|impara|documenti|capture|email|mail-digest|bank)(\/|$)/;
  var LETTURE = /^\/api\//;

  function siCoda(metodo, percorso) {
    var m = String(metodo || "").toUpperCase();
    for (var i = 0; i < CODA.length; i++) if (CODA[i][0] === m && CODA[i][1].test(percorso)) return true;
    return false;
  }
  function siTieneLettura(percorso) { return LETTURE.test(percorso) && !NON_LETTURE.test(percorso); }

  // Dopo un tentativo di rispedire: "togli" (fatto, o rifiutato per sempre), "riprova" (rete o server giù: si resta in coda)
  // oppure "fermati" (sessione scaduta: serve un nuovo accesso, ma non si butta niente).
  var MAX_TENTATIVI = 5;
  function esito(stato, tentativi) {
    if (stato >= 200 && stato < 300) return "togli";
    if (stato === 401 || stato === 403) return "fermati";
    if (stato === 408 || stato === 429 || stato >= 500) return (tentativi || 0) + 1 >= MAX_TENTATIVI ? "togli" : "riprova";
    return "togli";   // 4xx: la richiesta è sbagliata, rimandarla non la sistema
  }

  var api = { siCoda: siCoda, siTieneLettura: siTieneLettura, esito: esito, MAX_TENTATIVI: MAX_TENTATIVI };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else radice.OfflineRegole = api;
})(typeof self !== "undefined" ? self : this);

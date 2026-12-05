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
  var NON_LETTURE = /^\/api\/(auth|login|cron|mac|voice|voice-live|jarvis|ask|ricerche|ricerca|mcp|link|backup|export|widget|telegram|phone|transcribe|translate|translate-speech|push|usage-stats|search|interroga|ripasso|impara|documenti|capture|email|mail-digest|bank|insieme)(\/|$)/;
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

  // Profilo scritto senza rete e rimandato dopo (1 dic 2026). La scrittura in coda porta il campo INTERO (es. tutta l'Università,
  // con le spunte del piano di studio) com'era in quel momento: rimandata ore dopo, magari solo a un nuovo accesso, cancellava
  // tutto ciò che era cambiato intanto (spunte date dal computer, o dallo stesso telefono dopo). Ora si rimanda solo la DIFFERENZA:
  // unisci3(base, mio, server) = la copia attuale del server, più quello che l'utente aveva cambiato rispetto a `base` (com'era il
  // campo quando la scrittura è finita in coda). Senza `base` (scritture messe in coda prima di questa regola) non si toglie niente:
  // gli elenchi si sommano, così una spunta non si perde mai.
  function uguali(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function oggetto(x) { return x !== null && typeof x === "object" && !Array.isArray(x); }
  function semplice(x) { return x === null || typeof x !== "object"; }
  function conId(x) { return oggetto(x) && x.id != null; }
  function unisci3(base, mio, server) {
    if (uguali(mio, base)) return server;           // l'utente non l'aveva toccato: vale quello di adesso
    if (uguali(server, base)) return mio;           // intanto non l'ha toccato nessun altro: vale il suo
    if (mio === undefined) return server;           // tolto da lui ma cambiato altrove: meglio tenerlo che perderlo
    if (server === undefined && base !== undefined) return mio;
    if (oggetto(mio) && oggetto(server)) {
      var b = oggetto(base) ? base : {};
      var out = {};
      var chiavi = Object.keys(server).concat(Object.keys(mio).filter(function (k) { return !(k in server); }));
      for (var i = 0; i < chiavi.length; i++) {
        var k = chiavi[i];
        var v = unisci3(b[k], mio[k], server[k]);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    if (Array.isArray(mio) && Array.isArray(server)) {
      var bArr = Array.isArray(base) ? base : [];
      if (mio.concat(server, bArr).every(semplice)) {
        // elenchi di valori (le spunte del piano): si tolgono quelli che LUI ha tolto, si aggiungono quelli che LUI ha aggiunto
        var tolti = bArr.filter(function (x) { return mio.indexOf(x) < 0; });
        var aggiunti = mio.filter(function (x) { return bArr.indexOf(x) < 0 && server.indexOf(x) < 0; });
        return server.filter(function (x) { return tolti.indexOf(x) < 0; }).concat(aggiunti);
      }
      if (mio.concat(server, bArr).every(conId)) {
        // elenchi di cose con un id (esami, orario, argomenti): una per una
        var per = function (arr) { var m = {}; arr.forEach(function (x) { m[String(x.id)] = x; }); return m; };
        var pb = per(bArr), pm = per(mio), ps = per(server);
        var ids = server.map(function (x) { return String(x.id); }).concat(mio.map(function (x) { return String(x.id); }).filter(function (id) { return !(id in ps); }));
        var res = [];
        for (var j = 0; j < ids.length; j++) {
          var w = unisci3(pb[ids[j]], pm[ids[j]], ps[ids[j]]);
          if (w !== undefined) res.push(w);
        }
        return res;
      }
    }
    return mio;                                     // cambiato da tutti e due, e non si può fondere: vince l'ultimo gesto suo
  }

  // Un task completato offline: la copia salvata di /api/tasks lo segna subito come fatto, così anche ricaricando la pagina senza rete
  // non torna "da fare" (5 dic 2026, brainstorming con Gemini). Uguale al server: se è già fatto non si tocca. Ritorna la lista nuova
  // o null se non c'è niente da cambiare.
  function segnaFatto(lista, id, quando) {
    if (!Array.isArray(lista)) return null;
    var cambiato = false;
    var nuova = lista.map(function (t) {
      if (!t || t.id !== id || t.completedAt) return t;
      cambiato = true;
      var c = {}; for (var k in t) c[k] = t[k];
      c.completedAt = quando;
      return c;
    });
    return cambiato ? nuova : null;
  }

  var api = { siCoda: siCoda, siTieneLettura: siTieneLettura, esito: esito, MAX_TENTATIVI: MAX_TENTATIVI, unisci3: unisci3, segnaFatto: segnaFatto };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else radice.OfflineRegole = api;
})(typeof self !== "undefined" ? self : this);

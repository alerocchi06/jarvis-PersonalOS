// Un'app "Aggiunta alla schermata Home" su iOS gira in un contesto WebKit a
// parte (standalone) che non riusa in modo affidabile la cache disco di
// Safari — verificato dal vivo (screen recording): la stessa apertura da
// icona ha impiegato ~28s contro i ~7s di una scheda Safari già aperta,
// sulla stessa rete. La cache di un Service Worker vive fuori da Safari,
// pensata apposta per questo: sopravvive alla chiusura del processo e
// rende i file già scaricati disponibili all'istante alla riapertura,
// indipendentemente da come si apre l'app o da quanto è lenta la rete in
// quel momento.
//
// CACHE_NAME va cambiato a mano solo se questa strategia deve cambiare
// davvero (non a ogni deploy: i nomi dei file JS/CSS sotto _next/static/
// includono già un hash del contenuto, quindi una build nuova produce da
// sola URL nuovi che il Cache First sotto scarica e mette in cache al
// primo colpo, senza mai servire un file vecchio al posto del nuovo).
importScripts("/offline-regole.js");

const CACHE_NAME = "jarvis-static-v1";
// Offline vero (nov 2026): ultima pagina e ultime letture buone, usate SOLO se la rete non risponde (online vince sempre
// la rete, mai un dato vecchio al posto di quello vero), e la coda delle scritture fatte senza rete.
const CACHE_PAGINE = "jarvis-pagine-v1";
const CACHE_DATI = "jarvis-dati-v1";
const MAX_DATI = 200;

// Ogni deploy produce file con nomi nuovi e quelli vecchi restano in
// cache per sempre — decine di deploy al giorno nei periodi di lavoro
// intenso, e la cache sul telefono cresceva senza limite finché iOS,
// a corto di spazio, non la svuotava tutta insieme (riapertura lenta da
// capo). Una build intera sta in poche decine di file: oltre questo
// tetto si scartano le voci più vecchie (cache.keys() le restituisce
// in ordine di inserimento). Se per caso se ne scarta una ancora in
// uso, si riscarica al prossimo colpo — nessun danno.
const MAX_ENTRIES = 300;

async function prune(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_ENTRIES) return;
  await Promise.all(keys.slice(0, keys.length - MAX_ENTRIES).map((key) => cache.delete(key)));
}

self.addEventListener("install", (event) => {
  // Attiva subito la versione nuova invece di aspettare che tutte le
  // schede vecchie si chiudano — per un'app personale a un solo utente
  // conta di più avere sempre l'ultima versione che evitare un istante di
  // incoerenza tra schede aperte insieme.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE_NAME && n !== CACHE_PAGINE && n !== CACHE_DATI).map((n) => caches.delete(n))))
      // Anche la cache accumulata finora, al primo avvio di questa
      // versione — non solo da qui in avanti.
      .then(() => caches.open(CACHE_NAME))
      .then(prune)
      .then(() => self.clients.claim())
  );
});

// Solo _next/static/ (script, chunk, font — tutti con un hash del
// contenuto nel nome) passa da qui: cache-first, sicuro perché un
// contenuto diverso ha sempre un URL diverso, non serve mai invalidare a
// mano. L'HTML della pagina, le chiamate /api/* e tutto il resto non
// toccano questa cache — devono restare sempre vive, mai una risposta
// vecchia al posto dei dati veri.
// Notifiche push (al posto degli avvisi Telegram, Parte 6.2): il server
// (lib/push.js) manda solo un pacchetto JSON, tocca a noi trasformarlo in
// una notifica vera — questo è l'unico posto dove può succedere, un
// service worker gira anche ad app chiusa.
self.addEventListener("push", (event) => {
  let payload = { title: "Jarvis", body: "" };
  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }
  event.waitUntil(
    self.registration.showNotification(payload.title || "Jarvis", {
      body: payload.body || "",
      icon: "/icon",
      badge: "/icon",
      tag: payload.tag,
      actions: Array.isArray(payload.actions) ? payload.actions.slice(0, 2) : undefined,
      data: { ...(payload.data || {}), url: payload.url || "/" },
    })
  );
});

// Un tocco sulla notifica porta dentro l'app, sulla scheda giusta se
// "url" la indica (es. una prenotazione da confermare) — riusa una scheda
// già aperta invece di aprirne sempre una nuova, se ce n'è una.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = data.url || "/";

  function openApp() {
    return self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const c of clientList) {
        if (c.url.startsWith(self.location.origin) && "focus" in c) {
          const target = new URL(url, self.location.origin).href;
          const nav = "navigate" in c && c.url !== target ? c.navigate(url).catch(() => c) : Promise.resolve(c);
          return nav.then(() => c.focus());
        }
      }
      return self.clients.openWindow(url);
    });
  }

  const post = (path, body) =>
    fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    }).then((r) => {
      if (!r.ok) throw new Error(`${path} ${r.status}`);
    });

  // Tasti rapidi sotto la notifica: fanno il lavoro da qui, senza aprire
  // l'app. Se qualcosa va storto (sessione scaduta, rete) si apre l'app,
  // così il gesto non si perde in silenzio.
  let quick = null;
  if (event.action === "medicine-taken" && Array.isArray(data.medicines) && data.medicines.length > 0) {
    quick = {
      work: () => post("/api/medicines", { names: data.medicines, taken: true }),
      done: "Segnate come prese ✓",
    };
  } else if (event.action === "meal-log" && data.meal?.description) {
    quick = {
      work: () =>
        post("/api/nutrition/estimate", {
          description: data.meal.description,
          dietTotalKcal: data.meal.totalKcal,
          dietMealKey: data.meal.key,
        }),
      done: "Pasto registrato ✓",
    };
  }

  if (quick) {
    event.waitUntil(
      quick
        .work()
        .then(async () => {
          await self.registration.showNotification(quick.done, { tag: "quick-action", silent: true, icon: "/icon", badge: "/icon" });
          await new Promise((r) => setTimeout(r, 3500));
          const shown = await self.registration.getNotifications({ tag: "quick-action" });
          shown.forEach((n) => n.close());
        })
        .catch(openApp)
    );
    return;
  }

  event.waitUntil(openApp());
});

// ---- Coda delle scritture senza rete (IndexedDB "jarvis-offline", archivio "coda") ----
function apriDb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("jarvis-offline", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("coda", { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function dbTutte(modo, fn) {
  const db = await apriDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("coda", modo);
    const out = fn(tx.objectStore("coda"));
    tx.oncomplete = () => { db.close(); resolve(out && out.result !== undefined ? out.result : undefined); };
    tx.onerror = () => { db.close(); reject(tx.error); };
    tx.onabort = () => { db.close(); reject(tx.error || new Error("tx aborted")); };
  });
}
const elenco = () => dbTutte("readonly", (s) => s.getAll());
async function annunciaCoda(eventi) {
  const n = (await elenco().catch(() => [])).length;
  const clienti = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  clienti.forEach((c) => c.postMessage({ tipo: "coda", n, ...(eventi || {}) }));
}

let inRiprova = false;
async function riprova() {
  if (inRiprova) return;
  inRiprova = true;
  let qualcosa = false;
  try {
    for (const voce of await elenco()) {
      let stato;
      try {
        let body = voce.body;
        if (voce.method === "PATCH" && new URL(voce.url).pathname === "/api/profile") {
          // il profilo si rimanda sopra la copia di ADESSO, con solo le modifiche fatte allora (le spunte date intanto restano)
          const ora = await fetch("/api/profile", { cache: "no-store", credentials: "same-origin" });
          if (!ora.ok) { stato = ora.status; }
          else {
            const profilo = (await ora.json()).profile || {};
            const campi = JSON.parse(voce.body || "{}");
            const fusi = {};
            for (const k of Object.keys(campi)) fusi[k] = OfflineRegole.unisci3(voce.base ? voce.base[k] : undefined, campi[k], profilo[k]);
            body = JSON.stringify(fusi);
          }
        }
        if (stato === undefined) {
          const res = await fetch(voce.url, { method: voce.method, headers: voce.headers, body, credentials: "same-origin" });
          stato = res.status;
        }
      } catch { break; }                              // ancora senza rete: si resta in coda, nell'ordine
      const e = OfflineRegole.esito(stato, voce.tentativi);
      if (e === "fermati") break;
      if (e === "togli") { await dbTutte("readwrite", (s) => s.delete(voce.id)); qualcosa = true; }
      else { await dbTutte("readwrite", (s) => s.put({ ...voce, tentativi: (voce.tentativi || 0) + 1 })); break; }
    }
  } finally { inRiprova = false; }
  await annunciaCoda(qualcosa ? { svuotata: true } : null);
}

self.addEventListener("sync", (event) => { if (event.tag === "jarvis-coda") event.waitUntil(riprova()); });
self.addEventListener("message", (event) => {
  const t = event.data && event.data.tipo;
  if (t === "coda-riprova") event.waitUntil(riprova());
  else if (t === "coda-chiedi") event.waitUntil(annunciaCoda());
  else if (t === "precarica") event.waitUntil(precarica(event.data));
  else if (t === "pulisci") event.waitUntil(Promise.all([caches.delete(CACHE_PAGINE), caches.delete(CACHE_DATI), dbTutte("readwrite", (s) => s.clear())]).then(() => annunciaCoda()));
});

// Tutto il sito per la modalità aereo: la pagina manda l'elenco dei file di codice che ha caricato (script, stili, font) e dei dati da
// tenere pronti; qui si scaricano quelli che mancano, tre alla volta, e si tiene anche la pagina di partenza.
async function precarica(msg) {
  const file = (msg.file || []).filter((u) => typeof u === "string" && u.startsWith("/_next/static/"));
  const dati = (msg.dati || []).filter((u) => typeof u === "string" && u.startsWith("/api/") && OfflineRegole.siTieneLettura(u.split("?")[0]));
  const cf = await caches.open(CACHE_NAME);
  const cd = await caches.open(CACHE_DATI);
  const cp = await caches.open(CACHE_PAGINE);
  const lavori = [
    async () => { try { const r = await fetch("/", { credentials: "same-origin" }); if (r.ok && !r.redirected) await cp.put("/", r); } catch {} },
    ...file.map((u) => async () => { try { if (await cf.match(u)) return; const r = await fetch(u); if (r.ok) await cf.put(u, r); } catch {} }),
    ...dati.map((u) => async () => { try { const r = await fetch(u, { credentials: "same-origin", cache: "no-store" }); if (r.ok) await cd.put(u, r); } catch {} }),
  ];
  const coda = lavori.slice();
  await Promise.all(Array.from({ length: 3 }, async () => { for (let l = coda.shift(); l; l = coda.shift()) await l(); }));
  await conPotatura(cd);
  const clienti = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  clienti.forEach((c) => c.postMessage({ tipo: "precaricato", file: file.length, dati: dati.length }));
}

// Com'erano i campi del profilo PRIMA di questa scrittura (dalla copia offline): servono per rimandare dopo solo la differenza
// (OfflineRegole.unisci3), non il campo intero com'era adesso, che cancellerebbe ciò che cambia nel frattempo.
async function baseProfilo(corpo) {
  try {
    const campi = JSON.parse(corpo || "{}");
    const c = await caches.open(CACHE_DATI);
    for (const chiave of ["/api/profile", "/api/profile?light=1"]) {
      const r = await c.match(chiave);
      if (!r) continue;
      const profilo = (await r.json()).profile || {};
      const base = {};
      let tutti = true;
      for (const k of Object.keys(campi)) { if (k in profilo) base[k] = profilo[k]; else tutti = false; }
      if (tutti || chiave === "/api/profile") return base;
    }
  } catch {}
  return null;
}

async function accodata(request) {
  const corpo = await request.clone().text();
  const urlA = new URL(request.url);
  const base = request.method === "PATCH" && urlA.pathname === "/api/profile" ? await baseProfilo(corpo) : null;
  await dbTutte("readwrite", (s) => s.add({ url: request.url, method: request.method, headers: { "Content-Type": request.headers.get("Content-Type") || "application/json" }, body: corpo, ...(base ? { base } : {}), ts: Date.now(), tentativi: 0 }));
  if (self.registration.sync) self.registration.sync.register("jarvis-coda").catch(() => {});
  await annunciaCoda();
  // Il profilo scritto offline si vede subito anche a pagina ricaricata: la copia in cache prende i campi nuovi, e la risposta
  // ha la stessa forma di quella vera ({ profile }), così chi la legge non si accorge di niente.
  const urlP = new URL(request.url);
  if (request.method === "PATCH" && urlP.pathname === "/api/profile") {
    try {
      const c = await caches.open(CACHE_DATI);
      const campi = JSON.parse(corpo || "{}");
      let profilo = null;
      for (const chiave of ["/api/profile", "/api/profile?light=1"]) {
        const r = await c.match(chiave);
        if (!r) continue;
        const dati = await r.json();
        dati.profile = { ...(dati.profile || {}), ...campi };
        profilo = dati.profile;
        await c.put(chiave, new Response(JSON.stringify(dati), { headers: { "Content-Type": "application/json" } }));
      }
      return new Response(JSON.stringify(profilo ? { queued: true, offline: true, profile: profilo } : { queued: true, offline: true }), { status: 202, headers: { "Content-Type": "application/json" } });
    } catch {}
  }
  // un task completato offline: anche la copia di /api/tasks lo segna fatto (OfflineRegole.segnaFatto)
  const fatto = request.method === "POST" && urlP.pathname.match(/^\/api\/tasks\/([^/]+)\/complete$/);
  if (fatto) {
    try {
      const c = await caches.open(CACHE_DATI);
      const r = await c.match("/api/tasks");
      const nuova = r ? OfflineRegole.segnaFatto(await r.json(), decodeURIComponent(fatto[1]), new Date().toISOString()) : null;
      if (nuova) await c.put("/api/tasks", new Response(JSON.stringify(nuova), { headers: { "Content-Type": "application/json" } }));
    } catch {}
  }
  return new Response(JSON.stringify({ queued: true, offline: true }), { status: 202, headers: { "Content-Type": "application/json" } });
}

async function conPotatura(cache) {
  const chiavi = await cache.keys();
  if (chiavi.length > MAX_DATI) await Promise.all(chiavi.slice(0, chiavi.length - MAX_DATI).map((k) => cache.delete(k)));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 1) Scritture: se la rete manca (fetch lancia), vanno in coda e l'app prosegue come se fosse salvato.
  if (req.method !== "GET" && OfflineRegole.siCoda(req.method, url.pathname)) {
    event.respondWith(fetch(req.clone()).catch(() => accodata(req)));
    return;
  }

  if (req.method !== "GET") return;

  // 2) Pagina: rete per prima; senza rete l'ultima pagina buona.
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && !res.redirected) {
          const copia = res.clone();          // la copia si fa SUBITO: dopo, la pagina starebbe già leggendo la risposta
          event.waitUntil(caches.open(CACHE_PAGINE).then((c) => c.put(url.pathname, copia)));
        }
        return res;
      } catch {
        const c = await caches.open(CACHE_PAGINE);
        return (await c.match(url.pathname)) || (await c.match("/")) || Response.error();
      }
    })());
    return;
  }

  // 3) Letture di casa: rete per prima, l'ultima risposta buona solo se la rete non risponde.
  if (url.pathname.startsWith("/api/") && OfflineRegole.siTieneLettura(url.pathname)) {
    event.respondWith((async () => {
      const chiave = url.pathname + url.search;
      try {
        const res = await fetch(req);
        if (res.ok) {
          const copia = res.clone();
          event.waitUntil(caches.open(CACHE_DATI).then(async (c) => { await c.put(chiave, copia); await conPotatura(c); }));
        }
        return res;
      } catch {
        const c = await caches.open(CACHE_DATI);
        // Solo il profilo può rispondere con la sua copia "intera" a una domanda diversa (?light=1): per le altre letture la domanda conta
        // (un altro mese, un'altra cifra da convertire) e una risposta a una domanda diversa sarebbe un dato sbagliato.
        return (await c.match(chiave)) || (url.pathname === "/api/profile" ? await c.match("/api/profile") : null) || Response.error();
      }
    })());
    return;
  }

  if (!url.pathname.startsWith("/_next/static/")) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) return cached;
      const response = await fetch(req);
      if (response.ok) {
        // La potatura dopo la risposta, non prima: la pagina ha già il
        // suo file, il riordino della cache non la fa aspettare.
        event.waitUntil(cache.put(req, response.clone()).then(() => prune(cache)));
      }
      return response;
    })
  );
});

// Prove automatiche DAL VIVO sull'ambiente di prova (dic 2026). A differenza di e2e/run.mjs non serve copiare un cookie: lo script
// rimette i dati finti (scripts/prova-dati.mjs), si crea da solo una sessione locale con la chiave dell'app in sviluppo e prova le
// funzioni che altrimenti si controllavano a mano: task in ritardo, Rimanda e scorrimento, liste condivise, catture pronte,
// calendario (Università, compleanni, sovrapposizioni), Notifiche, tempo di viaggio; e (5 dic) prestiti, dizionario, bilancio delle ore.
//   1. avvia l'ambiente di prova:  npm run dev:prova      (porta 3005, USER_ID=prova)
//   2. in un altro terminale:      npm run e2e:prova
// Sicurezza: gira SOLO su localhost (rifiuta qualsiasi altro indirizzo) e tocca solo l'utente "prova".
import { chromium } from "playwright-core";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";

const BASE = (process.env.BASE_URL || "http://localhost:3005").replace(/\/+$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error(`Rifiuto: ${BASE} non è un indirizzo locale.`); process.exit(1); }
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

// 1. dati finti freschi (lo script rifiuta qualsiasi utente che non sia di prova)
const seme = spawnSync("node", ["scripts/prova-dati.mjs"], { encoding: "utf8" });
if (seme.status !== 0) { console.error(`Dati finti non scritti:\n${seme.stderr}`); process.exit(1); }

// 2. una sessione locale, firmata come fa lib/auth.js (scadenza.firma HMAC-SHA256 con AUTH_SECRET)
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const scade = String(Date.now() + 2 * 3600 * 1000);
const cookie = `${scade}.${createHmac("sha256", env.AUTH_SECRET).update(scade).digest("hex")}`;
const headers = { cookie: `jarvis_session=${cookie}`, "Content-Type": "application/json" };
const api = async (path, opz = {}) => { const r = await fetch(`${BASE}${path}`, { ...opz, headers: { ...headers, ...(opz.headers || {}) } }); return { status: r.status, dati: await r.json().catch(() => null) }; };

let passate = 0, fallite = 0;
const ok = (c, m) => { if (!c) throw new Error(m); };
async function prova(nome, fn) {
  try { await fn(); passate++; console.log(`  ✔ ${nome}`); }
  catch (e) { fallite++; console.log(`  ✖ ${nome}\n      ${String(e.message || e).split("\n")[0]}`); }
}

console.log(`\nProve sull'ambiente di prova (${BASE})\n`);
const profilo = await api("/api/profile?light=1");
if (profilo.dati?.profile?.name !== "Prova") { console.error(`L'app su ${BASE} non è l'ambiente di prova (utente: ${profilo.dati?.profile?.name || profilo.status}). Avvia npm run dev:prova.`); process.exit(1); }

console.log("Dalle rotte");
await prova("i task: c'è quello in ritardo e quello rimandato a un giorno", async () => {
  const t = (await api("/api/tasks")).dati;
  ok(t.some((x) => x.fascia === "in-ritardo" && /bolletta/.test(x.title)), "manca il task in ritardo");
  ok(t.some((x) => (x.tags || []).some((g) => /^giorno:/.test(g))), "manca il task con il giorno");
});
await prova("liste condivise: aggiungere e spuntare una voce", async () => {
  const id = `e2e-${Date.now()}`;
  ok((await api("/api/liste", { method: "POST", body: JSON.stringify({ op: { tipo: "aggiungi", lista: "lista-spesa", id, testo: "uova" } }) })).status === 200, "aggiunta rifiutata");
  ok((await api("/api/liste", { method: "POST", body: JSON.stringify({ op: { tipo: "spunta", lista: "lista-spesa", voce: id, fatto: true } }) })).status === 200, "spunta rifiutata");
  const l = (await api("/api/liste")).dati.mie.find((x) => x.id === "lista-spesa");
  ok(l.voci.some((v) => v.id === id && v.fatto), "la voce non risulta spuntata");
});
await prova("catture pronte: 'spesa esselunga' è proposta (scritta 3 volte)", async () => {
  ok((await api("/api/capture/ripetute")).dati.ripetute.some((r) => /esselunga/i.test(r.testo)), "nessun suggerimento");
});
await prova("calendario: lezioni ed esami dell'Università, compleanno di Marco", async () => {
  const ev = (await api("/api/calendar")).dati.events;
  ok(ev.some((e) => e.calendar === "Università" && e.kind === "lezione"), "nessuna lezione");
  ok(ev.some((e) => e.kind === "esame"), "nessun esame");
  ok(ev.some((e) => e.calendar === "Compleanni" && /Marco/.test(e.title)), "manca il compleanno");
});
await prova("tempo di viaggio Università → Centrale (OpenStreetMap)", async () => {
  const r = await api("/api/tragitto", { method: "POST", body: JSON.stringify({ da: "Università di Milano", a: "Centrale, Milano" }) });
  if (r.status === 502) { console.log("      (servizio esterno non raggiungibile: salto)"); return; }
  ok(r.dati?.trovato && r.dati.auto > 2 && r.dati.auto < 40, `risposta strana: ${JSON.stringify(r.dati)}`);
});
// (5 dic 2026) le funzioni nate dal brainstorming: ognuna pulisce quello che crea (prova-dati non tocca queste note)
await prova("chi ha le mie cose: prestare e restituire dalla barra (senza modello)", async () => {
  const presta = (await api("/api/capture", { method: "POST", body: JSON.stringify({ text: "ho prestato il caricatore a Giulia" }) })).dati;
  ok(presta?.via === "regole", `non riconosciuto come prestito: ${JSON.stringify(presta).slice(0, 120)}`);
  ok((await api("/api/prestiti")).dati.prestiti.some((x) => x.cosa === "caricatore" && x.chi === "Giulia"), "il prestito non compare");
  await api("/api/capture", { method: "POST", body: JSON.stringify({ text: "Giulia mi ha ridato il caricatore" }) });
  ok(!(await api("/api/prestiti")).dati.prestiti.some((x) => x.cosa === "caricatore"), "la restituzione non lo ha chiuso");
});
await prova("dizionario: una parola si salva, una parola di tempo è rifiutata", async () => {
  ok((await api("/api/dizionario", { method: "POST", body: JSON.stringify({ parola: "Domani", significato: "bar" }) })).status === 400, "'Domani' accettato");
  const voce = (await api("/api/dizionario", { method: "POST", body: JSON.stringify({ parola: "Ginoprova", significato: "pizzeria" }) })).dati?.voce;
  ok(voce?.id, "parola non salvata");
  ok((await api("/api/dizionario")).dati.voci.some((v) => v.parola === "Ginoprova"), "la parola non compare");
  await api("/api/dizionario", { method: "DELETE", body: JSON.stringify({ id: voce.id }) });
});
await prova("bilancio delle ore: le ore volute si salvano e si rileggono", async () => {
  await api("/api/bilancio-ore", { method: "POST", body: JSON.stringify({ obiettivi: { studio: 12 } }) });
  const b = (await api("/api/bilancio-ore")).dati;
  ok(b?.righe?.some((r) => r.categoria === "studio" && r.volute === 12), `bilancio strano: ${JSON.stringify(b).slice(0, 160)}`);
  await api("/api/bilancio-ore", { method: "POST", body: JSON.stringify({ obiettivi: {} }) });
});

if (!existsSync(CHROME)) {
  console.log("\nChrome non trovato: salto le prove nel browser.");
} else {
  console.log("\nNel browser (390×844)");
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, storageState: { cookies: [{ name: "jarvis_session", value: cookie, domain: new URL(BASE).hostname, path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: -1 }], origins: [] } });
  const errori = [];
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errori.push(e.message));

  await prova("pagina Task: il task in ritardo è in cima a Oggi, in rosso", async () => {
    await p.goto(`${BASE}/?screen=crm`, { waitUntil: "domcontentloaded" });
    // nuova struttura (Jarvis): la vista completa dei task sta nella pagina "Tutti", aperta dal suo riquadro
    await p.waitForSelector(".crm-card, .task-tile", { timeout: 30000 });
    if (await p.locator(".task-tile").count()) await p.locator(".task-tile", { hasText: "Tutti" }).click();
    await p.waitForSelector(".crm-card", { timeout: 30000 });
    const prima = await p.locator(".crm-card").first().innerText();
    ok(/bolletta/i.test(prima) && /in ritardo/i.test(prima), `prima carta: ${prima.replace(/\n/g, " ")}`);
  });
  await prova("scorrere a sinistra apre Rimanda, scegliere il giorno lo salva", async () => {
    const card = p.locator(".crm-card", { hasText: "Ripassare cinematica" });
    await card.scrollIntoViewIfNeeded(); // i riquadri in cima a Task (struttura2) la spingono sotto la piega
    const box = await card.boundingBox();
    await p.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y)?.closest(".crm-card");
      const ev = (t, cx) => new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 5, pointerType: "touch", clientX: cx, clientY: y, isPrimary: true });
      el.dispatchEvent(ev("pointerdown", x));
      for (let i = 1; i <= 6; i++) window.dispatchEvent(ev("pointermove", x - i * 25));
      window.dispatchEvent(ev("pointerup", x - 150));
    }, { x: box.x + box.width * 0.7, y: box.y + box.height / 2 });
    await p.waitForSelector(".rimanda-giorno.meno", { timeout: 10000 });
    await p.locator(".rimanda-giorno.meno").click();
    await p.waitForSelector(".rimanda", { state: "detached", timeout: 10000 });
    const t = (await api("/api/tasks")).dati.find((x) => x.title === "Ripassare cinematica");
    ok((t.tags || []).some((g) => /^giorno:\d{4}-\d{2}-\d{2}$/.test(g)), `etichette: ${JSON.stringify(t.tags)}`);
  });
  await prova("Notifiche: la parte 'Adesso' ha le carte", async () => {
    await p.goto(`${BASE}/?screen=notifiche`, { waitUntil: "domcontentloaded" });
    // le carte arrivano in due tempi (prima le notifiche, poi calendario e task): si aspetta che ci siano tutte
    await p.waitForFunction(() => document.querySelectorAll(".notif-carta").length >= 3, null, { timeout: 30000 });
  });
  await prova("Home: conto alla rovescia", async () => {
    await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    // nuova struttura (Jarvis): il prossimo traguardo è la riga in cima alla Home (.oggi2-riga); altrove il riquadro coi conti
    await p.waitForSelector(".rq-conti, .oggi2-riga", { timeout: 30000 });
    if (await p.locator(".oggi2-riga").count()) ok(/(tra \d+ giorni|domani|oggi)$/.test((await p.locator(".oggi2-riga").innerText()).trim()), "la riga del traguardo non dice quando");
    else ok(/Fisica 1/.test(await p.locator(".rq-conti").innerText()), "manca l'esame nel conto alla rovescia");
  });
  await prova("Task sul Mac aggiorna il contatore dopo completa e annulla", async () => {
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.goto(`${BASE}/?screen=crm`, { waitUntil: "domcontentloaded" });
    const carte = p.locator('.kanban-cards[data-fascia="oggi"] .crm-card');
    await carte.first().waitFor({ state: "visible" });
    const n = await carte.count();
    const verifica = (numero) => p.waitForFunction((v) => {
      const badge = document.querySelector("button.active .nav-badge");
      return (badge?.textContent || "0") === (v > 9 ? "9+" : String(v));
    }, numero, { timeout: 3000 });
    await verifica(n);
    await carte.first().locator(".crm-card-done").click();
    await verifica(n - 1);
    await p.locator(".crm-undo button").click();
    await verifica(n);
  });
  await prova("nessun errore nelle pagine", async () => ok(errori.length === 0, errori.slice(0, 3).join(" | ")));
  await browser.close();
}

console.log(`\n${passate} passate, ${fallite} fallite\n`);
process.exit(fallite ? 1 : 0);

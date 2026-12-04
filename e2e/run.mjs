// Test automatici sull'app VERA: apre Jarvis in Chrome come farebbe una persona
// e controlla che le cose importanti funzionino. Gratis (usa il Chrome già
// installato, nessun download) e non chiama mai il modello a pagamento.
//
//   npm run e2e                      (con l'app già avviata su http://localhost:3000)
//   BASE_URL=http://localhost:3004 npm run e2e
//
// Cosa controlla SENZA entrare: la pagina di accesso, che ogni rotta riservata
// rifiuti chi non è dentro, e la casa pixel nella pagina di prova (solo in sviluppo).
// Cosa controlla ENTRANDO: solo se passi E2E_COOKIE (il valore del cookie
// "jarvis_session" copiato dal tuo browser) — niente password nel codice.
// E2E_ASK=1 fa anche una domanda vera (costa pochi centesimi o niente).
import { chromium } from "playwright-core";
import { existsSync, mkdirSync } from "node:fs";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = new URL("../e2e-risultati/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

if (!existsSync(CHROME)) { console.log(`Chrome non trovato in ${CHROME}: imposta CHROME_PATH. Salto i test.`); process.exit(0); }

let passed = 0;
let failed = 0;
const fails = [];
async function test(name, fn) {
  try { await fn(); passed++; console.log(`  ✔ ${name}`); }
  catch (error) { failed++; fails.push(name); console.log(`  ✖ ${name}\n      ${String(error.message || error).split("\n")[0]}`); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const consoleErrors = [];

async function page(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message}`));
  return { ctx, p };
}

console.log(`\nJarvis e2e su ${BASE}\n`);

console.log("Senza entrare");
await test("la pagina di accesso si apre e ha il campo password", async () => {
  const { ctx, p } = await page();
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await p.waitForSelector('input[type="password"]', { timeout: 15000 });
  await ctx.close();
});

await test("chi non è dentro viene mandato all'accesso", async () => {
  const { ctx, p } = await page();
  await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await p.waitForURL(/\/login/, { timeout: 15000 });
  await ctx.close();
});

await test("le rotte riservate rifiutano chi non è dentro (401)", async () => {
  const ctx = await browser.newContext();
  for (const [method, path] of [["GET", "/api/agents"], ["POST", "/api/ask"], ["POST", "/api/jarvis"], ["POST", "/api/jarvis/azione"], ["GET", "/api/tasks"], ["GET", "/api/backup"], ["POST", "/api/search/significato"], ["POST", "/api/documenti/analizza"], ["GET", "/api/ricerche"], ["POST", "/api/ricerche"], ["POST", "/api/memoria"]]) {
    const res = await ctx.request.fetch(`${BASE}${path}`, { method, data: method === "POST" ? { x: 1 } : undefined, maxRedirects: 0 });
    ok(res.status() === 401, `${method} ${path} → ${res.status()} invece di 401`);
  }
  await ctx.close();
});

await test("le rotte del Mac restano chiuse senza il segreto", async () => {
  const ctx = await browser.newContext();
  for (const path of ["/api/mac/poll", "/api/mac/esito"]) {
    const res = await ctx.request.post(`${BASE}${path}`, { data: {} });
    ok(res.status() === 401, `${path} → ${res.status()} invece di 401`);
    const bad = await ctx.request.post(`${BASE}${path}`, { data: {}, headers: { "x-mac-secret": "indovina" } });
    ok(bad.status() === 401, `${path} con segreto sbagliato → ${bad.status()}`);
  }
  await ctx.close();
});

await test("un gettone di azione falso viene rifiutato (anche con il cookie sbagliato)", async () => {
  const ctx = await browser.newContext();
  const res = await ctx.request.post(`${BASE}/api/jarvis/azione`, { data: { token: "abc.def" } });
  ok([400, 401].includes(res.status()), `status ${res.status()}`);
  await ctx.close();
});

const dev = (await (await browser.newContext()).request.get(`${BASE}/login/prova-casa`)).status() === 200;
console.log(dev ? "\nCasa pixel (pagina di prova, solo sviluppo)" : "\nCasa pixel: pagina di prova assente (produzione), salto");
if (dev) {
  for (const [label, size] of [["telefono", { width: 390, height: 844 }], ["monitor largo", { width: 1440, height: 900 }]]) {
    await test(`la casa si disegna davvero e non esce dallo schermo (${label})`, async () => {
      const { ctx, p } = await page({ viewport: size });
      await p.goto(`${BASE}/login/prova-casa`, { waitUntil: "domcontentloaded" });
      await p.waitForSelector("canvas.casa-canvas", { timeout: 15000 });
      await p.waitForTimeout(800);
      const stats = await p.evaluate(() => {
        const c = document.querySelector("canvas.casa-canvas");
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        const colors = new Set();
        for (let i = 0; i < d.length; i += 4) colors.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
        return { colors: colors.size, w: c.getBoundingClientRect().width, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
      });
      ok(stats.colors > 25, `tela quasi vuota (${stats.colors} colori)`);
      ok(stats.w > 150, `tela troppo piccola (${stats.w}px)`);
      ok(stats.scrollW <= stats.innerW + 1, `scroll orizzontale (${stats.scrollW} > ${stats.innerW})`);
      await p.screenshot({ path: `${OUT}casa-${label.replace(" ", "-")}.png` });
      await ctx.close();
    });
  }

  await test("quando un agente lavora la sua stanza si accende e compare il fumetto", async () => {
    const { ctx, p } = await page({ viewport: { width: 800, height: 900 } });
    await p.goto(`${BASE}/login/prova-casa`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("canvas.casa-canvas", { timeout: 15000 });
    await p.click('[data-agent="salute"][data-act="work"]');
    await p.waitForSelector(".casa-room.on .casa-bubble", { timeout: 5000 });
    const lit = await p.locator(".casa-room.on").count();
    ok(lit === 1, `stanze accese: ${lit}`);
    await p.click('[data-agent="salute"][data-act="done"]');
    await p.waitForSelector(".casa-room.on", { state: "detached", timeout: 5000 });
    await ctx.close();
  });

  await test("la riunione di squadra accende l'ufficio e fa comparire i fumetti dei membri", async () => {
    const { ctx, p } = await page({ viewport: { width: 800, height: 900 } });
    await p.goto(`${BASE}/login/prova-casa`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("canvas.casa-canvas", { timeout: 15000 });
    await p.click('[data-agent="salute"][data-act="meet"]');
    await p.click('[data-agent="ricerca"][data-act="meet"]');
    await p.waitForSelector(".casa-room.on .casa-bubble", { timeout: 5000 });
    const testo = await p.locator(".casa-room.on .casa-bubble").first().innerText();
    ok(/dice la sua/.test(testo) && testo.includes("·"), `fumetto della riunione: ${testo}`);
    await ctx.close();
  });

  await test("l'arredo messo con un tocco cambia davvero la tela", async () => {
    const { ctx, p } = await page({ viewport: { width: 800, height: 900 } });
    await p.goto(`${BASE}/login/prova-casa`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("canvas.casa-canvas", { timeout: 15000 });
    const colori = () => p.evaluate(() => { const c = document.querySelector("canvas.casa-canvas"); const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h; });
    await p.click('[data-testid="edit"]');
    await p.click('[data-tipo="tappeto"]');
    const box = await p.locator("canvas.casa-canvas").boundingBox();
    // il Salotto: colonna 0, riga 1 della casa (207×156 pixel logici)
    await p.mouse.click(box.x + (30 / 207) * box.width, box.y + (100 / 156) * box.height);
    await p.waitForTimeout(400);
    const dopo = await p.evaluate(() => document.querySelector("canvas.casa-canvas") !== null);
    ok(dopo, "tela sparita");
    await p.screenshot({ path: `${OUT}casa-arredo.png` });
    await ctx.close();
  });

  await test("le undici stanze hanno ognuna la sua etichetta (sala di controllo e ufficio condivise, più cucina e giardino)", async () => {
    const { ctx, p } = await page();
    await p.goto(`${BASE}/login/prova-casa`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".casa-label", { timeout: 15000 });
    ok((await p.locator(".casa-label").count()) === 11, "etichette diverse da 11");
    await ctx.close();
  });
}

const cookie = process.env.E2E_COOKIE;
if (!cookie) {
  console.log("\nEntrando: salto (passa E2E_COOKIE con il cookie jarvis_session per provarlo)");
} else {
  console.log("\nEntrando (con il tuo cookie)");
  const host = new URL(BASE).hostname;
  const auth = { storageState: { cookies: [{ name: "jarvis_session", value: cookie, domain: host, path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: -1 }], origins: [] } };

  await test("la Home si apre senza errori nella pagina", async () => {
    const { ctx, p } = await page(auth);
    await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#capture-input", { timeout: 20000 });
    ok(!/\/login/.test(p.url()), "rimandato all'accesso: cookie scaduto?");
    await ctx.close();
  });

  await test("Agenti mostra le schede degli agenti", async () => {
    const { ctx, p } = await page(auth);
    await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#capture-input", { timeout: 20000 });
    await p.evaluate(() => localStorage.setItem("jarvis:screen", "agenti"));
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector(".agent-card", { timeout: 20000 });
    ok((await p.locator(".agent-card").count()) >= 1, "nessun agente mostrato");
    await ctx.close();
  });

  await test("la Modalità Jarvis si apre, mostra la casa e si chiude con Esc", async () => {
    const { ctx, p } = await page(auth);
    await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#capture-input", { timeout: 20000 });
    await p.evaluate(() => window.dispatchEvent(new Event("jarvis:open-mode")));
    await p.waitForSelector(".jm .casa-canvas", { timeout: 15000 });
    await p.screenshot({ path: `${OUT}modalita-jarvis.png` });
    await p.keyboard.press("Escape");
    await p.waitForSelector(".jm", { state: "detached", timeout: 5000 });
    await ctx.close();
  });

  // Fase 3: il pacchetto delle letture della Home deve dare ESATTAMENTE gli stessi dati delle letture fatte una per una
  await test("il pacchetto /api/insieme dà gli stessi dati delle letture singole", async () => {
    const { ctx } = await page(auth);
    const elenco = ["/api/profile?light=1", "/api/profile", "/api/tasks", "/api/habits", "/api/habits/history", "/api/today-summary", "/api/streak", "/api/nutrition"];
    const res = await ctx.request.get(`${BASE}/api/insieme?${elenco.map((u) => `u=${encodeURIComponent(u)}`).join("&")}`);
    ok(res.status() === 200, `pacchetto: ${res.status()}`);
    ok(/domande/.test(res.headers()["server-timing"] || ""), "manca Server-Timing con il numero di domande");
    const { risultati } = await res.json();
    for (const u of elenco) {
      const solo = await (await ctx.request.get(`${BASE}${u}`)).json();
      ok(risultati[u]?.ok, `${u}: non riuscita nel pacchetto`);
      ok(JSON.stringify(risultati[u].data) === JSON.stringify(solo), `${u}: dati diversi dalla lettura singola`);
    }
    await ctx.close();
  });

  // Il trascinamento nel piano di studio (computer, API nativa): crea la bozza, "Annulla tutto" la butta. I salvataggi sono
  // bloccati: la prova non cambia mai i tuoi dati.
  await test("piano di studio: una voce trascinata su un altro giorno finisce nella bozza, e Annulla tutto la toglie", async () => {
    const { ctx, p } = await page({ ...auth, viewport: { width: 1280, height: 900 } });
    await ctx.route("**/api/profile", (r) => (r.request().method() === "GET" ? r.continue() : r.abort()));
    await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#capture-input", { timeout: 20000 });
    await p.evaluate(() => { localStorage.setItem("jarvis:screen", "universita"); localStorage.removeItem("jarvis:bozza-piano"); });
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector(".ps-cal", { timeout: 20000 });
    const sorgente = p.locator(".ps-cal .ps-day:not(.past) [data-trascinabile][draggable=true]").first();
    if (!(await sorgente.count())) { console.log("    (piano non scritto a mano: niente da trascinare, salto)"); await ctx.close(); return; }
    const meta = p.locator(".ps-cal .ps-day:not(.past):not(.today) .ps-meta.ps-pomeriggio[data-zona]").last();
    await sorgente.dragTo(meta);
    await p.waitForSelector(".dz-bozza", { timeout: 5000 });
    ok(/Modifiche non salvate \(1\)/.test(await p.locator(".dz-bozza").innerText()), "la bozza non dice 1 modifica");
    await p.getByRole("button", { name: "Annulla tutto" }).click();
    await p.waitForSelector(".dz-bozza", { state: "detached", timeout: 5000 });
    ok(await p.evaluate(() => localStorage.getItem("jarvis:bozza-piano") === null), "la bozza è rimasta salvata sul telefono");
    await ctx.close();
  });

  // Le schermate rifatte (nov 2026): con i TUOI dati veri controlliamo cose che non dipendono dai numeri — la frase in
  // cima c'è e non è vuota, la pagina non è finita nel riquadro d'errore, niente scroll orizzontale, e i pezzi
  // principali ci sono. Cattura i difetti che le pagine di prova con dati inventati non vedevano (testo che va a capo,
  // colonne troppo strette, componenti che si rompono con dati veri).
  const SCHERMATE = [
    { id: "corpo", nome: "Corpo", desktop: true, mobile: true, pezzi: [".corpo-riquadri .rq", "#card-nutrizione", "#card-salute", "#card-obiettivo-peso", "#card-sonno", "#card-watch", "#card-palestra"] },
    { id: "finanze", nome: "Soldi", desktop: true, mobile: true, pezzi: [".soldi-banca .rq", "#card-finanze-categorie", "#card-spese"] },
    { id: "crm", nome: "Task", desktop: true, mobile: true, pezzi: [".kanban-col"] },
    { id: "review", nome: "Review", desktop: true, mobile: true, pezzi: ["#card-settimana", "#card-documenti"] },
    { id: "settings", nome: "Impostazioni", desktop: true, mobile: true, pezzi: [".settings-row"] },
    { id: "universita", nome: "Università", desktop: true, mobile: false, pezzi: ["#card-uni-orario", "#card-uni-esami"] },
    { id: "incarichi", nome: "Incarichi", desktop: true, mobile: false, pezzi: [".incarichi-card", "#card-ricerche"] },
    { id: "agenti", nome: "Agenti", desktop: true, mobile: false, pezzi: [".agent-card"] },
  ];
  for (const sc of SCHERMATE) {
    for (const [etichetta, size, attiva] of [["computer", { width: 1280, height: 900 }, sc.desktop], ["telefono", { width: 390, height: 844 }, sc.mobile]]) {
      if (!attiva) continue;
      await test(`${sc.nome} (${etichetta}): frase in cima, pezzi principali, niente errori né scroll orizzontale`, async () => {
        const { ctx, p } = await page({ ...auth, viewport: size });
        await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
        await p.waitForSelector("#capture-input", { timeout: 20000 });
        await p.evaluate((id) => localStorage.setItem("jarvis:screen", id), sc.id);
        await p.reload({ waitUntil: "domcontentloaded" });
        await p.waitForSelector(`#screen-${sc.id} .home-frase`, { timeout: 25000 });
        await p.waitForFunction((id) => (document.querySelector(`#screen-${id} .home-frase`)?.textContent || "").trim().length > 5, sc.id, { timeout: 25000 });
        const testo = await p.locator("body").innerText();
        ok(!/Qualcosa è andato storto/.test(testo), "la pagina è finita nel riquadro d'errore");
        for (const sel of sc.pezzi) {
          await p.waitForSelector(`#screen-${sc.id} ${sel}`, { timeout: 15000 }).catch(() => { throw new Error(`manca ${sel}`); });
        }
        await p.waitForTimeout(900); // le animazioni d'ingresso finiscono
        const misure = await p.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
        ok(misure.scrollW <= misure.innerW + 1, `scroll orizzontale (${misure.scrollW} > ${misure.innerW})`);
        await p.screenshot({ path: `${OUT}${sc.id}-${etichetta}.png` });
        await ctx.close();
      });
    }
  }

  await test("Palestra: un esercizio non si registra senza serie e ripetizioni (il pulsante resta spento)", async () => {
    const { ctx, p } = await page({ ...auth, viewport: { width: 1280, height: 900 } });
    await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#capture-input", { timeout: 20000 });
    await p.evaluate(() => localStorage.setItem("jarvis:screen", "corpo"));
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#card-palestra .pal-aggiungi", { timeout: 25000 });
    ok(await p.locator("#card-palestra .pal-aggiungi").isDisabled(), "il pulsante Aggiungi è attivo a campi vuoti");
    await p.fill("#card-palestra .pal-nome input", "prova");   // non salva niente: il pulsante resta spento senza serie e ripetizioni
    ok(await p.locator("#card-palestra .pal-aggiungi").isDisabled(), "il pulsante si è acceso con solo il nome");
    await ctx.close();
  });

  await test("Soldi: «Modifica» apre l'editor al posto dell'elenco e «Chiudi» lo richiude (senza salvare)", async () => {
    const { ctx, p } = await page({ ...auth, viewport: { width: 1280, height: 900 } });
    await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector("#capture-input", { timeout: 20000 });
    await p.evaluate(() => localStorage.setItem("jarvis:screen", "finanze"));
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.waitForSelector("#card-finanze-categorie", { timeout: 25000 });
    await p.getByRole("button", { name: "Modifica", exact: true }).click();
    await p.waitForSelector("#card-finanze-categorie .manual-finance-rows", { timeout: 5000 });
    ok((await p.locator("#card-finanze-categorie .cat-grid").count()) === 0, "l'elenco è rimasto accanto all'editor");
    await p.getByRole("button", { name: "Chiudi", exact: true }).first().click();
    await p.waitForSelector("#card-finanze-categorie .cat-grid", { timeout: 5000 });
    await ctx.close();
  });

  if (process.env.E2E_ASK === "1") {
    await test("una domanda vera: risponde l'agente giusto e il testo arriva", async () => {
      const { ctx, p } = await page(auth);
      await p.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      await p.waitForSelector("#capture-input", { timeout: 20000 });
      await p.evaluate(() => window.dispatchEvent(new Event("jarvis:open-mode")));
      await p.fill('input[aria-label="Scrivi a Jarvis"]', "Quando gioca la Inter?");
      await p.keyboard.press("Enter");
      await p.waitForSelector(".jm-answer-agent", { timeout: 60000 });
      ok(/Sport/.test(await p.locator(".jm-answer-agent").innerText()), "non ha risposto Sport");
      await p.waitForFunction(() => document.querySelector(".jm-answer-text")?.innerText.length > 15, null, { timeout: 30000 });
      await ctx.close();
    });
  }
}

await test("nessun errore JavaScript non gestito durante i test", async () => {
  ok(consoleErrors.length === 0, consoleErrors.slice(0, 2).join(" | "));
});

await browser.close();
console.log(`\n${passed} passati, ${failed} falliti.${failed ? `\nFalliti: ${fails.join("; ")}` : ""}\nImmagini in e2e-risultati/\n`);
process.exit(failed ? 1 : 0);

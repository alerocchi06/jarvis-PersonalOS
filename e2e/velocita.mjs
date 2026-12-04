// Quanto ci mette ogni schermata (dic 2026, "miglioriamo tutto il sito"). Apre ogni schermata dell'ambiente di prova due volte
// (la prima scalda il server di sviluppo, che compila al primo accesso) e alla seconda misura:
//   - quando la pagina è pronta (DOMContentLoaded) e quando la rete si calma;
//   - ogni chiamata /api/*: quanto dura e quanto pesa, le più lente in cima.
// In sviluppo i tempi sono più alti che su Vercel: contano i CONFRONTI (quale chiamata pesa più delle altre), non i numeri assoluti.
//   npm run dev:prova     poi     npm run velocita
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHmac } from "node:crypto";

const BASE = (process.env.BASE_URL || "http://localhost:3005").replace(/\/+$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error(`Rifiuto: ${BASE} non è un indirizzo locale.`); process.exit(1); }
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const scade = String(Date.now() + 2 * 3600 * 1000);
const cookie = `${scade}.${createHmac("sha256", env.AUTH_SECRET).update(scade).digest("hex")}`;
const SCHERMATE = (process.argv[2] || "home,corpo,finanze,crm,universita,incarichi,news,notifiche,agenti,review,settings,altro").split(",");

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, storageState: { cookies: [{ name: "jarvis_session", value: cookie, domain: new URL(BASE).hostname, path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: -1 }], origins: [] } });
const risultati = [];
for (const s of SCHERMATE) {
  for (const giro of [1, 2]) {
    const p = await ctx.newPage();
    // niente cache del service worker né localStorage: si misura il caso peggiore (prima apertura)
    const api = [];
    p.on("requestfinished", async (r) => {
      const u = new URL(r.url());
      if (!u.pathname.startsWith("/api/")) return;
      const t = r.timing();
      const size = await r.response().then((x) => x?.body()).then((b) => b?.length || 0).catch(() => 0);   // sizes() dava -1 con la compressione
      api.push({ url: u.pathname + (u.search.length < 60 ? u.search : u.search.slice(0, 60) + "…"), ms: Math.round(t.responseEnd), kb: Math.round(size / 102.4) / 10 });
    });
    const t0 = Date.now();
    await p.goto(`${BASE}/?screen=${s}`, { waitUntil: "domcontentloaded" });
    const dcl = Date.now() - t0;
    await p.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
    const calma = Date.now() - t0;
    if (giro === 2) {
      api.sort((a, b) => b.ms - a.ms);
      risultati.push({ schermata: s, dcl, calma, chiamate: api.length, kbTotali: Math.round(api.reduce((x, a) => x + a.kb, 0)), lente: api.slice(0, 6) });
      console.log(`${s.padEnd(11)} pronta ${String(dcl).padStart(5)} ms · calma ${String(calma).padStart(5)} ms · ${String(api.length).padStart(2)} chiamate · ${String(Math.round(api.reduce((x, a) => x + a.kb, 0))).padStart(4)} KB`);
      for (const a of api.slice(0, 4)) console.log(`             ${String(a.ms).padStart(5)} ms ${String(a.kb).padStart(6)} KB  ${a.url}`);
    }
    await p.close();
  }
}
await browser.close();
mkdirSync(new URL("../e2e-risultati/", import.meta.url), { recursive: true });
writeFileSync(new URL("../e2e-risultati/velocita.json", import.meta.url), JSON.stringify(risultati, null, 1));

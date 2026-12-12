// Il controllo di qualità di TUTTE le schermate (dic 2026, "miglioriamo tutto il sito"). Apre ogni schermata dell'ambiente di prova a
// 390 px (telefono) e a 1440 px (computer) e misura, invece di guardare a occhio:
//   - sbordi: la pagina più larga dello schermo (si scorre di lato);
//   - tocco: sul telefono, tasti e campi più piccoli di 40 px (regola di casa, look-telefono.css);
//   - leggibilità: testi sotto 4,5:1 di contrasto (WCAG AA), contando anche la trasparenza;
//   - errori nella pagina.
// Scrive il dettaglio in e2e-risultati/qualita.json e un riepilogo a schermo.
//   npm run dev:prova     poi     npm run qualita
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHmac } from "node:crypto";

const BASE = (process.env.BASE_URL || "http://localhost:3005").replace(/\/+$/, "");
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error(`Rifiuto: ${BASE} non è un indirizzo locale.`); process.exit(1); }
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }));
const scade = String(Date.now() + 2 * 3600 * 1000);
const cookie = `${scade}.${createHmac("sha256", env.AUTH_SECRET).update(scade).digest("hex")}`;

const SCHERMATE = ["home", "corpo", "cibo", "finanze", "crm", "universita", "incarichi", "news", "notifiche", "agenti", "review", "settings", "altro"];
// scuro (di serie) e chiaro (Impostazioni → Profilo e aspetto: salvato in localStorage "jarvis:theme")
const MISURE = [
  { nome: "telefono", width: 390, height: 844, mobile: true, tema: "dark" },
  { nome: "computer", width: 1440, height: 900, mobile: false, tema: "dark" },
  { nome: "tel-chiaro", width: 390, height: 844, mobile: true, tema: "light" },
  { nome: "pc-chiaro", width: 1440, height: 900, mobile: false, tema: "light" },
];

// eseguito DENTRO la pagina: le misure
function misura(telefono) {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && r.bottom > 0 && r.top < innerHeight * 6; };
  const nome = (e) => (e.id ? `#${e.id}` : "") + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : "") || e.tagName.toLowerCase();
  const dove = (e) => { const s = e.closest("[id^='card-'], [id^='screen-'], .card, section"); return s ? nome(s) : ""; };
  const out = { sborda: document.documentElement.scrollWidth > innerWidth + 1 ? document.documentElement.scrollWidth - innerWidth : 0, colpevoli: [], piccoli: [], illeggibili: [] };
  if (out.sborda) {
    for (const e of document.querySelectorAll("body *")) { const r = e.getBoundingClientRect(); if (vis(e) && r.right > innerWidth + 2 && r.width < innerWidth * 1.5) out.colpevoli.push(`${nome(e)} (${dove(e)})`); if (out.colpevoli.length > 8) break; }
  }
  if (telefono) {
    for (const e of document.querySelectorAll("button, a[href], input:not([type=hidden]), select, [role=button], [role=tab]")) {
      if (!vis(e) || e.closest("p, li .notif-testo")) continue;
      const r = e.getBoundingClientRect();
      if (e.type === "checkbox" || e.type === "radio") { if (e.closest("label")?.getBoundingClientRect().height >= 40) continue; }
      // un tasto piccolo alla vista ma con il bordo invisibile ::after (look-telefono.css) risponde al dito su almeno 40 px
      const dopo = getComputedStyle(e, "::after");
      if (dopo.content !== "none" && dopo.position === "absolute" && parseFloat(dopo.width) >= 39.5 && parseFloat(dopo.height) >= 39.5) continue;
      if (Math.min(r.width, r.height) < 40 - 0.5) out.piccoli.push(`${nome(e)} ${Math.round(r.width)}×${Math.round(r.height)} «${(e.textContent || e.getAttribute("aria-label") || e.placeholder || "").trim().slice(0, 24)}» (${dove(e)})`);
    }
  }
  // "rgb(…)" ha componenti 0–255; "color(srgb …)" (quello che esce da color-mix) le ha 0–1: vanno riportate a 0–255
  const rgb = (s) => { const m = (s.match(/[\d.]+/g) || [0, 0, 0]).map(Number); const k = /^color\(srgb/.test(s) ? 255 : 1; return { r: m[0] * k, g: m[1] * k, b: m[2] * k, a: m[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const sfondo = (el) => { let e = el; while (e) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > 0.9) return c; e = e.parentElement; } return rgb(getComputedStyle(document.body).backgroundColor); };
  const opacita = (el) => { let o = 1, e = el; while (e) { o *= Number(getComputedStyle(e).opacity); e = e.parentElement; } return o; };
  const visti = new Set();
  for (const e of document.querySelectorAll("body *")) {
    if (!vis(e) || e.closest("canvas, svg, [aria-hidden=true], button:disabled, input:disabled, .casa")) continue;   // .casa: le etichette stanno sul disegno, non su un colore
    const testo = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ");
    if (testo.length < 2) continue;
    const s = getComputedStyle(e);
    const c = rgb(s.color); const b = sfondo(e); const o = opacita(e) * c.a;
    const fg = { r: c.r * o + b.r * (1 - o), g: c.g * o + b.g * (1 - o), b: c.b * o + b.b * (1 - o) };
    const L1 = lum(fg), L2 = lum(b); const k = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const grande = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700);
    if (k < (grande ? 3 : 4.5)) { const id = `${nome(e)}|${dove(e)}`; if (!visti.has(id)) { visti.add(id); out.illeggibili.push(`${k.toFixed(2)}:1 ${nome(e)} «${testo.slice(0, 30)}» (${dove(e)})`); } }
  }
  // senza nome: un tasto o un link che un lettore di schermo (o Siri) non sa descrivere — niente testo, aria-label, title o alt
  out.senzaNome = [];
  for (const e of document.querySelectorAll("button, a[href], [role=button], [role=tab]")) {
    if (!vis(e)) continue;
    const nomeAcc = (e.getAttribute("aria-label") || e.getAttribute("title") || e.textContent || [...e.querySelectorAll("img[alt]")].map((i) => i.alt).join(" ") || (e.getAttribute("aria-labelledby") && document.getElementById(e.getAttribute("aria-labelledby"))?.textContent) || "").trim();
    if (!nomeAcc) out.senzaNome.push(`${nome(e)} (${dove(e)})`);
  }
  out.senzaNome = [...new Set(out.senzaNome)].slice(0, 30);
  out.piccoli = [...new Set(out.piccoli)].slice(0, 40);
  out.illeggibili = out.illeggibili.slice(0, 40);
  return out;
}

mkdirSync(new URL("../e2e-risultati/foto/", import.meta.url), { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const risultati = [];
// SOLO=telefono,tel-chiaro: solo alcune misure (più veloce mentre si lavora su una cosa)
const scelte = process.env.SOLO ? MISURE.filter((m) => process.env.SOLO.split(",").includes(m.nome)) : MISURE;
for (const m of scelte) {
  const ctx = await browser.newContext({ viewport: { width: m.width, height: m.height }, isMobile: m.mobile, hasTouch: m.mobile, storageState: { cookies: [{ name: "jarvis_session", value: cookie, domain: new URL(BASE).hostname, path: "/", httpOnly: true, secure: false, sameSite: "Lax", expires: -1 }], origins: [] } });
  await ctx.addInitScript((tema) => { try { localStorage.setItem("jarvis:theme", tema); } catch {} }, m.tema);
  for (const s of SCHERMATE) {
    const p = await ctx.newPage();
    const errori = [];
    p.on("pageerror", (e) => errori.push(e.message.slice(0, 120)));
    await p.goto(`${BASE}/?screen=${s}`, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(6000);   // i dati arrivano in più tempi
    const r = await p.evaluate(misura, m.mobile).catch((e) => ({ errore: e.message }));
    // un errore dentro React non arriva a "pageerror": si vede solo la pagina di scuse, che va contata come errore
    if (await p.getByText("Qualcosa è andato storto").count().catch(() => 0)) errori.push("la schermata è caduta");
    risultati.push({ misura: m.nome, schermata: s, errori, ...r });
    // FOTO=1: una foto di ogni schermata (dati finti dell'utente prova), per guardare il disegno o darlo a Gemini (brainstorm --immagini)
    if (process.env.FOTO) await p.screenshot({ path: `e2e-risultati/foto/${m.nome}-${s}.jpg`, type: "jpeg", quality: 70, fullPage: true }).catch(() => {});
    console.log(`${m.nome.padEnd(8)} ${s.padEnd(11)} sbordo ${String(r.sborda ?? "?").padStart(3)} · piccoli ${String(r.piccoli?.length ?? "?").padStart(2)} · illeggibili ${String(r.illeggibili?.length ?? "?").padStart(2)} · senza nome ${String(r.senzaNome?.length ?? "?").padStart(2)} · errori ${errori.length}`);
    await p.close();
  }
  await ctx.close();
}
await browser.close();
writeFileSync(new URL("../e2e-risultati/qualita.json", import.meta.url), JSON.stringify(risultati, null, 1));
console.log("\nDettaglio: e2e-risultati/qualita.json");

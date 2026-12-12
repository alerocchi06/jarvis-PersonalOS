import { test } from "node:test";
import assert from "node:assert/strict";
import { extractHealthMetrics } from "../lib/healthCapture.js";
import { categoryOf, groupByCategory } from "../lib/expenseCategories.js";
import { detectSubscriptions } from "../lib/subscriptions.js";
import { isHabitDone, isNumericHabit } from "../lib/habits.js";
import {
  createSessionCookieValue,
  readSessionExpiry,
  verifySessionCookieValue,
  sessionNeedsRenewal,
  hashPassword,
  verifyPassword,
  generateResetCode,
  hashResetCode,
  timingSafeEqual,
} from "../lib/auth.js";

process.env.AUTH_SECRET = "segreto-di-prova-solo-per-i-test";

// --- salute -----------------------------------------------------------------

test("peso, passi e ore di sonno si leggono dalla frase", () => {
  assert.deepEqual(extractHealthMetrics("peso 82,4"), { weight: 82.4 });
  assert.deepEqual(extractHealthMetrics("ho fatto 10.000 passi"), { steps: 10000 });
  assert.deepEqual(extractHealthMetrics("ho dormito 7,5 ore di sonno"), { sleepHours: 7.5 });
  assert.deepEqual(extractHealthMetrics("peso 82 e 8000 passi"), { weight: 82, steps: 8000 });
});

test("senza numeri di salute, o con input strano, non inventa niente", () => {
  assert.equal(extractHealthMetrics("ciao"), null);
  assert.equal(extractHealthMetrics(null), null);
  assert.equal(extractHealthMetrics(42), null);
});

// --- spese ---------------------------------------------------------------------

test("le spese finiscono nella categoria giusta, il resto in Altro", () => {
  assert.equal(categoryOf("pizzeria con Marco"), "🍽 Fuori casa");
  assert.equal(categoryOf("Netflix"), "📱 Abbonamenti");
  assert.equal(categoryOf("benzina"), "🚗 Trasporti");
  assert.equal(categoryOf("boh"), "🧾 Altro");
  assert.equal(categoryOf(""), "🧾 Altro");
  assert.equal(categoryOf(undefined), "🧾 Altro");
});

test("il raggruppamento somma per categoria", () => {
  const out = groupByCategory([
    { description: "spesa coop", amount: 20 },
    { description: "benzina", amount: 30 },
    { description: "spesa lidl", amount: 10 },
  ]);
  const spesa = out.find((g) => g.category === "🛒 Spesa");
  assert.equal(spesa.total, 30);
  assert.equal(spesa.count, 2);
});

test("un addebito ogni ~30 giorni è un abbonamento mensile", () => {
  const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString();
  const expenses = [0, 30, 60].map((n, i) => ({ id: String(i), description: "Netflix", amount: 12.99, createdAt: day(n) }));
  const { subscriptions, totalMonthly } = detectSubscriptions(expenses);
  assert.equal(subscriptions.length, 1);
  assert.equal(subscriptions[0].period, "mensile");
  assert.equal(totalMonthly, 12.99);
});

test("una spesa sola, o importi diversi, non sono un abbonamento", () => {
  assert.equal(detectSubscriptions([{ id: "1", description: "Cena", amount: 40, createdAt: "2026-01-01T00:00:00Z" }]).subscriptions.length, 0);
});

// --- abitudini -------------------------------------------------------------------

test("le abitudini a contatore si completano a obiettivo raggiunto", () => {
  assert.equal(isHabitDone({ type: "counter", goal: 8 }, 8), true);
  assert.equal(isHabitDone({ type: "counter", goal: 8 }, 7), false);
  assert.equal(isHabitDone({ type: "counter", goal: 8 }, undefined), false);
  assert.equal(isHabitDone({ type: "check" }, true), true);
  assert.equal(isHabitDone({ type: "check" }, 0), false);
  assert.equal(isNumericHabit("duration"), true);
  assert.equal(isNumericHabit("check"), false);
});

// --- sessione e password ------------------------------------------------------------

test("il cookie di sessione si firma, si legge e scade fra circa 30 giorni", async () => {
  const cookie = await createSessionCookieValue();
  assert.equal(await verifySessionCookieValue(cookie), true);
  const expiresAt = await readSessionExpiry(cookie);
  const days = (expiresAt - Date.now()) / 86400000;
  assert.ok(days > 29.9 && days <= 30);
});

test("un cookie manomesso, scaduto o vuoto non vale", async () => {
  const cookie = await createSessionCookieValue();
  const [payload, sig] = [cookie.slice(0, cookie.lastIndexOf(".")), cookie.slice(cookie.lastIndexOf(".") + 1)];
  assert.equal(await readSessionExpiry(`${Number(payload) + 1000}.${sig}`), null);
  assert.equal(await readSessionExpiry(`${payload}.${"0".repeat(sig.length)}`), null);
  assert.equal(await readSessionExpiry(`${Date.now() - 1000}.${sig}`), null);
  assert.equal(await readSessionExpiry(""), null);
  assert.equal(await readSessionExpiry(undefined), null);
  assert.equal(await readSessionExpiry("senza-punto"), null);
});

test("la sessione si rinnova solo dopo più di una settimana", () => {
  const day = 86400000;
  assert.equal(sessionNeedsRenewal(Date.now() + 29 * day), false);
  assert.equal(sessionNeedsRenewal(Date.now() + 22 * day), true);
});

test("la password si salva in hash con sale e si verifica", async () => {
  const stored = await hashPassword("una password lunga");
  assert.match(stored, /^[0-9a-f]{32}:[0-9a-f]{64}$/);
  assert.equal(await verifyPassword("una password lunga", stored), true);
  assert.equal(await verifyPassword("sbagliata", stored), false);
  assert.notEqual(stored, await hashPassword("una password lunga"));
  assert.equal(await verifyPassword("x", null), false);
  assert.equal(await verifyPassword("x", "senza-due-punti"), false);
});

test("il codice di reset ha 6 cifre e si confronta in hash", async () => {
  for (let i = 0; i < 50; i++) assert.match(generateResetCode(), /^\d{8}$/);
  const h = await hashResetCode("123456");
  assert.equal(h, await hashResetCode("123456"));
  assert.notEqual(h, await hashResetCode("123457"));
});

test("il confronto a tempo costante distingue lunghezza e contenuto", () => {
  assert.equal(timingSafeEqual("abc", "abc"), true);
  assert.equal(timingSafeEqual("abc", "abd"), false);
  assert.equal(timingSafeEqual("abc", "abcd"), false);
  assert.equal(timingSafeEqual("", ""), true);
});

test("l'impronta della password nel cookie: dopo un cambio di password i cookie vecchi non valgono più", async () => {
  const { improntaDi } = await import("../lib/sessioneImpronta.js");
  const { improntaDelCookie } = await import("../lib/auth.js");
  assert.equal(await improntaDi(null), "", "password mai cambiata dall'app: nessuna impronta");
  const vecchia = await improntaDi("salt1:hash1");
  const nuova = await improntaDi("salt2:hash1");
  assert.equal(vecchia.length, 12);
  assert.notEqual(vecchia, nuova, "stessa password, sale nuovo: impronta diversa");
  const cookie = await createSessionCookieValue(vecchia);
  assert.equal(improntaDelCookie(cookie), vecchia);
  assert.equal(await verifySessionCookieValue(cookie, vecchia), true);
  assert.equal(await verifySessionCookieValue(cookie, nuova), false, "dopo il cambio non vale più");
  assert.equal(await verifySessionCookieValue(cookie, null), true, "impronta non nota (database giù): vale la firma");
  assert.equal(await verifySessionCookieValue(cookie, ""), false, "un cookie con impronta non vale se l'impronta attuale è vuota");
  const diPrima = await createSessionCookieValue();
  assert.equal(improntaDelCookie(diPrima), "");
  assert.equal(await verifySessionCookieValue(diPrima, ""), true, "i cookie del formato di prima restano validi finché la password non cambia");
  assert.equal(await verifySessionCookieValue(diPrima, vecchia), false);
  const [payload, firma] = [cookie.slice(0, cookie.lastIndexOf(".")), cookie.slice(cookie.lastIndexOf(".") + 1)];
  assert.equal(await verifySessionCookieValue(`${payload.split("~")[0]}~${nuova}.${firma}`, nuova), false, "l'impronta non si può riscrivere: è firmata");
});

test("un abbonamento vuole intervalli regolari, non solo una media giusta (brainstorming 5 dic)", () => {
  const spesa = (d, amount = 9.99) => ({ description: "Netflix", amount, createdAt: `${d}T10:00:00.000Z` });
  assert.equal(detectSubscriptions([spesa("2026-09-05"), spesa("2026-10-05"), spesa("2026-11-05")]).subscriptions.length, 1, "mensile vero");
  assert.equal(detectSubscriptions([spesa("2026-09-05"), spesa("2026-09-06"), spesa("2026-11-04")]).subscriptions.length, 0, "1 e 59 giorni: non è mensile");
  assert.equal(detectSubscriptions([spesa("2026-09-05", "9.99"), spesa("2026-10-05", "9.99")]).subscriptions[0]?.amount, 9.99, "importi come testo");
});

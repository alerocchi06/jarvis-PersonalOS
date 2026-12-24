// Solo server. Collegamento al conto via Enable Banking (open banking PSD2),
// in "modalità ristretta": gratis per uso personale, legge solo i conti che
// colleghi tu. La chiave privata dell'applicazione non lascia mai il server.
//
// Variabili: ENABLE_BANKING_APP_ID, ENABLE_BANKING_PRIVATE_KEY_B64 (il file
// .pem scaricato dal pannello, in base64), NEXT_PUBLIC_APP_URL.
import crypto from "crypto";
import { updateState, applyBankBalance, readBankConnection, saveBankConnection, touchBankSync, saveBankTransactions, readBankTransactions, markBankTransactionsInternal, deleteBankTransactions } from "@/lib/store";
import { oRitira, idStabile } from "./oRitira.js";
import { getTodayKey } from "./date.js";
import { fetchT } from "@/lib/fetchTimeout";

const API = "https://api.enablebanking.com";
const FIRST_SYNC_DAYS = 30;
const OVERLAP_DAYS = 3;
const MAX_CONSENT_MS = 180 * 86400 * 1000;
const BALANCE_PREFERENCE = ["CLAV", "ITAV", "CLBD", "ITBD", "XPCD", "OPAV", "OPBD"];

export function bankConfigured() {
  return Boolean(process.env.ENABLE_BANKING_APP_ID && process.env.ENABLE_BANKING_PRIVATE_KEY_B64);
}

function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
}

export function bankRedirectUrl() {
  return `${appUrl()}/api/bank/callback`;
}

function makeJwt() {
  const pem = Buffer.from(process.env.ENABLE_BANKING_PRIVATE_KEY_B64, "base64").toString("utf8");
  const now = Math.floor(Date.now() / 1000);
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const data = `${enc({ typ: "JWT", alg: "RS256", kid: process.env.ENABLE_BANKING_APP_ID })}.${enc({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 3600 })}`;
  const signature = crypto.createSign("RSA-SHA256").update(data).sign(pem).toString("base64url");
  return `${data}.${signature}`;
}

async function eb(path, { method = "GET", body } = {}) {
  const res = await fetchT(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${makeJwt()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) {
    const detail = json?.message || json?.error || text.slice(0, 200) || res.status;
    throw new Error(`Enable Banking ${method} ${path}: ${detail}`);
  }
  return json;
}

// Stato firmato per il ritorno dalla banca: serve a sapere che il codice
// che arriva è di una richiesta partita da qui, non di qualcun altro.
export function makeState() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET non configurata");
  const body = `${crypto.randomUUID()}.${Date.now()}`;
  const mac = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function checkState(state) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return false;
  const parts = String(state || "").split(".");
  if (parts.length !== 3) return false;
  const body = `${parts[0]}.${parts[1]}`;
  const mac = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(parts[2]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  const age = Date.now() - Number(parts[1]);
  return Number.isFinite(age) && age >= 0 && age < 30 * 60 * 1000;
}

async function findRevolut() {
  for (const country of ["IT", "LT", "GB"]) {
    const res = await eb(`/aspsps?country=${country}`).catch(() => null);
    const list = Array.isArray(res) ? res : res?.aspsps || [];
    const hit = list.find((a) => /revolut/i.test(a.name) && (!a.psu_types || a.psu_types.includes("personal")));
    if (hit) return hit;
  }
  throw new Error("la banca non risulta tra le banche disponibili su Enable Banking");
}

export async function startBankAuthorization() {
  const aspsp = await findRevolut();
  const validityMs = Math.min((aspsp.maximum_consent_validity || 15552000) * 1000, MAX_CONSENT_MS);
  const res = await eb("/auth", {
    method: "POST",
    body: {
      access: { valid_until: new Date(Date.now() + validityMs - 60000).toISOString() },
      aspsp: { name: aspsp.name, country: aspsp.country },
      state: makeState(),
      redirect_url: bankRedirectUrl(),
      psu_type: "personal",
    },
  });
  if (!res?.url) throw new Error("Enable Banking non ha restituito l'indirizzo della banca");
  return res.url;
}

export async function completeBankAuthorization(code) {
  const res = await eb("/sessions", { method: "POST", body: { code } });
  const accounts = (res.accounts || []).map((a) => ({
    uid: a.uid,
    name: a.name || a.account_id?.iban || "Conto",
    currency: a.currency || "EUR",
    iban: a.account_id?.iban || null,
  }));
  return saveBankConnection({
    sessionId: res.session_id,
    aspspName: res.aspsp?.name || "la banca",
    aspspCountry: res.aspsp?.country || "LT",
    accounts,
    validUntil: res.access?.valid_until || null,
  });
}

export async function disconnectBank(connection) {
  if (connection?.sessionId) await eb(`/sessions/${connection.sessionId}`, { method: "DELETE" }).catch(() => {});
}

function pickBalance(balances) {
  for (const type of BALANCE_PREFERENCE) {
    const b = (balances || []).find((x) => x.balance_type === type);
    if (b?.balance_amount?.amount != null) return { amount: Number(b.balance_amount.amount), currency: b.balance_amount.currency };
  }
  const any = (balances || []).find((x) => x.balance_amount?.amount != null);
  return any ? { amount: Number(any.balance_amount.amount), currency: any.balance_amount.currency } : null;
}

async function fetchTransactions(uid, dateFrom) {
  const out = [];
  let key = null;
  for (let page = 0; page < 20; page++) {
    const qs = new URLSearchParams({ date_from: dateFrom, transaction_status: "BOOK" });
    if (key) qs.set("continuation_key", key);
    const res = await eb(`/accounts/${uid}/transactions?${qs}`);
    out.push(...(res?.transactions || []));
    key = res?.continuation_key;
    if (!key) break;
  }
  return out;
}

function txKey(uid, t) {
  const base = t.transaction_id || t.entry_reference;
  if (base) return `${uid}:${base}`;
  const raw = [t.booking_date || t.value_date, t.transaction_amount?.amount, t.creditor?.name, t.debtor?.name, (t.remittance_information || []).join(" ")].join("|");
  return `${uid}:h${crypto.createHash("sha1").update(raw).digest("hex").slice(0, 24)}`;
}

function describe(t) {
  const merchant = t.credit_debit_indicator === "CRDT" ? t.debtor?.name || t.creditor?.name : t.creditor?.name || t.debtor?.name;
  const note = (t.remittance_information || []).filter(Boolean).join(" ").trim();
  return (merchant || note || "Movimento la banca").slice(0, 120);
}

// Sincronizza: saldo vero nel patrimonio e uscite come spese "solo
// resoconto" (non sottraggono di nuovo dal patrimonio: il saldo letto dalla
// banca già le contiene).
export async function syncBank() {
  const connection = await readBankConnection();
  if (!connection) return { ok: false, reason: "nessun conto collegato" };
  if (connection.validUntil && new Date(connection.validUntil).getTime() < Date.now()) {
    return { ok: false, reason: "il consenso della banca è scaduto: ricollega il conto" };
  }
  // Le entrate si leggono da questa versione in poi: finché non ce n'è
  // nessuna salvata si riprende l'ultimo mese intero, per non perdere
  // quelle già avvenute (i doppioni li esclude la chiave del movimento).
  const hasIncome = (await readBankTransactions({ direction: "in", limit: 1 })).length > 0;
  const since = connection.lastSyncAt && hasIncome
    ? new Date(new Date(connection.lastSyncAt).getTime() - OVERLAP_DAYS * 86400000)
    : new Date(Date.now() - FIRST_SYNC_DAYS * 86400000);
  const dateFrom = since.toISOString().slice(0, 10);

  // Movimenti il cui "altro lato" sei tu (giroconti verso un salvadanaio o un
  // altro tuo conto): non sono spese. Vale anche per quelli già importati.
  const selfNames = new Set(connection.accounts.map((a) => String(a.name || "").trim().toLowerCase()).filter(Boolean));
  const isSelf = (name) => Boolean(name) && selfNames.has(String(name).trim().toLowerCase());
  const existing = await readBankTransactions({ limit: 1000 });
  const toFix = existing.filter((t) => t.direction !== "internal" && isSelf(t.counterparty));
  if (toFix.length > 0) {
    await markBankTransactionsInternal(toFix.map((t) => t.id));
    const expenseIds = new Set(toFix.map((t) => t.expenseId).filter(Boolean));
    if (expenseIds.size > 0) await updateState((state) => ({ ...state, expenses: (state.expenses || []).filter((e) => !expenseIds.has(e.id)) }));
  }

  const accounts = [];
  const debits = [];
  let eurTotal = 0;
  let hasEur = false;
  // Se il saldo di un conto non si legge (un guasto passeggero), la somma degli altri è un totale più basso del vero:
  // il patrimonio non si tocca (le spese invece si salvano lo stesso) e si riprova al giro dopo.
  let saldoIncompleto = false;
  const lettureConti = await Promise.all(
    connection.accounts.map(async (acc) => {
      const [balRes, txs] = await Promise.all([
        eb(`/accounts/${acc.uid}/balances`).catch(() => null),
        fetchTransactions(acc.uid, dateFrom),
      ]);
      return { acc, balRes, txs };
    })
  );
  for (const { acc, balRes, txs } of lettureConti) {
    const bal = pickBalance(balRes?.balances);
    if (!balRes) saldoIncompleto = true; // la richiesta è fallita (diverso da un conto che risponde senza saldi)
    accounts.push({ ...acc, balance: bal ? bal.amount : acc.balance ?? null, balanceCurrency: bal?.currency || acc.currency });
    if (bal && bal.currency === "EUR") { eurTotal += bal.amount; hasEur = true; }
    for (const t of txs) {
      const incoming = t.credit_debit_indicator === "CRDT";
      if (!incoming && t.credit_debit_indicator !== "DBIT") continue;
      const amount = Math.abs(Number(t.transaction_amount?.amount));
      if (!Number.isFinite(amount) || amount <= 0) continue;
      debits.push({
        id: txKey(acc.uid, t),
        connectionId: connection.id,
        accountUid: acc.uid,
        bookingDate: t.booking_date || t.value_date || getTodayKey(),
        amount,
        currency: t.transaction_amount?.currency || "EUR",
        direction: isSelf(incoming ? t.debtor?.name : t.creditor?.name) ? "internal" : incoming ? "in" : "out",
        counterparty: (incoming ? t.debtor?.name : t.creditor?.name) || null,
        description: describe(t),
        expenseId: idStabile(txKey(acc.uid, t)),
      });
    }
  }

  // Lo stesso movimento può comparire in due pagine: uno solo per identificativo.
  const unique = [...new Map(debits.map((d) => [d.id, d])).values()];
  const insertedIds = new Set(await saveBankTransactions(unique));
  const fresh = unique.filter((d) => insertedIds.has(d.id) && d.currency === "EUR" && d.direction === "out");
  const newIncome = unique.filter((d) => insertedIds.has(d.id) && d.direction === "in").length;
  const newExpenses = fresh.map((d) => ({
    id: d.expenseId,
    description: d.description,
    amount: d.amount,
    createdAt: `${d.bookingDate}T12:00:00.000Z`,
    source: "banca",
    paymentMethod: "carta",
    affectsNetWorth: false,
  }));

  const saldoAffidabile = hasEur && !saldoIncompleto;
  if (newExpenses.length > 0 || saldoAffidabile) {
    // Se le spese non si salvano, i movimenti non devono risultare già visti: al giro dopo si riprovano.
    await oRitira(() => updateState((state) => {
      const presenti = new Set((state.expenses || []).map((e) => e.id));
      const daAggiungere = newExpenses.filter((e) => !presenti.has(e.id));
      let next = daAggiungere.length > 0 ? { ...state, expenses: [...(state.expenses || []), ...daAggiungere] } : state;
      if (saldoAffidabile) next = applyBankBalance(next, connection.aspspName, eurTotal, `Saldo ${connection.aspspName} letto dalla banca`);
      return next;
    }), () => deleteBankTransactions([...insertedIds]));
  }
  await touchBankSync(connection.id, accounts);
  return { ok: true, newExpenses: newExpenses.length, newIncome, balance: saldoAffidabile ? eurTotal : null, accounts: accounts.length };
}

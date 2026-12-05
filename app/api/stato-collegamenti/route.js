import { NextResponse } from "next/server";
import { readTicketAlertsConfig, readBankConnection } from "@/lib/store";
import { getAccessToken } from "@/lib/gmail";
import { bankConfigured } from "@/lib/bank";
import { lyftaConfigurata } from "@/lib/lyfta";
import { orarioConfigurato } from "@/lib/orarioUniversitaServer";
import { haFunzione } from "@/lib/app";

// Stato dei collegamenti (27 nov 2026): "Connesso" in Impostazioni diceva solo che un permesso era salvato, e Gmail è
// rimasta rotta per giorni senza che si vedesse. Qui, per ogni servizio, lo stato VERO: Gmail chiede a Google un accesso
// nuovo (nessuna mail letta), la banca guarda la scadenza del consenso e l'ultimo giro riuscito; Lyfta, Ateneo e il
// calendario dicono solo se sono impostati (le loro chiavi stanno sul server). Sola lettura, nessuna chiamata al modello.
// La chiama CardStatoCollegamenti quando apri Impostazioni → Collegamenti (dietro il login: il proxy la protegge).

const GIORNO = 86400000;

async function statoGmail() {
  const config = await readTicketAlertsConfig();
  if (!config.refreshToken) return { id: "gmail", nome: "Gmail", stato: "spento", testo: "Non collegata", azione: { href: "/api/auth/google/start", testo: "Collega" } };
  try {
    await getAccessToken(config.refreshToken);
    return { id: "gmail", nome: "Gmail", stato: "ok", testo: "Funziona: Google dà l'accesso alla posta" };
  } catch (error) {
    if (error?.scaduto) return { id: "gmail", nome: "Gmail", stato: "scaduto", testo: "Permesso scaduto o revocato: niente riepilogo della posta né avvisi", azione: { href: "/api/auth/google/start", testo: "Ricollega" } };
    return { id: "gmail", nome: "Gmail", stato: "dubbio", testo: "Google non ha risposto ora: riprova più tardi" };
  }
}

async function statoBanca() {
  const c = await readBankConnection();
  if (!c) return { id: "banca", nome: "Banca", stato: "spento", testo: "Nessun conto collegato (si collega da Soldi)" };
  const nome = c.aspspName ? `Banca (${c.aspspName})` : "Banca";
  const scade = c.validUntil ? new Date(c.validUntil).getTime() : null;
  if (scade && scade < Date.now()) return { id: "banca", nome, stato: "scaduto", testo: "Il consenso della banca è scaduto: ricollega il conto da Soldi" };
  const ultimo = c.lastSyncAt ? new Date(c.lastSyncAt).getTime() : null;
  const giorniDaUltimo = ultimo ? Math.floor((Date.now() - ultimo) / GIORNO) : null;
  const giorniAScadenza = scade ? Math.ceil((scade - Date.now()) / GIORNO) : null;
  // il giro della banca parte ogni mattina: se l'ultimo riuscito è di più di 2 giorni fa, qualcosa non va
  if (giorniDaUltimo != null && giorniDaUltimo > 2) return { id: "banca", nome, stato: "dubbio", testo: `Ultimo aggiornamento riuscito ${giorniDaUltimo} giorni fa` };
  if (giorniAScadenza != null && giorniAScadenza <= 14) return { id: "banca", nome, stato: "dubbio", testo: `Funziona, ma il consenso scade tra ${giorniAScadenza} ${giorniAScadenza === 1 ? "giorno" : "giorni"}: dopo andrà ricollegato` };
  return { id: "banca", nome, stato: "ok", testo: ultimo ? `Funziona: aggiornata ${giorniDaUltimo === 0 ? "oggi" : giorniDaUltimo === 1 ? "ieri" : `${giorniDaUltimo} giorni fa`}` : "Collegata" };
}

function impostato(id, nome, si, testoSi) {
  return si ? { id, nome, stato: "ok", testo: testoSi } : null;
}

export async function GET() {
  const voci = [];
  const prove = [];
  if (haFunzione("google")) prove.push(statoGmail());
  if (haFunzione("banca") && bankConfigured()) prove.push(statoBanca());
  const risultati = await Promise.allSettled(prove);
  for (const r of risultati) {
    if (r.status === "fulfilled") voci.push(r.value);
    else console.error("stato collegamenti:", r.reason);
  }
  const calendari = (process.env.CALENDAR_ICAL_URLS || process.env.GOOGLE_CALENDAR_ICAL_URL || "").split(/[\s,]+/).filter(Boolean).length;
  for (const v of [
    impostato("calendario", "Calendario", calendari > 0, `Impostato (${calendari} ${calendari === 1 ? "calendario" : "calendari"})`),
    haFunzione("palestra") ? impostato("lyfta", "Lyfta", lyftaConfigurata(), "Impostato: allenamenti copiati ogni sera") : null,
    haFunzione("universita") ? impostato("orario", "Ateneo", orarioConfigurato(), "Impostato: orario ed esami copiati ogni notte") : null,
  ]) if (v) voci.push(v);
  // Siri (5 dic 2026, app/api/siri): chiusa finché sul server non c'è la sua chiave.
  voci.push(process.env.SIRI_TOKEN
    ? { id: "siri", nome: "Siri", stato: "ok", testo: "Impostato: i Comandi rapidi possono parlare con te" }
    : { id: "siri", nome: "Siri", stato: "spento", testo: "Spento: serve la chiave SIRI_TOKEN sul server (vedi la scheda sotto)" });
  return NextResponse.json({ voci, controllatoAlle: new Date().toISOString() });
}

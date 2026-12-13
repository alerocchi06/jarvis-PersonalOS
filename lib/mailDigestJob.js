import { leggiCaselle, cercaInTutte } from "@/lib/caselle";
import { sendPush } from "@/lib/push";
import { notifica } from "@/lib/notifica";
import { DIGEST_QUERY, formatDigest } from "@/lib/mailDigest";
import { classifyMails } from "@/lib/mailDigestRun";
import { eseguiAutomazioni } from "@/lib/automazioniEsegui";

// Il giro completo del riepilogo posta, usato dal cron (manda la notifica) e dalla
// rotta di prova dietro il login (con `prova` calcola il testo e non manda niente).
// Restituisce { status, body }.
export async function runMailDigest({ prova }) {
  // tutte le caselle collegate insieme (la Gmail principale e le altre, es. quella del Ateneo: lib/caselle.js)
  const caselle = await leggiCaselle();
  if (!caselle.length) return { status: 200, body: { ok: true, skipped: "Google non collegato" } };

  let mails;
  try {
    mails = await cercaInTutte({ query: DIGEST_QUERY, max: 10, caselle });
  } catch (error) {
    console.error("riepilogo posta: lettura Gmail fallita:", error);
    // Il collegamento a Google è scaduto o revocato: lo si dice. Un errore passeggero (rete, Google giù) no: prima
    // diceva "ricollega" anche lì, con il collegamento a posto.
    // solo se è DAVVERO scaduto (lib/gmail.js mette scaduto=true/false solo sul rinnovo del permesso; un errore di rete non ha il campo, e
    // "!== false" lo prendeva per scaduto: 5 dic 2026, brainstorming con Gemini)
    if (!prova && error?.scaduto === true) await sendPush({ title: "📬 Posta non raggiungibile", body: "Non riesco a leggere Gmail: ricollega Gmail in Impostazioni → Collegamenti.", url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=settings`, tag: "mail-digest" }).catch(() => {});
    return { status: 502, body: { ok: false, error: "gmail", dettaglio: String(error?.message || error).slice(0, 200) } };
  }

  let message;
  let provider = null;
  let parsed = { importanti: [] };
  if (mails.length === 0) {
    message = formatDigest(mails, { importanti: [], riepilogo: "" });
  } else {
    const result = await classifyMails(mails).catch((error) => { console.error("riepilogo posta: classificazione fallita:", error); return null; });
    if (!result) return { status: 502, body: { ok: false, error: "modello" } };
    provider = result.provider;
    parsed = result.parsed;
    message = formatDigest(mails, result.parsed);
  }

  if (prova) return { status: 200, body: { ok: true, prova: true, inviato: false, provider, email: mails.length, ...message } };
  // Il riepilogo quotidiano della posta si salva silenziosamente nella pagina Notifiche → Posta (niente push né WhatsApp):
  // sul telefono e su WhatsApp interrompono SOLO le mail davvero urgenti (mail-urgenti).
  const n = parsed.importanti.length;
  const chi = parsed.importanti.slice(0, 3).map((it) => it.chi).filter(Boolean).join(", ");
  await notifica({
    tipo: "posta",
    titolo: message.title.replace(/^📬\s*/, ""),
    testo: message.body,
    breve: `${n === 1 ? "1 mail importante" : `${n} mail importanti`}${chi ? `: ${chi}` : ""}`,
    push: false,
  });
  for (const it of parsed.importanti.slice(0, 5)) {
    const mail = mails[it.n - 1];
    await eseguiAutomazioni({
      tipo: "email_ricevuta",
      mittente: it.chi || mail?.da || "",
      testo: `${mail?.oggetto || ""} ${it.dice || ""}`.trim(),
    });
  }
  return { status: 200, body: { ok: true, provider, email: mails.length, importanti: message.title } };
}

import webpush from "web-push";
import { readPushSubscriptions, deletePushSubscription } from "@/lib/store";
import { inviaNotificaWhatsApp } from "@/lib/whatsapp";

// Al posto di lib/telegram.js per gli avvisi in uscita (Parte 6.2): niente
// più bot Telegram per "quello che Jarvis manda", solo notifiche push del
// browser — gratis, nessun servizio esterno oltre a Supabase. Il webhook
// Telegram (app/api/telegram/webhook/route.js) resta per i comandi che
// l'utente scrive LUI al bot (es. "/spesa pane"), non toccato da questo.
//
// setVapidDetails() lancia subito se manca la chiave pubblica — chiamarlo
// al caricamento del modulo (prima) faceva fallire l'intera build su
// Vercel finché le tre variabili VAPID_* non fossero configurate anche
// lì, non solo in locale (verificato: build rotta con "No key set
// vapidDetails.publicKey"). Configurato pigro, solo al primo invio vero,
// e solo se le chiavi ci sono — altrimenti sendPush non fa nulla invece
// di far cadere tutta l'app.
let vapidConfigured = false;
function ensureVapid() {
  if (vapidConfigured) return true;
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return false;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:noreply@example.com",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  vapidConfigured = true;
  return true;
}

// Manda a tutti i dispositivi iscritti insieme (telefono, computer — non
// uno solo come il chat_id di Telegram). "url" è dove il tocco sulla
// notifica porta dentro l'app (public/sw.js, notificationclick) — "/" se
// non serve una schermata precisa.
// "actions": al massimo due tasti sotto la notifica (tenendola premuta su
// Android); "data" viaggia con la notifica e lo legge public/sw.js.
export async function sendPush({ title, body, url, tag, actions, data, whatsapp = true }) {
  const wa = whatsapp ? inviaNotificaWhatsApp({ title, body }) : Promise.resolve();
  const pushJob = (async () => {
    if (!ensureVapid()) {
      console.warn("notifiche push: VAPID_PRIVATE_KEY/NEXT_PUBLIC_VAPID_PUBLIC_KEY non configurate, avviso non mandato");
      return;
    }
    const subs = await readPushSubscriptions();
    if (subs.length === 0) return;
    const payload = JSON.stringify({ title, body, url: url || "/", tag, actions, data });
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(sub, payload);
        } catch (err) {
          // 410/404: il browser ha tolto da sé quella sottoscrizione
          // (disinstallata, permesso revocato) — Telegram non aveva questo
          // problema (un chat_id non scade mai), qui va ripulita anche da
          // noi o ogni invio futuro continuerebbe a fallire su di lei.
          if (err?.statusCode === 410 || err?.statusCode === 404) {
            await deletePushSubscription(sub.endpoint).catch(() => {});
          } else {
            // Chiavi VAPID sbagliate, servizio push giù, rete: prima sparivano
            // senza traccia e i cron segnavano comunque l'avviso come mandato.
            console.error("invio push fallito:", err?.statusCode ?? "", err?.body || err?.message || err);
          }
        }
      })
    );
  })();
  await Promise.all([pushJob, wa]);
}

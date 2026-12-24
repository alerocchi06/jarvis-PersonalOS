// Un avviso di ricerche, incarichi o posta (13 nov 2026): si SALVA col testo intero nella pagina Notifiche e sul telefono arriva una
// notifica BREVE (due righe) che apre quella pagina. Prima il riassunto intero stava dentro la notifica e il tocco portava in Impostazioni.
// Se la tabella non c'è ancora o il salvataggio fallisce, la notifica breve parte lo stesso.
import { addNotifica } from "@/lib/store";
import { sendPush } from "@/lib/push";
import { inviaNotificaWhatsApp } from "@/lib/whatsapp";
import { componiTitoloNotifica } from "@/lib/whatsappNotifica";
import { testoBreve } from "@/lib/notificaTesto";
import { deveSilenziareDiNotte } from "@/lib/oreSilenziose";

const TITOLI = {
  ricerca: "🔍 Ricerca pronta",
  incarico: "📋 Incarico",
  posta: "📬 Posta",
  posta_urgente: "🚨 Mail urgente",
  biglietto: "🎫 Biglietti",
  esame: "🎓 Esame",
  sera: "🌙 La giornata",
  automazione: "⚡ Automazione",
  promemoria: "⏰ Promemoria",
};

// tipo: "ricerca" | "incarico" | "posta" | "posta_urgente" | "biglietto" | "esame" | "sera" | "automazione"
// titolo/testo: quello che finisce nella pagina (intero). breve: la riga del telefono (se manca, il titolo accorciato).
export async function notifica({ tipo, titolo, testo = "", breve, push = true, rif = null }) {
  try {
    await addNotifica({ tipo, titolo, testo, schermata: "notifiche", rif });
  } catch (error) {
    console.error("notifica: salvataggio fallito, mando solo l'avviso breve:", error);
  }
  if (!push) return;   // salvata nella pagina, ma il telefono resta zitto (es. "nessuna mail importante oggi")
  // Di notte (23:00–07:00 ora locale) non si disturba per avvisi non critici: restano comunque salvati nella pagina Notifiche.
  if (deveSilenziareDiNotte(tipo)) return;
  const title = TITOLI[tipo] || "Jarvis";
  const body = testoBreve(breve || titolo, 90);
  await Promise.all([
    sendPush({
      title,
      body,
      url: `${process.env.NEXT_PUBLIC_APP_URL}/?screen=notifiche`,
      tag: tipo,
      whatsapp: false,   // su WhatsApp mandiamo sotto la versione completa (titolo + testo), così non arriva due volte
    }).catch((error) => console.error("notifica: push fallito:", error)),
    inviaNotificaWhatsApp({
      title: componiTitoloNotifica(title, titolo),
      body,
      testo: testo || body,
    }),
  ]);
}

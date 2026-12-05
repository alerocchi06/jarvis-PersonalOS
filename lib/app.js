// Un solo progetto, tre app (nov 2026, fase E punto 42): Jarvis, Profilo2 e Profilo3 escono dallo stesso codice. Cosa cambia fra
// l'una e l'altra sta qui, in un posto solo: il nome, e quali funzioni sono accese. La variabile NEXT_PUBLIC_APP (jarvis,
// profilo2 o profilo3, impostata nel progetto di hosting di ciascuna) sceglie il profilo; se manca, si è Jarvis.
// I dati restano separati: ogni app ha il suo database (variabili NEXT_PUBLIC_SUPABASE_* proprie).
export const FUNZIONI = ["google", "biglietti", "restoo", "universita", "incarichi", "agenti", "f1", "banca", "documenti", "corpoAvanzato", "canale", "automazioni", "mercati", "palestra", "entrate", "libero", "notifiche", "news", "miniTask", "mercatiHome", "titoli", "struttura2"];   // le funzioni che un profilo può avere o no (le altre sono di tutti)

const PROFILI = {
  // Jarvis ha tutto tranne ciò che è nato per un'altra app: le entrate di denaro e la posta Libero (oggi di Profilo3).
  jarvis: { id: "jarvis", nome: "Jarvis", funzioni: FUNZIONI.filter((f) => !["entrate", "libero", "miniTask", "mercatiHome"].includes(f)) },
  profilo2: { id: "profilo2", nome: "Profilo2", funzioni: ["mercati", "palestra"] },       // Profilo2: ha solo ciò che aveva prima dell'unificazione (Oggi, Corpo, Soldi, Task, Review, Impostazioni); le altre si accendono aggiungendole qui
  profilo3: { id: "profilo3", nome: "Profilo3", funzioni: ["google", "biglietti", "restoo", "incarichi", "entrate", "libero", "miniTask", "agenti", "notifiche", "documenti", "automazioni", "news", "corpoAvanzato", "canale", "mercati", "mercatiHome"] },   // Profilo3: Incarichi, biglietti (Gmail o posta Libero), entrate di denaro, il mini task scritto dalla Home; niente Mercati né Palestra
};

export const profiloDi = (id) => PROFILI[String(id || "").toLowerCase()] || PROFILI.jarvis;
export const APP = profiloDi(process.env.NEXT_PUBLIC_APP);
export const haFunzione = (f, profilo = APP) => profilo.funzioni.includes(f);

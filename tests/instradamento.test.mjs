import { test } from "node:test";
import assert from "node:assert/strict";
import { routeQuestion, AGENTS } from "../lib/agents.js";

// Frasi come le scrivi davvero, con l'agente che DEVE rispondere. È la rete di
// sicurezza della privacy: una domanda che tocca soldi, salute, persone o
// memoria non deve mai finire su un agente gratuito (cioè su un servizio
// esterno che può usare quello che riceve).
const CASI = [
  // agenda e task (gratuito)
  ["Cosa ho in agenda domani?", "pianificatore"], ["Che task ho da fare oggi?", "pianificatore"], ["Quando sono libero giovedì?", "pianificatore"],
  ["Ho appuntamenti questa settimana?", "pianificatore"], ["Che impegni ho dopodomani?", "pianificatore"], ["Cosa scade oggi?", "pianificatore"],
  ["Mi organizzi la giornata?", "pianificatore"], ["Quanti task ho aperti?", "pianificatore"], ["Che riunioni ho domani?", "pianificatore"],
  // sport (gratuito)
  ["Quando gioca la mia squadra?", "sport"], ["Com'è finita la partita?", "sport"], ["Chi ha vinto la gara di Formula 1?", "sport"],
  ["A che punto è la classifica di Serie A?", "sport"], ["Quando c'è il prossimo gran premio?", "sport"], ["Come sta andando la Ferrari in F1?", "sport"],
  // ricerca web (gratuito)
  ["Quando aprono i biglietti di Inter-Milan?", "ricerca"], ["Quando inizia la prevendita del concerto?", "ricerca"], ["Che tempo fa domani a Milano?", "ricerca"],
  ["Cerca sul web le ultime notizie su Tesla", "ricerca"], ["Quanto costa il biglietto per il concerto?", "ricerca"], ["Piove stasera?", "ricerca"],
  // soldi (privato)
  ["Quanto ho speso oggi?", "finanze"], ["Quanti soldi ho sul conto?", "finanze"], ["Qual è il mio patrimonio?", "finanze"], ["Quanto ho speso in abbonamenti?", "finanze"],
  ["Quanto mi deve Marco?", "finanze"], ["Cosa devo a Luca?", "finanze"], ["Ho debiti con qualcuno?", "finanze"], ["A che punto sono con il risparmio?", "finanze"],
  ["Quanto ho speso in benzina questo mese?", "finanze"], ["Ho fatto bonifici ieri?", "finanze"], ["Quanto ho di stipendio?", "finanze"], ["Quanto ho speso oggi in biglietti?", "finanze"],
  ["Che spese ho oggi per la partita?", "finanze"],
  // salute (privato)
  ["Quanto peso?", "salute"], ["Che peso avevo la settimana scorsa?", "salute"], ["Quante calorie ho mangiato oggi?", "salute"], ["Come ho dormito?", "salute"],
  ["Quanti passi ho fatto?", "salute"], ["Cosa ho mangiato a pranzo?", "salute"], ["Devo allenarmi oggi?", "salute"], ["Ho fatto palestra questa settimana?", "salute"],
  ["Quante kcal mi mancano?", "salute"], ["Come va la dieta?", "salute"],
  // persone e memoria (privato)
  ["Quando è il compleanno di Anna?", "persone"], ["Qual è il telefono di Marco?", "persone"], ["Cosa mi ricordo di Luca?", "persone"], ["Cosa c'è nella mia memoria su Roma?", "persone"],
  ["Cosa avevo scritto sul progetto?", "persone"], ["Quando è il compleanno di Anna domani?", "persone"], ["Chi compie gli anni questa settimana?", "persone"],
  // varianti (plurali, coniugazioni) che devono restare private
  ["Cosa mangio stasera?", "salute"], ["Dormo abbastanza?", "salute"], ["Devo prendere la medicina?", "salute"], ["Ho appuntamento dal medico?", "salute"],
  ["Ho pagato l'affitto?", "finanze"], ["Quanto è la bolletta?", "finanze"], ["Che prelievi ho fatto?", "finanze"], ["Quanti anni ha Marco?", "persone"], ["Qual è il cellulare di Anna?", "persone"],
  // università, interessi (privati, Claude)
  ["Quando è il prossimo esame?", "universita"], ["Che lezioni ho domani?", "universita"], ["A che ora ho analisi?", "universita"], ["Che corsi ho oggi?", "universita"],
  ["Che libro sto leggendo?", "interessi"], ["Quali viaggi ho in programma?", "interessi"], ["Quando è il mio volo?", "interessi"],
  // posta (privata, Claude)
  ["Ho email non lette?", "posta"], ["Cosa mi ha scritto Marco?", "posta"], ["Ho ricevuto la fattura?", "generale"], ["Controlla la posta", "posta"], ["Cerca nelle email: pacco", "posta"],
  // ritrovare cose e coach delle abitudini (privati)
  ["Cerca ovunque: dentista", "persone"], ["Dove avevo scritto del dentista?", "persone"], ["In che giorni salto le abitudini?", "salute"], ["Come vanno le mie abitudini?", "salute"],
  // domande miste o vaghe → generale (Claude)
  ["Quanto ho speso in cibo e quanto peso?", "generale"], ["Raccontami qualcosa", "generale"], ["Come stai?", "generale"], ["Fammi un riepilogo della mia vita", "generale"],
  ["Chi sono?", "generale"], ["Che ore sono?", "generale"], ["Aiutami", "generale"], ["", "generale"],
  // secondo giro (6 nov, sera)
  ["Che esami ho questo mese?", "universita"], ["Quanti CFU mi mancano?", "universita"], ["Quando è la prossima lezione?", "universita"],
  ["Ho mangiato troppo oggi?", "salute"], ["Come ho dormito stanotte?", "salute"], ["Quanti passi ho fatto?", "salute"], ["Devo prendere farmaci stasera?", "salute"],
  ["A che punto sono con i libri?", "interessi"], ["Che viaggi ho in programma?", "interessi"], ["Quale film mi avevi consigliato?", "interessi"],
  ["Quando è il compleanno di Marco?", "persone"], ["Cosa mi avevi scritto in memoria su Anna?", "persone"], ["Chi non sento da un mese?", "persone"],
  ["Mi ha scritto qualcuno?", "posta"], ["Cerca nelle email la prenotazione", "posta"], ["Ho ricevuto la mail del dentista?", "posta"], ["C'è un pacco in arrivo?", "posta"], ["Quali mail non ho letto?", "posta"],
  ["Chi ha vinto ieri la mia squadra?", "sport"], ["Dov'è la classifica di Serie A?", "sport"], ["A che ora è il gran premio?", "sport"],
  ["Che tempo farà sabato?", "ricerca"], ["Cerca sul web un ristorante a Roma", "ricerca"], ["Quanto costa un volo per Londra?", "ricerca"],
  ["Quanto ho speso questo mese?", "finanze"], ["Quanto mi manca per il risparmio?", "finanze"], ["Quanto devo a Luca?", "finanze"], ["Che abbonamenti ho?", "finanze"],
  ["Cosa devo fare domani?", "pianificatore"], ["Ho riunioni questa settimana?", "pianificatore"], ["Quando sono libero giovedì?", "pianificatore"],
  ["Scrivimi una bozza di risposta all'ultima mail", "posta"], ["Scrivi una risposta a Marco per il sabato", "posta"],
  ["Cosa devo studiare oggi?", "universita"], ["Quanto manca al piano di studio di analisi?", "universita"],
  ["Raccontami una barzelletta", "generale"], ["Come stai?", "generale"], ["Fammi un riassunto di tutto", "generale"],
];

test(`l'instradamento di ${CASI.length} frasi vere`, () => {
  const sbagliate = CASI.filter(([q, atteso]) => routeQuestion(q) !== atteso).map(([q, atteso]) => `«${q}» → ${routeQuestion(q)} (atteso ${atteso})`);
  assert.deepEqual(sbagliate, []);
});

test("PRIVACY: nessuna frase che parla di soldi va a un agente gratuito", () => {
  const soldi = /(sold[io]|euro|spes[aeoi]|speso|patrimonio|\bconto\b|banca|bonifico|debit|credit|stipendio|risparm|abbonament|mi deve|devo a\b)/i;
  for (const [q] of CASI) {
    if (!soldi.test(q)) continue;
    assert.equal(AGENTS[routeQuestion(q)].gratis, false, `«${q}» è andata a un agente gratuito`);
  }
});

test("ogni agente ha almeno una frase d'esempio che lo raggiunge", () => {
  const raggiunti = new Set(CASI.map(([q]) => routeQuestion(q)));
  for (const id of Object.keys(AGENTS)) if (id !== "operativo") assert.ok(raggiunti.has(id), `nessuna frase arriva a ${id}`);
});

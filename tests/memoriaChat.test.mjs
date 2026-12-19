import test from "node:test";
import assert from "node:assert/strict";
import { comandoMemoria, preparaAutoMemoria, comandoRimuoviMemoria } from "../lib/memoriaChat.js";

test("Mark IX riconosce le richieste esplicite e lascia invariati i normali comandi", () => {
  assert.deepEqual(comandoMemoria("Ricordati che preferisco il blu"), { modo: "Preferenze", testo: "preferisco il blu" });
  assert.deepEqual(comandoMemoria("Salva in Obsidian: [[Corso]]"), { modo: "Ricordi", testo: "[[Corso]]" });
  assert.equal(comandoMemoria("Cosa ti ricordi di Roma?").modo, "cerca");
  assert.equal(comandoMemoria("Apri memoria").testo, "");
  assert.equal(comandoMemoria("Ricordami domani di studiare"), null);
  assert.equal(comandoMemoria("Compra pane"), null);
});

test("preparaAutoMemoria collega task ed eventi con id e separa preferenze da ricordi", () => {
  assert.deepEqual(
    preparaAutoMemoria({ destinazione: "task", recordId: "t-1", titolo: "Studiare Fisica" }, "Studiare Fisica capitolo 3"),
    { modo: "auto", sezione: "Task", id: "t-1", titolo: "Studiare Fisica", testo: "Studiare Fisica capitolo 3" }
  );
  assert.deepEqual(
    preparaAutoMemoria({ destinazione: "calendario", recordId: "e-9", titolo: "Lezione Analisi", dataOra: "2026-12-20T09:00:00Z" }, "Lezione Analisi"),
    { modo: "auto", sezione: "Eventi", id: "e-9", titolo: "Lezione Analisi", testo: "Lezione Analisi\nData e ora: 2026-12-20T09:00:00Z" }
  );
  assert.equal(
    preparaAutoMemoria({ destinazione: "memoria", recordId: "m-2", titolo: "Studio" }, "Preferisco studiare la mattina").sezione,
    "Preferenze"
  );
  assert.equal(
    preparaAutoMemoria({ destinazione: "memoria", recordId: "m-3", titolo: "Codice porta" }, "La biblioteca chiude alle 20").sezione,
    "Ricordi"
  );
});

test("preparaAutoMemoria rispetta lo scudo privacy (mai soldi, salute, email o senza id per task/eventi)", () => {
  assert.equal(preparaAutoMemoria({ destinazione: "finanze", recordId: "f-1", titolo: "Spesa 20 euro" }, "Spesa 20 euro"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "salute", recordId: "s-1", titolo: "Peso 78 kg" }, "Peso 78 kg"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "task", recordId: "t-2", titolo: "Pagare bolletta 80 euro" }, "Pagare bolletta 80 euro"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "calendario", recordId: "e-2", titolo: "Visita dal dentista" }, "Visita dal dentista"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "task", titolo: "Senza id" }, "Senza id"), null);
  assert.equal(preparaAutoMemoria({ destinazione: "task", recordId: "t-3", queued: true, titolo: "Offline" }, "Offline"), null);
});

test("comandoRimuoviMemoria prepara la rimozione solo per task ed eventi con id", () => {
  assert.deepEqual(comandoRimuoviMemoria("task", "t-1"), { modo: "rimuovi", sezione: "Task", id: "t-1" });
  assert.deepEqual(comandoRimuoviMemoria("calendario", "e-9"), { modo: "rimuovi", sezione: "Eventi", id: "e-9" });
  assert.equal(comandoRimuoviMemoria("finanze", "f-1"), null);
  assert.equal(comandoRimuoviMemoria("task", ""), null);
});

import { fattoConversazione, domandaPersonale } from "../lib/memoriaChat.js";
test("Mark IX riconosce persone, preferenze, progetti e ripresa, esclude richieste e segreti",()=>{
  assert.equal(fattoConversazione("Oggi ho conosciuto Marco, lavora in negozio con me e studia economia.").titolo,"Marco");
  assert.equal(fattoConversazione("Vivo a Roma").titolo,fattoConversazione("Abito a Milano").titolo);
  assert.equal(fattoConversazione("Per il progetto Apollo abbiamo deciso di iniziare").titolo,"Apollo");
  assert.equal(fattoConversazione("Studio economia").sezione,"Università");
  assert.equal(fattoConversazione("Preferisco il tè").sezione,"Preferenze");
  assert.equal(domandaPersonale("Dove eravamo rimasti con Apollo?"),true);
  for (const t of ["Mi piace la pizza?", "Preferisco non salvare niente", "Mi piace il codice 12345", "Studio domani?","Ricordami di lavorare","Abito a Roma, la mia password è segreta"]) assert.equal(fattoConversazione(t),null);
});
test("Non assorbe domande generali, appuntamenti o impegni",()=>{
  assert.equal(domandaPersonale("Chi è Dante?"),false);
  assert.equal(fattoConversazione("Studio domani alle 15"),null);
  assert.equal(fattoConversazione("Ho conosciuto Marco, lavora in negozio").titolo,"Marco");
  assert.equal(fattoConversazione("Ho imparato che il Sole è una stella").sezione,"Conoscenze");
});

import { ricordaDialogo } from "../lib/memoriaChat.js";
test("Dialogo Mac: passa solo il turno originale al motore locale ed esclude privacy e dati sensibili",async()=>{
  const messaggi=[];
  const mac={jarvisRicordiDialogo:true,webkit:{messageHandlers:{memoriaMac:{postMessage:async m=>{messaggi.push(m);return {salvati:"1"};}}}}};
  const testo="Che bella giornata. Da anni abito a Verona. Che mi consigli?";
  assert.equal(await ricordaDialogo(testo,false,mac),1);
  assert.equal(await ricordaDialogo(testo,true,mac),0);
  assert.equal(await ricordaDialogo(testo,false,{}),0);
  for (const t of ["Non ricordare questa cosa per favore","Ho speso 300 euro", "La mia password è abc","Visita dal dentista","Questo è privato","Token di accesso per il sistema"]) assert.equal(await ricordaDialogo(t,false,mac),0);
  assert.deepEqual(messaggi,[{modo:"dialogo",testo}]);
});

test("Il divieto di ricordare vale per tutto il messaggio", async () => {
  let invii = 0;
  const ambiente = { jarvisRicordiDialogo:true, webkit:{messageHandlers:{memoriaMac:{postMessage(){ invii++; }}}} };
  for (const testo of ["Vivo a Genova. Non voglio che lo ricordi.", "Preferisco il tè ma non salvarlo", "Non vorrei che tu lo memorizzi. Abito a Milano."]) {
    assert.equal(fattoConversazione(testo), null);
    await ricordaDialogo(testo, false, ambiente);
  }
  assert.equal(invii, 0);
});

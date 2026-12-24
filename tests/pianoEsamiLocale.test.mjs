import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { pianoEsamiLocale, richiestaPianoLocale } from "../mac-companion/pianoEsamiLocale.mjs";
import { memoriaEsami } from "../mac-companion/memoriaEsami.mjs";

const domanda = "Dal piano esami trova cosa mi manca e proponimi due sessioni libere questa settimana";
const proposta = /^Sessioni di studio per: (.+)$/mi;
function cartella(t) {
  const dir = mkdtempSync(join(tmpdir(),"jarvis-piano-"));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  return dir;
}
async function crea(dir,nome,righe) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Primo").addRows([["Esame","Voto","CFU"],...righe]);
  await wb.xlsx.writeFile(join(dir,nome));
}
test("Excel locale: chiede chiarimenti, applica la correzione e propone solo la materia rimasta",async t=>{
  const dir = cartella(t);
  const memoria = memoriaEsami(join(dir,"correzioni"));
  await crea(dir,"Piano_esami.xlsx",[["Fisica",null,6],["Analisi",28,9]]);
  const prima = await pianoEsamiLocale(domanda,[dir]);
  assert.match(prima,/Qual è l’esito di Fisica\?/);
  assert.match(prima,/Piano_esami.xlsx, Primo, riga 2/);
  assert.doesNotMatch(prima,proposta);
  memoria.rispondi("Correggi il voto di Fisica: da sostenere");
  const dopo = await pianoEsamiLocale(domanda,[dir],memoria.leggi());
  assert.equal(dopo.match(proposta)?.[1],"Fisica");
  assert.match(dopo,/correzione utente sul Mac.*voto assente/);
  assert.doesNotMatch(await pianoEsamiLocale(domanda,[dir],memoria.leggi(),{proponi:false}),proposta);
  assert.doesNotMatch(await pianoEsamiLocale(domanda+" per Analisi",[dir],memoria.leggi()),proposta);
  const singolo = await pianoEsamiLocale("Che voto ho preso in Analisi?",[dir]);
  assert.match(singolo,/28.*riga 3/);
  assert.doesNotMatch(singolo,/Fisica/);
});
test("Excel locale: file assente, rotto, discordante e scelta esplicita",async t=>{
  const dir=cartella(t);
  assert.match(await pianoEsamiLocale(domanda,[dir]),/Non trovo/);
  await crea(dir,"Esami.xlsx",[["Fisica",28]]);
  await crea(dir,"Libretto.xlsx",[["Fisica","da sostenere"]]);
  const r=await pianoEsamiLocale(domanda,[dir]);
  assert.match(r,/fonti discordanti/);
  assert.doesNotMatch(r,proposta);
  assert.match(await pianoEsamiLocale(domanda+" da Libretto.xlsx",[dir]),proposta);
  assert.match(await pianoEsamiLocale(domanda+" da Assente.xlsx",[dir]),/Non trovo/);
  writeFileSync(join(dir,"Rotto.xlsx"),"errore");
  assert.match(await pianoEsamiLocale(domanda+" da Rotto.xlsx",[dir]),/righe leggibili/);
});
test("Excel locale: più materie e letture parziali non avviano proposte arbitrarie",async t=>{
  const dir=cartella(t);
  await crea(dir,"Piano studi.xlsx",[["Fisica","da sostenere"],["Chimica","da sostenere"]]);
  assert.doesNotMatch(await pianoEsamiLocale(domanda,[dir]),proposta);
  assert.equal((await pianoEsamiLocale(domanda+" per Chimica",[dir])).match(proposta)?.[1],"Chimica");
  await crea(dir,"Lungo.xlsx",Array.from({length:125},(_,i)=>["Materia "+i, i?28:"da sostenere"]));
  const r=await pianoEsamiLocale(domanda+" da Lungo.xlsx",[dir]);
  assert.match(r,/parziale/);
  assert.doesNotMatch(r,proposta);
  assert.ok(r.length<=3500);
});
test("Archimede: instrada il piano ma lascia gli anticipi e le altre domande al percorso dedicato",()=>{
  for(const s of [domanda,"Quali esami mi mancano?","Che voto ho in Fisica?","Leggi il libretto","Controlla il piano di studi"]) assert.ok(richiestaPianoLocale(s));
  for(const s of ["L’appello di Fisica è anticipato di tre giorni","Spiegami il piano inclinato","Fammi un quiz di Analisi"]) assert.equal(richiestaPianoLocale(s),false);
});

test("Appelli Excel: data vera, giorno italiano, fonti discordanti e data impossibile", async t => {
  const dir = cartella(t);
  const wb = new ExcelJS.Workbook();
  const foglio = wb.addWorksheet("Sessione");
  foglio.addRows([["Esame","Data appello","Voto"],["Fisica",new Date("2027-01-19T00:00Z"),"da sostenere"]]);
  foglio.getCell("B2").numFmt = "dd/mm/yyyy";
  wb.addWorksheet("Aggiornamento").addRows([["Data esame","Materia","Esito"],["16/1/2027","Fisica","da sostenere"]]);
  await wb.xlsx.writeFile(join(dir,"Piano esami.xlsx"));
  const r = await pianoEsamiLocale(domanda,[dir]);
  assert.match(r,/Appelli Excel: 2027-01-16, 2027-01-19/);
  assert.match(r,/19\/01\/2027 .*Sessione, riga 2/);
  assert.match(r,/16\/01\/2027 .*Aggiornamento, riga 2/);
  foglio.getCell("B2").value = "31/02/2027";
  await wb.xlsx.writeFile(join(dir,"Libretto.xlsx"));
  const errore = await pianoEsamiLocale(domanda+" da Libretto.xlsx",[dir]);
  assert.match(errore,/data non valida/);
  assert.doesNotMatch(errore,proposta);
});

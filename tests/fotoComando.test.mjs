import test from "node:test";
import assert from "node:assert/strict";
import { leggiComando, preparaFoto, salvaFoto } from "../lib/fotoComando.js";

const jpeg = Buffer.from([255, 216, 255, 224, 0, 0, 255, 217]);
const foto = { mediaType: "image/jpeg", base64Image: jpeg.toString("base64") };
const appuntamento = { destinazione: "calendario", titolo: "Prova", recordId: "id-prova", dataOra: "2026-12-19T13:00:00Z" };
const richiesta = (body, tipo) => new Request("https://example.org", { method:"POST", body, headers:tipo ? {"content-type":tipo} : {} });
test("il comando legge file, modulo e JSON, senza salvare base64 come testo", async () => {
  const modulo = new FormData();
  modulo.set("foto", new Blob([jpeg]), "a.jpg");
  for (const r of [richiesta(jpeg,"application/octet-stream"), richiesta(jpeg,"image/jpeg"), richiesta(modulo),
    richiesta(JSON.stringify({foto:foto.base64Image})), richiesta(JSON.stringify({text:"data:image/jpeg;base64,"+foto.base64Image}))]) {
    const { file, testo } = await leggiComando(r);
    assert.deepEqual(await preparaFoto(file), foto);
    assert.equal(testo, "");
  }
});
test("testo e domande rimangono separati dalle foto", async () => {
  const input = await leggiComando(richiesta(JSON.stringify({testo:" spiegami ", modo:"domanda"})));
  assert.equal(input.testo,"spiegami");
  assert.equal(input.modo,"domanda");
  assert.ok(!input.file);
  assert.equal((await preparaFoto(new Blob(["altro"]))).status,415);
});
async function prova(risultati, allega) {
  return salvaFoto(foto,{ leggi:async()=>({frasi:risultati.map((_,i)=>i)}), cattura:async i=>risultati[i], allega });
}
test("foto collegata all'id esatto restituito dal calendario, stabile al reinvio", async () => {
  const docs = [];
  for (let i=0;i<2;i++) {
    const esito = await prova([appuntamento],(id,doc)=>docs.push([id,doc]));
    assert.equal(esito.allegata,true);
  }
  assert.equal(docs[0][0],"id-prova");
  assert.equal(docs[0][1].id,docs[1][1].id);
  assert.equal(docs[0][1].dataBase64,foto.base64Image);
});
test("nessun allegato per ambiguità, task o evento senza id", async () => {
  let n=0;
  for (const casi of [[{...appuntamento,ambiguo:true}],[{destinazione:"task"}],[{...appuntamento,recordId:null}]]) {
    await prova(casi,()=>n++);
  }
  assert.equal(n,0);
});
test("un guasto nel salvataggio della foto non viene confermato come successo", async () => {
  for (const allega of [()=>null,()=>{throw Error();}]) {
    const esito = await prova([appuntamento],allega);
    assert.equal(esito.allegata,false);
    assert.match(esito.messaggio,/Foto non allegata/);
  }
});

import { trovaDaFoto } from "../lib/appuntamentoDoppio.js";

test("due eventi, una foto per ciascuno, nessuna duplicazione dello stesso id", async () => {
  const chiamate = [];
  const esito = await prova([appuntamento,appuntamento,{...appuntamento,recordId:"secondo"}],(id,doc)=>chiamate.push([id,doc]));
  assert.deepEqual(chiamate.map(c=>c[0]),["id-prova","secondo"]);
  assert.equal(chiamate[0][1].dataBase64,chiamate[1][1].dataBase64);
  assert.notEqual(chiamate[0][1].id,chiamate[1][1].id);
  assert.equal(esito.allegata,true);
});
test("un errore sul primo evento non blocca il secondo",async()=>{
  const esito = await prova([appuntamento,{...appuntamento,recordId:"secondo"}],id=>{
    if(id==="id-prova") throw Error();
    return true;
  });
  assert.equal(esito.allegata,false);
  assert.match(esito.messaggio,/1 su 2 appuntamenti/);
});
test("la clausola di disdetta non genera un task, la richiesta esplicita sì",async()=>{
  const frasi = ["Guida moto alle 15:00","Disdire le lezioni entro il giorno prima (non rimborsate)"];
  const inviate = [];
  const opzioni = {leggi:async()=>({frasi}),cattura:async frase=>{inviate.push(frase);return {destinazione:"task"};}};
  await salvaFoto(foto,opzioni);
  assert.deepEqual(inviate,[frasi[0]]);
  await salvaFoto(foto,{...opzioni,nota:"Ricordami di disdire"});
  assert.deepEqual(inviate.slice(1),frasi);
});
test("il reinvio riusa la stessa tessera allo stesso orario solo se univoca",()=>{
  const a = {start:appuntamento.dataOra,title:"Lezione di guida moto (tessera 42)"};
  const testo = "Guida moto, tessera n. 42, ore 14";
  assert.equal(trovaDaFoto([a],testo,a.start),a);
  assert.equal(trovaDaFoto([a,a],testo,a.start),null);
  assert.equal(trovaDaFoto([a],testo.replace("42","43"),a.start),null);
  assert.equal(trovaDaFoto([a],testo,"2026-12-19T13:30:00Z"),null);
});

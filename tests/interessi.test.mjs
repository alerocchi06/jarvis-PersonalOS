import test from "node:test";
import assert from "node:assert/strict";
import { validaPersonalizza, unisciPersonalizza, serializzaPersonalizza, parsePersonalizzaDaNote } from "../lib/personalizzaUtente.js";
import { sezioniPerInteressi, SEZIONI } from "../lib/news.js";
const scelte = { universita: false, calcio: false, f1: true, tennis: true, mercati: false };
const temi = i => sezioniPerInteressi(i).find(s=>s.id==="interessi")?.feed.map(f=>f.tema) || [];

test("profilo precedente senza scelte apre la configurazione",()=>{
  assert.equal(parsePersonalizzaDaNote([]).interessi,undefined);
  assert.deepEqual(sezioniPerInteressi(),SEZIONI);
});
test("le scelte sopravvivono al cambio di stile e alla sincronizzazione",()=>{
  const cfg=unisciPersonalizza({interessi:scelte},{accento:"blu"});
  assert.deepEqual(parsePersonalizzaDaNote([{text:serializzaPersonalizza(cfg)}]).interessi,scelte);
});
test("chiavi estranee e stringhe non abilitano funzioni",()=>{
  const cfg=validaPersonalizza({interessi:{...scelte,tennis:"false",altro:true}});
  assert.equal(cfg.interessi.tennis,false);
  assert.equal(cfg.interessi.altro,undefined);
});
test("solo le rubriche selezionate, nessuna squadra preimpostata",()=>{
  assert.deepEqual(temi(scelte).sort(),["F1","Tennis"]);
  assert.deepEqual(temi({calcio:true}),["Calcio"]);
  assert.deepEqual(temi({}),[]);
  assert.deepEqual(sezioniPerInteressi({}).map(s=>s.id),["generali","tech"]);
});

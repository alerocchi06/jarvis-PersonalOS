import test from "node:test";
import assert from "node:assert/strict";
import { anticipoAppello } from "../lib/anticipoAppello.js";
import { isoDaRoma } from "../lib/importaPiano.js";
import { toolConsentitoSicuro } from "../lib/mcpSicuro.js";

const data = n => "2026-12-" + String(n).padStart(2, "0");
const evento = (n, da, a) => ({ start: isoDaRoma(data(n), da), end: isoDaRoma(data(n), a) });
const studio = (n,da,a) => ({ ...evento(n,da,a), title:"Studio · Fisica", source:"studio-jarvis" });
const richiesta = { materia:"Fisica", anticipoGiorni:3, domenicaLibera:true };
function agenda() {
  return {
    adesso: Date.parse(isoDaRoma(data(14), "08:00")),
    uni: { exams: [{ subject:"Fisica", date:data(24) }] },
    cal: { events: [14,15,16,17,18,19,20].map(n => evento(n,[18,19].includes(n) ? "09:00" : "10:30","19:00")) },
    propri: [studio(21,"09:00","10:30"),studio(21,"11:00","12:30"),studio(22,"09:00","10:30"),
      studio(22,"11:00","12:30"),studio(23,"09:00","10:30"),{...studio(21,"15:00","16:30"),title:"Studio · Fisica II"}],
  };
}
test("Appello anticipato: domenica libera, recupero venerdì e nuovo conflitto", () => {
  assert.ok(toolConsentitoSicuro("anticipo_appello"));
  const d = agenda();
  const copia = structuredClone(d);
  const prova = () => anticipoAppello(d, richiesta);
  assert.equal(anticipoAppello(d,{ ...richiesta,domenicaLibera:false }).spostamenti.length,5);
  assert.equal(prova().nuova,data(21));
  assert.equal(prova().minutiMancanti,90);
  assert.equal(prova().senzaPosto.length,1);
  assert.ok(prova().chiarimento);
  assert.deepEqual(d,copia);
  d.cal.events[4] = evento(18,"10:30","19:00");
  assert.equal(prova().minutiMancanti,0);
  assert.equal(prova().spostamenti.length,5);
  d.cal.events.push({...evento(18,"09:15","09:30"),title:"Privato"});
  assert.equal(prova().minutiMancanti,90);
  assert.doesNotMatch(JSON.stringify(prova()),/Privato|Fisica II/);
});
test("Appelli ambigui e sessioni da mantenere", () => {
  const d=agenda();
  d.propri.push(studio(14,"09:00","10:00"));
  assert.equal(anticipoAppello(d,richiesta).invariate,1);
  d.uni.exams.push({ subject:"Fisica", date:data(27) });
  assert.deepEqual(anticipoAppello(d,richiesta).date,[data(24),data(27)]);
  assert.equal(anticipoAppello(d,{...richiesta,dataOriginale:data(24)}).nuova,data(21));
  d.uni.exams=[];
  assert.ok(anticipoAppello(d,richiesta).chiarimento);
});

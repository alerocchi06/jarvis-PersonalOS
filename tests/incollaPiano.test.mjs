import test from "node:test";
import assert from "node:assert/strict";
import { leggiPianoScritto } from "../lib/pianoScritto.js";
import { applicaOperazione, importaPiano } from "../lib/pianoStudioModifica.js";

const a = "2026-12-19", b = "2027-01-03";
const p = { da: "2026-12-17", a: "2027-01-10", materie: ["Analisi1","Analisi2","Fisica"].map(nome => ({ nome, unita: 5, giorni: [0,1,2,3,4] })),
  manuali: { [a]: [{materia:"Fisica",testo:"A"}], [b]: [{materia:"Fisica",testo:"B"}] },
  fatti:{altro:["manuale|Fisica|"+a+"|A","manuale|Fisica|"+b+"|B"]}, orari:{[a]:{},[b]:{}} };
const ctx = { oggi:p.da, da:p.da, fine:p.a, esami:{} };
const leggi = t => leggiPianoScritto(t,p);
const v = {a,materia:"Analisi2",testo:"integrali"};
const prova = (modo,voci=[v],base=p) => importaPiano(base,{modo,voci},ctx);

test("date italiane, ISO, grassetto, elenchi e cambio anno",()=>{
  const r=leggi("### **Sabato 19 dicembre 2026**\n- **Analisi 2:** integrali\n2027-01-03 Fisica: onde\n3 gen Fisica: luce");
  assert.deepEqual(r.voci.map(x=>x.a),[a,b,b]);
  assert.equal(r.voci[0].materia,"Analisi2");
  assert.deepEqual(r.scartate,[]);
});
test("né numeri inventati né abbreviazioni ambigue",()=>{
  for(const m of ["Analisi","Analisi 3","A","Fisica nucleare"]) assert.equal(leggi("19/12 "+m+": X").voci.length,0);
});
test("intestazioni sconosciute non ereditano il giorno precedente",()=>{
  for(const d of ["31/02","2026-13-03","domani","19/12/2","32 dicembre"]) assert.equal(leggi("19/12 Fisica: A\n"+d+"\nFisica: B").voci.length,1);
});
test("aggiunge senza troncare, anche con testo lungo",()=>{
  const testo="parte ".repeat(100)+"fine";
  const r=prova("aggiungi",[{...v,testo}]);
  assert.equal(r.plan.manuali[a][1].testo,testo);
  assert.equal(p.manuali[a].length,1);
});
test("sostituzione mirata conserva gli altri giorni e le loro spunte",()=>{
  const r=prova("giorni");
  assert.deepEqual(r.plan.manuali[b],p.manuali[b]);
  assert.deepEqual(r.plan.fatti.altro,[p.fatti.altro[1]]);
  assert.deepEqual(Object.keys(r.plan.orari),[b]);
  assert.equal(r.rimosse.length,1);
});
test("sostituzione completa conserva le impostazioni",()=>{
  const r=prova("tutto");
  assert.equal(r.rimosse.length,2);
  assert.deepEqual(Object.keys(r.plan.manuali),[a]);
  assert.deepEqual(r.plan.materie,p.materie);
});
test("nessuna scrittura parziale con duplicati, date errate o importazione vuota",()=>{
  for(const righe of [[v,v],[v,{...v,a:"2027-02-01"}],[],[v,{...v,materia:"X"}]]) assert.equal(prova("tutto",righe).plan,undefined);
});
test("su automatico aggiungere mantiene le attività già previste",()=>{
  const base={...p,manuali:null};
  const r=prova("aggiungi",[v],base);
  assert.ok(Object.values(r.plan.manuali).flat().length>1);
  assert.equal(base.manuali,null);
});
test("una bozza di sostituzione non si applica al piano cambiato",()=>{
  const r=prova("tutto");
  assert.ok(applicaOperazione({...p,manuali:null},r.op,ctx).errore);
  assert.deepEqual(applicaOperazione(p,r.op,ctx).plan,r.plan);
});
test("una data vuota in mezzo o in fondo al piano blocca la conferma",()=>{
  assert.deepEqual(leggi("18/12\n19/12 Fisica: prova\n20/12").scartate,["18/12","20/12"]);
});
test("testo lungo con esponenti e formule conserva i caratteri",()=>{
  assert.equal(leggi("19/12 Fisica: calcolare x**2 + y**3").voci[0].testo,"calcolare x**2 + y**3");
});

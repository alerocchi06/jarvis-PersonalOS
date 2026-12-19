import { test } from "node:test";
import assert from "node:assert/strict";
import { apriTurno, leggiTurno } from "../lib/turnoMac.js";

function prova(attesa=20000) {
  const eventi = new EventTarget(), log = [];
  const turno = apriTurno({id:"a", attesa, eventi, ponte:{postMessage:m=>log.push(m.azione)},
    interrompi:()=>log.push("interrotto"), chiudi:e=>log.push(e)});
  const manda=(tipo,frase,id="a")=>eventi.dispatchEvent(new CustomEvent("jarvis:turno-"+tipo,{detail:{id,frase}}));
  return {turno,log,manda};
}

test("Cambio di argomento libero, senza ripetere il nome",()=>{
  const {turno,log,manda}=prova();
  turno.ascolta();
  manda("frase","Parliamo della Luna");
  manda("frase","Duplicata");
  assert.deepEqual(log,["dialogo","ascolta","interrotto","fine",{tipo:"dialogo",testo:"Parliamo della Luna"}]);
});
test("Interruzione durante la voce e scarto degli eventi vecchi",()=>{
  const {turno,log,manda}=prova();
  turno.lettura("Buongiorno");
  manda("inizio","","vecchio");
  manda("inizio");
  turno.lettura("Da ignorare");
  manda("frase","Aspetta, parliamo di cinema");
  assert.deepEqual(log,["dialogo","lettura","interrotto","fine",{tipo:"dialogo",testo:"parliamo di cinema"}]);
});
test("Aspetta interrompe e lascia aperto il dialogo, stop lo chiude",()=>{
  const {log,manda}=prova();
  manda("frase","Aspetta!");
  assert.equal(log.at(-1),"ascolta");
  manda("frase","Stop.");
  assert.equal(log.at(-1).tipo,"fine");
  assert.equal(leggiTurno("Jarvis, smetti di ascoltare").tipo,"pausa");
  assert.equal(leggiTurno("Compra del latte").tipo,"dialogo");
});
test("Il silenzio chiude il turno e gli eventi tardivi sono scartati",async()=>{
  const {turno,log,manda}=prova(10);
  turno.ascolta();
  await new Promise(r=>setTimeout(r,25));
  manda("frase","troppo tardi");
  assert.deepEqual(log,["dialogo","ascolta","fine",{tipo:"fine"}]);
});

test("Aspetta e correzione in due segmenti mantengono lo stesso turno",()=>{
  const {turno,log,manda}=prova();
  turno.lettura("Una storia sul mare");
  manda("inizio");
  manda("frase","Aspetta");
  manda("frase","Ambientala in montagna");
  assert.deepEqual(log.at(-1),{tipo:"dialogo",testo:"Ambientala in montagna"});
});

import { seguitoVoce, contestoVoce } from "../lib/turnoMac.js";
test("Corregge la dettatura solo nel seguito della storia",()=>{
  for (const frase of ["Aspetta, ambientale in montagna","Aspetta. Ambiente in montagna","Ambienta la in montagna"]) {
    const {testo} = leggiTurno(frase);
    assert.equal(seguitoVoce(testo,"Raccontami una storia sul mare"),"ambientala in montagna");
    assert.equal(seguitoVoce(testo,"Parliamo di ecologia"),testo);
  }
  assert.equal(seguitoVoce("Impatto ambientale in città","Inventami una fiaba"),"Impatto ambientale in città");
});
test("Conserva la coda della lettura anche dopo più interruzioni",()=>{
  let h=[];
  for(let i=0;i<8;i++) h=contestoVoce(h,"domanda "+i,"x".repeat(900)+" finale","generale");
  assert.equal(h.length,6);
  assert.equal(h[0].q,"domanda 2");
  assert.equal(h.at(-1).a.length,700);
  assert.ok(h.at(-1).a.endsWith(" finale"));
  assert.equal(contestoVoce(h,"domanda","",null),h);
});

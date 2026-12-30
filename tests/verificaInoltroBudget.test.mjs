import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";

const simulazione = globalThis.provaInoltro = {};
const moduli = {
  "next/server": "export const NextResponse=Response",
  "@/lib/telegram": "export async function sendMessage(){return globalThis.provaInoltro.telegram}",
  "@/lib/whatsapp": "export async function inviaNotificaWhatsApp(){return {ok:globalThis.provaInoltro.whatsapp}}",
  "@/lib/whatsappNotifica": "export const puoInviareWhatsAppNotifica=()=>globalThis.provaInoltro.configurato",
  "@/lib/store": `
    export const readProfile=async ({light}={}) => light ? {} : {
      expenseBudgets: {"🛒 Spesa":30,"🚗 Trasporti":10},
      expenseRules: [{chiave:"bottega",categoria:"🛒 Spesa",n:1}]
    };
    export const readExpensesSince=async ()=>globalThis.provaInoltro.spese;
  `,
  "@/lib/date": 'export {inizioGiorno} from "' + new URL("../lib/date.js", import.meta.url) + '"; export const getTodayKey=()=>"2026-07-14"',
  "@/lib/calendar": "export const getCalendarEvents=async()=>({events:[]})",
};
const hooks = registerHooks({ resolve(s,c,next) {
  if (Object.hasOwn(moduli,s)) return {shortCircuit:true,url:"data:text/javascript,"+encodeURIComponent(moduli[s])};
  return next(s,c);
}});
const { POST } = await import("../app/api/inoltra/route.js");
const { provaRispostaDiretta } = await import("../lib/rispostaDirettaServer.js");
hooks.deregister();

process.env.TELEGRAM_BOT_TOKEN="simulato";
process.env.TELEGRAM_USER_ID="simulato";
test.beforeEach(()=>Object.assign(simulazione,{configurato:true,whatsapp:false,telegram:null,spese:[]}));
const invia = canale => POST({json:async()=>({canale,testo:"prova"})});

test("WhatsApp rifiuta, nessun falso successo",async()=>{
  simulazione.telegram=123;
  const r=await invia("whatsapp");
  assert.equal(r.status,502);
  assert.match((await r.json()).error,/invio/i);
});
test("WhatsApp conferma, il canale è WhatsApp",async()=>{
  simulazione.whatsapp=true;
  assert.deepEqual((await (await invia("auto")).json()).canali,["whatsapp"]);
});
test("in automatico il ripiego confermato è Telegram",async()=>{
  simulazione.telegram=123;
  assert.deepEqual((await (await invia("auto")).json()).canali,["telegram"]);
});
test("due rifiuti e canale assente danno errori diversi",async()=>{
  assert.equal((await invia("auto")).status,502);
  simulazione.configurato=false;
  assert.equal((await invia("whatsapp")).status,503);
});
test("il riepilogo usa le categorie della scheda e le correzioni dell’utente",async()=>{
  simulazione.spese=["bottega","treno"].map(description=>({description,amount:20,createdAt:"2026-07-03T08:00:00Z"}));
  const {testo}=await provaRispostaDiretta("/spese");
  assert.match(testo,/Spesa:.*budget.*30/);
  assert.match(testo,/Trasporti:.*budget.*10.*⚠/);
});
test("il limite di una categoria oltre la quinta resta visibile",async()=>{
  simulazione.spese=["pizza","casa","farmacia","abbonamento","scarpe","treno"].map((description,i)=>({description,amount:100-i,createdAt:"2026-07-02T08:00:00Z"}));
  assert.match((await provaRispostaDiretta("/spese")).testo,/Trasporti:.*budget/);
});
test("il riquadro degli interessi ha una prima intestazione apribile",()=>{
  const jsx=readFileSync(new URL("../components/SettingsProfilo.js",import.meta.url),"utf8");
  assert.match(jsx,/<div className="card c6"[^>]*>\s*<div className="card-head">\s*<h3 className="card-title"[^>]*>Università e interessi/);
});

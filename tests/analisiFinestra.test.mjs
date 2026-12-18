import test from "node:test";
import assert from "node:assert/strict";
import { analisiFinestra } from "../lib/analisiFinestra.js";
const origine = "https://example.org";
function richiesta(origin = origine, ok = "confirmed", bytes = [255,216,255,1]) {
  const body = new FormData();
  body.append("immagine",new Blob([Uint8Array.from(bytes)]),"f.jpg");
  body.append("domanda","Leggi");
  return new Request(origine+"/api/schermo",{method:"POST",body,headers:{origin,"x-jarvis-preview":ok}});
}
test("Freefall rifiuta origine diversa, conferma assente e formato errato prima del modello",async()=>{
  for (const [req,status] of [[richiesta("https://example.com"),403],[richiesta(origine,""),403],[richiesta(origine,"confirmed",[1]),415]]) {
    assert.equal((await analisiFinestra(req,assert.fail)).status,status);
  }
});
test("Freefall restituisce solo testo senza cache",async()=>{
  const r=await analisiFinestra(richiesta(),async d=>{assert.equal(d.domanda,"Leggi");return "<b>123</b>";});
  assert.equal(await r.text(),"<b>123</b>");
  assert.match(r.headers.get("content-type"),/^text\/plain/);
  assert.equal(r.headers.get("cache-control"),"no-store");
  assert.equal((await analisiFinestra(richiesta(),async()=>null)).status,503);
});

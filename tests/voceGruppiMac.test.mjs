import test from "node:test";
import assert from "node:assert/strict";
import {createSpeechStream,stopSpeaking} from "../lib/speech.js";

test("Mac avvia la prima frase e raggruppa il seguito senza perdere parole", async t => {
  const richieste = [];
  globalThis.window = Object.assign(new EventTarget(),{webkit:{messageHandlers:{voceMac:{
    postMessage(testo){ richieste.push(testo); return "YQ=="; }
  }}}});
  globalThis.Audio = class {
    pause(){}
    async play(){ this.onplaying(); this.onended(); }
  };
  t.after(()=>{delete globalThis.window; delete globalThis.Audio;});
  let fine;
  const completato = new Promise(resolve=>{fine=resolve;});
  const voce = createSpeechStream({onEnd:fine});
  voce.push("Partiamo per una gita sul mare. ");
  assert.equal(richieste.length,1);
  voce.push("Il cielo si riempie di stelle. ");
  voce.push("La barca rientra lentamente. ");
  voce.push("Fine.");
  voce.finish();
  await completato;
  assert.equal(richieste.length,2);
  assert.match(richieste[1],/stelle.*barca.*Fine/s);
  // Interrompi durante la preparazione, con un secondo gruppo già in coda.
  const revoche = t.mock.method(URL, "revokeObjectURL");
  const seconda = createSpeechStream({onEnd:()=>assert.fail("turno interrotto riaperto")});
  seconda.push("Il racconto riparte dal mare. ");
  seconda.push("La barca arriva al porto.");
  seconda.finish();
  stopSpeaking();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(revoche.mock.callCount(),2);
  assert.notEqual(revoche.mock.calls[0].arguments[0],revoche.mock.calls[1].arguments[0]);
});

test("stopSpeaking segnala __ferma__ al Mac e un turno interrotto non ripiega mai su /api/voce", async t => {
  const messaggi = [];
  let rifiutaPendente;
  let chiamateFetch = 0;
  const fetchOriginale = globalThis.fetch;
  globalThis.fetch = async () => { chiamateFetch += 1; throw new Error("non deve chiamare cloud"); };
  globalThis.window = Object.assign(new EventTarget(), {
    webkit: {
      messageHandlers: {
        voceMac: {
          postMessage(testo) {
            messaggi.push(testo);
            if (testo === "__ferma__") return Promise.resolve(null);
            return new Promise((_, reject) => { rifiutaPendente = reject; });
          }
        }
      }
    }
  });
  globalThis.Audio = class {
    pause() {}
    async play() {}
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.Audio;
    globalThis.fetch = fetchOriginale;
  });

  const voce = createSpeechStream({ onEnd: () => assert.fail("turno interrotto non deve chiudere onEnd") });
  voce.push("Prima frase lunga in montagna. ");
  assert.equal(messaggi.length, 1);
  stopSpeaking();
  assert.equal(messaggi.at(-1), "__ferma__");
  rifiutaPendente(new Error("annullata"));
  await new Promise(r => setTimeout(r, 15));
  assert.equal(chiamateFetch, 0);
});

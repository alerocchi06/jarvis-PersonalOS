import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classificaComandoVoce,
  creaCodaTestoVoce,
  collegaVoceMacV2,
} from "../lib/voceMacV2.js";

test("classificaComandoVoce riconosce pausa, stop/fermati, attendi e domande pulite", () => {
  assert.deepEqual(classificaComandoVoce("Jarvis, smetti di ascoltare."), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("Jarvis puoi smettere di ascoltare?"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("Per favore spegni il microfono"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("vai in pausa"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("metti in pausa"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("fermati e spegni il microfono"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("fermati e spegni anche il microfono per favore"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("puoi spegnere il tuo microfono grazie"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("stop, smetti di ascoltare"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("basta e vai in pausa"), { tipo: "pausa" });
  assert.deepEqual(classificaComandoVoce("fermati e dimmi che impegni ho domani"), {
    tipo: "domanda",
    testo: "dimmi che impegni ho domani",
  });
  assert.deepEqual(classificaComandoVoce("che ore sono e poi spegni il microfono"), {
    tipo: "domanda",
    testo: "che ore sono",
    pausaDopo: true,
  });
  assert.deepEqual(classificaComandoVoce("che ore sono e spegni anche il microfono grazie"), {
    tipo: "domanda",
    testo: "che ore sono",
    pausaDopo: true,
  });
  assert.deepEqual(classificaComandoVoce("fermati!"), { tipo: "fine" });
  assert.deepEqual(classificaComandoVoce("basta"), { tipo: "fine" });
  assert.deepEqual(classificaComandoVoce("stop."), { tipo: "fine" });
  assert.deepEqual(classificaComandoVoce("zitto"), { tipo: "fine" });
  assert.deepEqual(classificaComandoVoce("aspetta"), { tipo: "attendi" });
  assert.deepEqual(classificaComandoVoce("un attimo..."), { tipo: "attendi" });
  assert.deepEqual(classificaComandoVoce(""), { tipo: "attendi" });

  assert.deepEqual(classificaComandoVoce("Aspetta, che ore sono a Tokyo?"), {
    tipo: "domanda",
    testo: "che ore sono a Tokyo",
  });
  assert.deepEqual(
    classificaComandoVoce("Ambientale al mare", "Raccontami una storia in montagna"),
    { tipo: "domanda", testo: "ambientala al mare" }
  );
});

test("creaCodaTestoVoce invia subito prima e seconda frase (zero pausa), raggruppa le successive e scarta le fonti", () => {
  const inviati = [];
  const coda = creaCodaTestoVoce({ inviaPezzo: (t) => inviati.push(t) });

  coda.push("C'era una volta un gatto in montagna. ");
  assert.equal(inviati.length, 1);
  assert.match(inviati[0], /gatto in montagna/i);

  // Seconda frase parte subito appena supera ~36 caratteri (riempie Kokoro prima che finisca la prima!)
  coda.push("Camminava piano tra i pini alti del bosco. ");
  assert.equal(inviati.length, 2);
  assert.match(inviati[1], /pini alti/i);

  // Frasi successive corte vengono raggruppate fino a minGruppo (95) o finish
  coda.push("Poi vide un lago blu. ");
  assert.equal(inviati.length, 2);

  coda.push("Spesa: 12€.\n\nPagine trovate:\n- https://example.com");
  coda.push(" testo dopo fonti da ignorare");
  coda.finish();

  assert.equal(inviati.length, 3);
  assert.match(inviati[2], /dodici euro/i);
  assert.doesNotMatch(inviati[2], /Pagine trovate|example\.com|ignorare/i);
});

test("creaCodaTestoVoce mantiene ogni singola frase intera senza tagli a metà ma evita blocchi giganti", () => {
  const inviati = [];
  const coda = creaCodaTestoVoce({ inviaPezzo: (t) => inviati.push(t) });
  const fraseLunga1 = "In un piccolo villaggio arroccato sulle montagne innevate, viveva un vecchio orologiaio che passava le giornate a riparare vecchi pendoli dimenticati da tutti.";
  const storiaUnica = [
    fraseLunga1,
    "Ogni mattina apriva le persiane di legno scuro verso la valle.",
    "Un giorno trovò davanti alla porta un piccolo gufo con un'ala ferita.",
    "Lo curò con pazienza usando stoffa morbida e pane caldo.",
    "Quando guarì il gufo tornò ogni sera sul davanzale a fargli compagnia.",
    "Da quel momento la bottega non fu mai più silenziosa.",
  ].join(" ");

  coda.push(storiaUnica);
  coda.finish();

  // Prima frase (161 car.) NON deve mai essere tagliata a metà!
  assert.equal(inviati[0], fraseLunga1);
  // Seconda frase parte da sola (niente attesa dopo il primo punto)
  assert.match(inviati[1], /^Ogni mattina apriva.*valle\.$/);
  // Dalla terza in poi raggruppa frasi intere senza superare il tetto snello
  assert.ok(inviati.length >= 4, `attesi almeno 4 blocchi puliti, ottenuti ${inviati.length}`);
  for (const p of inviati) {
    assert.match(p, /[.!?]$/, `ogni blocco deve chiudersi a un segno di punteggiatura: "${p}"`);
    assert.ok(p.length <= 360, `blocco troppo lungo (${p.length} car.)`);
  }
});

test("creaCodaTestoVoce.cancel scarta subito il buffer senza inviare nulla dopo l'interruzione", () => {
  const inviati = [];
  const coda = creaCodaTestoVoce({ inviaPezzo: (t) => inviati.push(t) });
  coda.push("Frase incompleta senza punto");
  coda.cancel();
  coda.push("Altro testo tardivo. ");
  coda.finish();
  assert.deepEqual(inviati, []);
});

test("collegaVoceMacV2 gestisce eventi Mac→Web e comandi Web→Mac su un solo canale pulito", () => {
  const eventi = new EventTarget();
  const inviatiAlMac = [];
  const ponte = { postMessage: (m) => inviatiAlMac.push(m) };
  const ricevuti = [];

  const ctrl = collegaVoceMacV2({
    ponte,
    eventi,
    onDomanda: (d) => ricevuti.push(["domanda", d]),
    onFerma: (d) => ricevuti.push(["ferma", d]),
    onStato: (d) => ricevuti.push(["stato", d]),
    onParlato: (d) => ricevuti.push(["parlato", d]),
  });

  assert.deepEqual(inviatiAlMac[0], { azione: "pronto" });

  eventi.dispatchEvent(new CustomEvent("jarvis:voce-v2", { detail: { tipo: "stato", stato: "attesa" } }));
  eventi.dispatchEvent(new CustomEvent("jarvis:voce-v2", { detail: { tipo: "domanda", turnoId: "t1", testo: "Che ore sono?", continua: false } }));
  eventi.dispatchEvent(new CustomEvent("jarvis:voce-v2", { detail: { tipo: "parlato", turnoId: "t1", testo: "Sono le cinque." } }));
  eventi.dispatchEvent(new CustomEvent("jarvis:voce-v2", { detail: { tipo: "ferma", turnoId: "t1" } }));
  // Evento malformato ignorato senza crash
  eventi.dispatchEvent(new CustomEvent("jarvis:voce-v2", { detail: null }));

  assert.deepEqual(ricevuti, [
    ["stato", { tipo: "stato", stato: "attesa" }],
    ["domanda", { tipo: "domanda", turnoId: "t1", testo: "Che ore sono?", continua: false }],
    ["parlato", { tipo: "parlato", turnoId: "t1", testo: "Sono le cinque." }],
    ["ferma", { tipo: "ferma", turnoId: "t1" }],
  ]);

  ctrl.inviaFrase("t1", "Ciao!");
  ctrl.fineRisposta("t1");
  ctrl.riprova();
  ctrl.schermo();
  ctrl.permessi();
  ctrl.scollega();
  assert.deepEqual(inviatiAlMac.slice(1), [
    { azione: "parla", turnoId: "t1", testo: "Ciao!" },
    { azione: "fine_risposta", turnoId: "t1" },
    { azione: "riprova" },
    { azione: "schermo" },
    { azione: "permessi" },
    { azione: "ferma" },
  ]);

  // Dopo scollega non riceve più eventi
  eventi.dispatchEvent(new CustomEvent("jarvis:voce-v2", { detail: { tipo: "ferma", turnoId: "t2" } }));
  assert.equal(ricevuti.length, 4);
});

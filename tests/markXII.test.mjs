import { test } from "node:test";
import assert from "node:assert/strict";
import { applicaSeguitoMultiAzione } from "../lib/dialogoMultiAzione.js";
import { creaEsecutoreAzioniBarra } from "../lib/captureAzioni.js";
import { instradaTurnoVoce } from "../lib/captureVoceGestore.js";

test("Mark XII: 'Sposta Fisica a domani e ricordami di stampare gli appunti' -> 'Solo la seconda alle nove' cambia UNA sola attività", async () => {
  const fragments = [
    "Sposta Fisica a domani",
    "ricordami di stampare gli appunti",
  ];
  const r = instradaTurnoVoce({
    testo: "Solo la seconda alle nove",
    multiFragments: fragments,
  });
  assert.equal(r.azione, "multi-esegui");
  assert.equal(r.tipoSeguito, "parziale");
  assert.deepEqual(r.indici, [1]);
  assert.deepEqual(r.fragments, ["ricordami di stampare gli appunti alle nove"]);

  const salvate = [];
  const esecutore = creaEsecutoreAzioniBarra();
  const esito = await esecutore.eseguiCattureInFila({
    fragments: r.fragments,
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body);
      salvate.push(body.text);
      return { ok: true, json: async () => ({ ok: true }) };
    },
  });
  assert.equal(esito.saltata, false);
  assert.equal(esito.count, 1);
  assert.deepEqual(salvate, ["ricordami di stampare gli appunti alle nove"]);
});

test("Mark XII: selezioni parziali varie (solo la prima, togli la prima, prima e terza, ultima)", () => {
  const f = ["Sposta Fisica", "Stampa appunti", "Compra caffè"];

  const prima = applicaSeguitoMultiAzione(f, "Solo la prima domani");
  assert.equal(prima.tipo, "parziale");
  assert.deepEqual(prima.fragments, ["Sposta Fisica domani"]);

  const escludi = applicaSeguitoMultiAzione(f, "togli la prima");
  assert.equal(escludi.tipo, "parziale");
  assert.deepEqual(escludi.fragments, ["Stampa appunti", "Compra caffè"]);

  const coppia = applicaSeguitoMultiAzione(f, "solo la prima e la terza");
  assert.equal(coppia.tipo, "parziale");
  assert.deepEqual(coppia.fragments, ["Sposta Fisica", "Compra caffè"]);

  const ultima = applicaSeguitoMultiAzione(f, "solo l'ultima alle 18");
  assert.equal(ultima.tipo, "parziale");
  assert.deepEqual(ultima.fragments, ["Compra caffè alle 18"]);
});

test("Mark XII: interruzione, cambio argomento e pausa rispettati senza eseguire azioni in sospeso", () => {
  const fragments = ["Sposta Fisica a domani", "ricordami di stampare gli appunti"];

  // Pausa: spegne microfono e chiude i sospesi senza eseguire nulla
  const pausa = instradaTurnoVoce({
    testo: "fermati e spegni il microfono",
    multiFragments: fragments,
  });
  assert.equal(pausa.azione, "pausa");
  assert.equal(pausa.chiudiSospesi, true);

  // Stop / interruzione: ferma subito senza eseguire nulla
  const stop = instradaTurnoVoce({
    testo: "fermati",
    multiFragments: fragments,
  });
  assert.equal(stop.azione, "fine");

  // Cambio argomento: annulla la multi-azione in sospeso e fa passare la nuova domanda
  const cambio = instradaTurnoVoce({
    testo: "che tempo fa domani a Milano?",
    multiFragments: fragments,
  });
  assert.equal(cambio.azione, "domanda");
  assert.equal(cambio.chiudiSospesi, true);
  assert.equal(cambio.frase, "che tempo fa domani a Milano");
});

test("Mark XII: rete assente (offline) segnala errore pulito, non perde i frammenti e consente riprova", async () => {
  const esecutore = creaEsecutoreAzioniBarra();
  let reteAttiva = false;
  const salvate = [];
  const fetchSim = async (_url, init) => {
    if (!reteAttiva) throw new Error("NetworkError");
    salvate.push(JSON.parse(init.body).text);
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const r1 = await esecutore.eseguiCattureInFila({
    fragments: ["ricordami di stampare gli appunti alle nove"],
    fetchImpl: fetchSim,
  });
  assert.equal(r1.saltata, false);
  assert.equal(r1.offline, true);
  assert.equal(r1.count, 0);
  assert.deepEqual(r1.falliti, ["ricordami di stampare gli appunti alle nove"]);

  // Torna la rete: la riprova NON viene bloccata come duplicata perché il primo giro è fallito!
  reteAttiva = true;
  const r2 = await esecutore.eseguiCattureInFila({
    fragments: r1.falliti,
    fetchImpl: fetchSim,
  });
  assert.equal(r2.saltata, false);
  assert.equal(r2.offline, false);
  assert.equal(r2.count, 1);
  assert.deepEqual(salvate, ["ricordami di stampare gli appunti alle nove"]);
});

test("Mark XII chiusura: 10 sequenze ripetute due volte producono esattamente 10 esecuzioni e 0 azioni duplicate", async () => {
  const esecutore = creaEsecutoreAzioniBarra({ finestraDuplicatiMs: 30000 });
  const salvate = [];
  const fakeFetch = async (_url, init) => {
    salvate.push(JSON.parse(init.body).text);
    return { ok: true, json: async () => ({ ok: true }) };
  };

  const sequenze = Array.from({ length: 10 }, (_, i) => [
    `Sposta materia ${i + 1} a domani`,
    `ricordami di stampare gli appunti ${i + 1}`,
  ]);

  let eseguite = 0;
  let saltate = 0;
  for (let i = 0; i < sequenze.length; i++) {
    const seq = sequenze[i];
    const selezionato = applicaSeguitoMultiAzione(seq, "Solo la seconda alle nove");
    assert.equal(selezionato.tipo, "parziale");
    assert.equal(selezionato.fragments.length, 1);

    // 1° passaggio: esegue
    const primo = await esecutore.eseguiCattureInFila({
      fragments: selezionato.fragments,
      fetchImpl: fakeFetch,
      now: 1_700_000_000_000 + i * 500,
    });
    assert.equal(primo.saltata, false);
    assert.equal(primo.count, 1);
    eseguite += 1;

    // 2° passaggio (ripetizione ravvicinata / doppio clic / eco): saltata, 0 duplicati!
    const secondo = await esecutore.eseguiCattureInFila({
      fragments: selezionato.fragments,
      fetchImpl: fakeFetch,
      now: 1_700_000_000_000 + i * 500 + 250,
    });
    assert.equal(secondo.saltata, true);
    assert.equal(secondo.motivo, "duplicata");
    saltate += 1;
  }

  assert.equal(eseguite, 10);
  assert.equal(saltate, 10);
  assert.equal(salvate.length, 10);
  assert.equal(new Set(salvate).size, 10);
});

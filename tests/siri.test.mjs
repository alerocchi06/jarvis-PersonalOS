import { test } from "node:test";
import assert from "node:assert/strict";
import { sembraDomandaParlata, sembraCatturaParlata, chiedeLaSettimana, perLaVoce, confermaParlata, frasiDalloScreenshot, eDomandaSuScreenshot } from "../lib/siri.js";

test("le domande dettate senza punto di domanda si riconoscono, le cose da segnare no", () => {
  for (const f of ["a che ora ho lezione domani", "cosa ho oggi pomeriggio", "dimmi i task di oggi", "quanto ho speso questa settimana", "Jarvis, che impegni ho stasera", "ci sono esami a gennaio", "sono libero venerdì sera", "com è andata la settimana", "com'è il meteo domani", "c'è lezione domani"]) {
    assert.ok(sembraDomandaParlata(f), f);
  }
  for (const f of ["ho speso 8 euro di kebab", "domani alle 15 dentista", "ricordami di chiamare Marco", "devo comprare il latte", "Marco mi deve 10 euro", "cena da Gino venerdì", "celiaco: niente glutine", ""]) {
    assert.ok(!sembraDomandaParlata(f), f);
  }
});

test("la settimana si chiede a parole", () => {
  assert.ok(chiedeLaSettimana("com'è andata la settimana"));
  assert.ok(chiedeLaSettimana("raccontami la settimana"));
  assert.ok(chiedeLaSettimana("come è andata la settimana"));
  assert.ok(!chiedeLaSettimana("la settimana prossima ho l'esame"));
});

test("il testo per la voce perde i segni dello schermo e resta corto", () => {
  assert.equal(perLaVoce("**Oggi** hai:\n- Analisi alle 10\n- 📚 Fisica alle 14\n[mappa](https://x.y)"), "Oggi hai: Analisi alle 10. Fisica alle 14. mappa");
  const lungo = "Prima frase abbastanza lunga da contare. ".repeat(20);
  const v = perLaVoce(lungo, 200);
  assert.ok(v.length <= 200 && v.endsWith("."), v);
  assert.ok(perLaVoce("parola ".repeat(100), 50).endsWith("…"));
});

test("la conferma dice dove è finito e, per un appuntamento, quando", () => {
  assert.equal(confermaParlata({ destinazione: "finanze", titolo: "Kebab" }), "Segnato nei soldi: Kebab.");
  assert.match(confermaParlata({ destinazione: "calendario", titolo: "Dentista", dataOra: "2026-12-07T14:00:00Z" }), /^Segnato in calendario: Dentista, lunedì 7 dicembre.*15:00\.$/);
  assert.match(confermaParlata({ destinazione: "email", trovato: true }), /dall'app o da Telegram/);
  assert.match(confermaParlata({ azione: "elimina", trovato: true, titolo: "Palestra" }), /Ho tolto «Palestra»/);
  assert.match(confermaParlata(null), /riprova/);
});

test("lo screenshot: al massimo 3 frasi vere, gli scontrini restano all'app", () => {
  assert.deepEqual(frasiDalloScreenshot({ tipo: "scontrino", frasi: ["speso 12 euro"] }), { tipo: "scontrino", frasi: [] });
  assert.deepEqual(frasiDalloScreenshot({ tipo: "cattura", frasi: ["esame di Fisica il 12 gennaio alle 9", 3, "  ", "a", "b1", "c2 ok", "d3 ok"] }).frasi, ["esame di Fisica il 12 gennaio alle 9", "c2 ok", "d3 ok"]);
  assert.deepEqual(frasiDalloScreenshot(null), { tipo: "niente", frasi: [] });
  assert.deepEqual(frasiDalloScreenshot({ frasi: [] }), { tipo: "niente", frasi: [] });
});

test("sembraCatturaParlata: in mani libere si salva solo su comandi chiari, mai frasi di dialogo trascritte male", () => {
  for (const f of ["parla mi della mia giornata", "approfondisci", "nei video", "non ho capito", "spiega mi meglio", "a che ora ho lezione alle 15", "secondo te conviene"]) {
    assert.equal(sembraCatturaParlata(f), false, f);
  }
  for (const f of ["ho speso 8 euro di kebab", "domani alle 15 dentista", "ricordami di chiamare Marco", "devo comprare il latte", "Marco mi deve 10 euro", "segna visita oculistica", "ho mangiato pasta al pesto", "peso 78 chili"]) {
    assert.equal(sembraCatturaParlata(f), true, f);
  }
  assert.equal(sembraDomandaParlata("parla mi della mia giornata"), true);
});

test("eDomandaSuScreenshot: distingue 'chiedi sullo schermo' da 'cattura in calendario'", () => {
  assert.equal(eDomandaSuScreenshot("", ""), false);                          // screenshot nudo (Condividi iPhone) → cattura
  assert.equal(eDomandaSuScreenshot("cattura", "spiegami"), false);           // modo esplicito cattura vince
  assert.equal(eDomandaSuScreenshot("domanda", ""), true);                    // modo esplicito domanda vince
  assert.equal(eDomandaSuScreenshot("", "spiegami questo esercizio"), true);  // screenshot + domanda → risponde
  assert.equal(eDomandaSuScreenshot("", "segna questo in calendario"), false);// screenshot + "segna…" → cattura
});

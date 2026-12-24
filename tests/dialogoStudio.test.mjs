import test from "node:test";
import assert from "node:assert/strict";
import { sceltaStudio, materiaStudio } from "../lib/dialogoStudio.js";

test("Studio: selezione esplicita, giorno ambiguo, annullamento e risposte estranee", () => {
  const a = ["mercoledì", "giovedì"].map(giornoStudio => ({ giornoStudio, state: "pending" }));
  assert.deepEqual(sceltaStudio("Solo giovedi.", a), { conferma: 1 });
  assert.deepEqual(sceltaStudio("solo la prima", a), { conferma: 0 });
  assert.ok(sceltaStudio("solo giovedì", [a[1], a[1]]).avviso);
  assert.ok(sceltaStudio("solo venerdì", a).avviso);
  assert.equal(sceltaStudio("non salvare solo giovedì", a), null);
  assert.equal(sceltaStudio("solo giovedì", []), null);
  a[1].state = "ok";
  a[1].undo = {};
  assert.deepEqual(sceltaStudio("annulla", a), { annulla: 1 });
  assert.ok(sceltaStudio("solo giovedì", a).avviso);
});
test("Studio: non ignora richieste per altre date", () => {
  assert.equal(materiaStudio("Proponimi due sessioni di studio per Analisi 1 questa settimana"), "Analisi 1");
  assert.equal(materiaStudio("Trova 2 sessioni di Fisica domani"), null);
  assert.equal(materiaStudio("Trova due sessioni di studio"), null);
});

test("Appello: domanda della roadmap, vincoli e mappa temporanea", async () => {
  const { richiestaAnticipo, riepilogoAnticipo, nodiAppello } = await import("../lib/dialogoStudio.js");
  const { costruisciGrafoMemoria } = await import("../lib/grafoMemoria.js");
  const q = richiestaAnticipo("L’appello di Fisica è anticipato di tre giorni. Cosa devo cambiare se voglio tenere libera la domenica?");
  assert.deepEqual(q,{ materia:"Fisica", anticipoGiorni:3, domenicaLibera:true });
  assert.equal(richiestaAnticipo("Appello di Fisica anticipato di 3 giorni, anche domenica").domenicaLibera,false);
  assert.equal(richiestaAnticipo("Appello di Fisica anticipato di 3 giorni, solo di sera"),null);
  const p = { ...q, originale:"2026-12-24", nuova:"2026-12-21", minutiMancanti:90, senzaPosto:["mar 22 dic"], invariate:1, spostamenti:[{}] };
  assert.match(riepilogoAnticipo(p), /Mancano 90 minuti/);
  const note = nodiAppello(p,[{spostamento:true,state:"ok",testo:"Fisica · mer → ven"}]);
  const grafo = costruisciGrafoMemoria({note});
  assert.equal(grafo.nodi.length,3);
  assert.ok(grafo.nodi.every(n => n.source === "anteprima-studio" && n.area === "universita"));
  assert.match(note[1].text,/Spostata/);
  assert.ok(grafo.archi.some(a => a.tipo === "sinapsi"));
  assert.deepEqual(nodiAppello(null,[]),[]);
});

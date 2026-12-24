// Mark XV (Blocco E · E01–E06): lezioni verificabili, pagina PDF vs stampata, apparizioni multiple e revisioni slide.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estraiNumeroStampato,
  arricchisciPagineFonte,
  formattaFontePagina,
  indicizzaApparizioniVideo,
  creaSchedaVerificabile,
  verificaSchedaSuPagina,
  riallineaRevisione,
  proponiRipassoDaScheda,
  valutaCoperturaLezione,
} from "../lib/lezioniVerificabili.js";
import { conFonti } from "../lib/appunti.js";

test("E02: distingue pagina fisica PDF da pagina stampata e segnala le scansioni senza testo", () => {
  assert.equal(estraiNumeroStampato("Per piccole oscillazioni il periodo dipende dalla lunghezza. Pagina 3"), 3);
  assert.equal(estraiNumeroStampato("Meccanica razionale 7 / 20"), 7);
  assert.equal(estraiNumeroStampato("Testo senza numero di pagina"), null);

  const pagine = arricchisciPagineFonte([
    { pagina: 1, testo: "Copertina del corso di Fisica Generale I — Università di Milano" },
    { pagina: 2, testo: "Indice degli argomenti del primo semestre di fisica generale" },
    { pagina: 3, testo: "   " }, // scansione vuota
    { pagina: 5, testo: "Per piccole oscillazioni il periodo dipende dalla lunghezza. Pagina 3" },
  ], { documento: "fisica-demo.pdf", revisione: 1 });

  assert.equal(pagine[2].scansione, true);
  assert.equal(pagine[3].paginaPdf, 5);
  assert.equal(pagine[3].paginaStampata, 3);
  assert.equal(formattaFontePagina(pagine[3]), "fisica-demo.pdf · pagina PDF 5 (pagina stampata 3)");
  assert.match(conFonti([{ doc: "fisica-demo.pdf", pagina: 5, paginaStampata: 3, testo: "Periodo pendolo" }]), /p\.PDF 5 \(stampata 3\)/);
});

test("E01/E03: conserva intervalli distinti quando il docente torna alla pagina 3 e separa la lavagna", () => {
  const { perPagina, lavagna } = indicizzaApparizioniVideo([
    { paginaPdf: 1, inizio: 0, fine: 15 },
    { paginaPdf: 2, inizio: 15, fine: 40 },
    { paginaPdf: 3, inizio: 40, fine: 58 },
    { paginaPdf: 4, inizio: 58, fine: 91 },
    { paginaPdf: 3, inizio: 91, fine: 114 },
    { tipo: "lavagna", paginaPdf: null, inizio: 114, fine: 145 },
    { paginaPdf: 5, inizio: 145, fine: 180 },
  ]);

  assert.deepEqual(perPagina.get(3), [[40, 58], [91, 114]]);
  assert.deepEqual(lavagna, [[114, 145]]);
  assert.equal(perPagina.has(null), false);
});

test("E05/E06: schede verificabili senza minuti inventati e riallineamento dopo revisione slide", () => {
  const rev1 = arricchisciPagineFonte([
    { pagina: 1, testo: "Introduzione alla meccanica classica e cinematica del punto materiale." },
    { pagina: 2, testo: "Per piccole oscillazioni il periodo del pendolo dipende dalla lunghezza." },
    { pagina: 3, testo: "Definizione di energia cinetica: mezzo prodotto di massa per velocità al quadrato." },
    { pagina: 4, testo: "Citazione storica rimossa nella seconda edizione delle dispense." },
  ], { documento: "fisica-demo.pdf", revisione: 1 });

  const s1 = creaSchedaVerificabile({
    id: "s-pendolo",
    domanda: "Da cosa dipende il periodo del pendolo?",
    risposta: "Dalla lunghezza per piccole oscillazioni.",
    citazione: "Per piccole oscillazioni il periodo del pendolo dipende dalla lunghezza.",
    recordFonte: rev1[1],
    intervalliVisiviSecondi: [[40, 58], [91, 114]],
    confermaUtente: true,
  });
  const s2 = creaSchedaVerificabile({
    id: "s-rimossa",
    domanda: "Nota storica?",
    risposta: "Era nella prima edizione.",
    citazione: "Citazione storica rimossa nella seconda edizione delle dispense.",
    recordFonte: rev1[3],
    confermaUtente: true,
  });

  assert.equal(s1.intervalloParlatoSecondi, null, "non inventa minuti parlati se non forniti");
  assert.equal(verificaSchedaSuPagina(s1, rev1[1]), true);

  // Revisione 2: inserita una nuova pagina prima del pendolo (da p.2 passa a p.3) e rimossa la p.4
  const rev2 = arricchisciPagineFonte([
    { pagina: 1, testo: "Introduzione alla meccanica classica e cinematica del punto materiale." },
    { pagina: 2, testo: "Nuova pagina di esercizi preliminari aggiunta dal docente." },
    { pagina: 3, testo: "Per piccole oscillazioni il periodo del pendolo dipende dalla lunghezza." },
    { pagina: 4, testo: "Definizione di energia cinetica: mezzo prodotto di massa per velocità al quadrato." },
  ], { documento: "fisica-demo.pdf", revisione: 2 });

  const esito = riallineaRevisione([s1, s2], rev2, 2);
  assert.equal(esito.aggiornate.length, 1);
  assert.equal(esito.aggiornate[0].paginaPdf, 3);
  assert.equal(esito.aggiornate[0].spostata, true);
  assert.equal(esito.aggiornate[0].confermaUtente, true);
  assert.equal(esito.daRivedere.length, 1);
  assert.equal(esito.daRivedere[0].conservataPerConfermaUmana, true);
});

test("E07/E08: collegamento allo studio senza salvataggio automatico e valutazione su 10 schede con ritorno pagina 3", () => {
  const pagine = arricchisciPagineFonte(
    Array.from({ length: 10 }, (_, i) => ({
      pagina: i + 1,
      testo: `Contenuto della pagina ${i + 1} di Fisica Generale con definizione verificabile numero ${i + 1}.`,
    })),
    { documento: "fisica-10p.pdf", revisione: 1 }
  );

  const schede = pagine.map((p) =>
    creaSchedaVerificabile({
      id: `sc-${p.paginaPdf}`,
      domanda: `Domanda pagina ${p.paginaPdf}?`,
      risposta: `Risposta verificata pagina ${p.paginaPdf}.`,
      citazione: p.testo,
      recordFonte: p,
      intervalliVisiviSecondi: p.paginaPdf === 3 ? [[40, 58], [91, 114]] : [[p.paginaPdf * 10, p.paginaPdf * 10 + 8]],
      origine: "solo_testo",
    })
  );

  const proposta = proponiRipassoDaScheda({ scheda: schede[2], materia: "Fisica I", scadenza: "2027-01-19", minutiDisponibili: 45 });
  assert.equal(proposta.ok, true);
  assert.equal(proposta.salvatoInCalendario, false);
  assert.equal(proposta.richiedeConferma, true);
  assert.match(proposta.fonte, /pagina PDF 3/);

  const evalE08 = valutaCoperturaLezione({ schede, paginaRitorno: 3 });
  assert.equal(evalE08.schedeConFonteApribile, 10);
  assert.equal(evalE08.apparizioniPaginaRitorno, 2);
  assert.equal(evalE08.minutiInventati, 0);
  assert.equal(evalE08.superaObiettivoE08, true);
});

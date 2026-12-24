import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { pianoEsamiLocale } from "../mac-companion/pianoEsamiLocale.mjs";
import { memoriaEsami } from "../mac-companion/memoriaEsami.mjs";
import { sceltaStudio } from "../lib/dialogoStudio.js";
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

test("Studio: anteprima, conflitto sopraggiunto, doppio clic e annullamento mirato", async t => {
  t.mock.method(Date, "now", () => Date.parse("2026-12-17T08:00Z"));
  const prima = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "solo-per-test";
  const finto = `
    export const eventi = [{ id: "altro", start: "2026-12-17T17:00Z" }];
    export const letture = [];
    export const esterni = [];
    export const readAppointmentsLight = () => eventi;
    export const exams = [];
    export const readUniversitaCalendario = () => ({ exams });
    export function spostaSessioneStudio(prima, dopo) {
      const e = eventi.find(x => x.id === prima.id && x.start === prima.start);
      if (!e) return false;
      Object.assign(e, dopo);
      return true;
    }
    export function getCalendarEvents({ aggiorna }) {
      letture.push(aggiorna);
      return { events: aggiorna ? esterni : [] };
    }
    export const gara = { attiva: false };
    export const addAppointment = e => {
      if (gara.attiva) throw Object.assign(new Error("conflitto"), { code:"STUDIO_OCCUPATO" });
      eventi.push(e);
    };
    export function annullaSessioneStudio(e) {
      const i = eventi.findIndex(x => x.id === e.id && x.source === "studio-jarvis");
      return i >= 0 && eventi.splice(i, 1).length === 1;
    }
  `;
  const mock = "data:text/javascript," + encodeURIComponent(finto);
  const hooks = registerHooks({ resolve(s, c, next) {
    if (s === "@/lib/store" || s === "@/lib/calendar") return { url: mock, shortCircuit: true };
    if (s === "@/lib/app") return { url: "data:text/javascript,export const haFunzione=()=>true", shortCircuit: true };
    if (s.startsWith("@/lib/")) return next(new URL("../" + s.slice(2) + ".js", import.meta.url).href, c);
    return next(s, c);
  } });
  t.after(() => {
    hooks.deregister();
    if (prima === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prima;
  });
  const { POST } = await import("../app/api/jarvis/studio/route.js");
  const { eventi, letture, esterni, exams, gara } = await import(mock);
  const invia = body => POST({ json: async () => body });
  await t.test("Dal voto mancante in Excel a solo giovedì e annulla", async prova => {
    const dir = mkdtempSync(join(tmpdir(), "jarvis-percorso-"));
    prova.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, "Piano_esami.xlsx");
    const libro = new ExcelJS.Workbook();
    libro.addWorksheet("Primo").addRows([
      ["Esame", "Voto", "Data appello"],
      ["Fisica", null, "19/12/2026"],
      ["Analisi", 28, null],
    ]);
    await libro.xlsx.writeFile(file);
    const originale = readFileSync(file);
    const archivio = join(dir, "memoria");
    const domanda = "Dal piano esami trova cosa mi manca e proponimi due sessioni libere questa settimana";
    const chiedi = () => pianoEsamiLocale(domanda, [dir], memoriaEsami(archivio).leggi());
    const dubbio = await chiedi();
    assert.match(dubbio, /Qual è l’esito di Fisica\?/);
    assert.doesNotMatch(dubbio, /^Sessioni di studio per:/m);
    memoriaEsami(archivio).rispondi("Correggi il voto di Fisica: da sostenere");
    const risposta = await chiedi();
    assert.match(risposta, /Piano_esami.xlsx, Primo, riga 2/);
    const materia = risposta.match(/^Sessioni di studio per: (.+)$/m)?.[1];
    const dateExcel = risposta.match(/^Appelli Excel: (.+)$/m)?.[1]?.split(", ");
    assert.equal(materia, "Fisica");
    assert.deepEqual(dateExcel, ["2026-12-19"]);
    const proposta = async () => (await invia({ operazione: "anteprima", materia, dateExcel })).json();
    const iniziali = structuredClone(eventi);
    eventi.push({ start: "2026-12-16", end: "2026-12-21" });
    assert.deepEqual((await proposta()).azioni, []);
    eventi.pop();
    const scegli = async () => {
      const { azioni, limite } = await proposta();
      assert.equal(limite, dateExcel[0]);
      const schede = azioni.map(a => ({ ...a, state: "pending" }));
      assert.deepEqual(schede.map(a => a.giornoStudio), ["giovedì", "venerdì"]);
      const scelta = sceltaStudio("solo giovedì", schede);
      assert.deepEqual(eventi, iniziali);
      return schede[scelta.conferma];
    };
    const salva = ({ token }) => invia({ operazione: "conferma", token });
    const primaScelta = await scegli();
    esterni.push({ start: "2026-12-17T08:20Z" });
    assert.equal((await salva(primaScelta)).status, 409);
    assert.deepEqual(eventi, iniziali);
    esterni.pop();
    const nuova = await scegli();
    const esiti = await Promise.all([salva(nuova), salva(nuova)]);
    assert.deepEqual(esiti.map(r => r.status).sort(), [200, 409]);
    assert.equal(eventi.length, iniziali.length + 1);
    assert.equal(eventi.at(-1).title, "Studio · Fisica");
    assert.equal(eventi.at(-1).start, "2026-12-17T08:00:00.000Z");
    const { esito, undo } = await esiti.find(r => r.ok).json();
    assert.match(esito, /Calendario Jarvis/);
    assert.equal((await invia(undo)).status, 200);
    assert.deepEqual(eventi, iniziali);
    assert.deepEqual(readFileSync(file), originale);
  });
  letture.length = 0;
  const { azioni } = await (await invia({ operazione: "anteprima", materia: "Analisi" })).json();
  assert.equal(azioni.length, 2);
  assert.equal(eventi.length, 1);
  const conferma = token => invia({ operazione: "conferma", token });
  assert.equal((await conferma(azioni[0].token + "x")).status, 400);
  esterni.push({ start: "2026-12-18T08:30Z" });
  assert.equal((await conferma(azioni[1].token)).status, 409);
  assert.equal(eventi.length, 1);
  const risposte = await Promise.all([conferma(azioni[0].token), conferma(azioni[0].token)]);
  assert.deepEqual(risposte.map(x => x.status).sort(), [200, 409]);
  assert.deepEqual(letture, [false, true, true]);
  assert.equal(eventi.length, 2);
  assert.equal(eventi[1].start, "2026-12-17T08:00:00.000Z");
  const { undo } = await risposte.find(r => r.ok).json();
  assert.equal((await invia({ operazione: "annulla", token: azioni[0].token })).status, 400);
  assert.equal((await invia(undo)).status, 200);
  assert.equal((await invia(undo)).status, 409);
  assert.deepEqual(eventi.map(e => e.id), ["altro"]);

  gara.attiva = true;
  const nuova = await (await invia({ operazione:"anteprima", materia:"Analisi" })).json();
  const conflitto = await conferma(nuova.azioni[0].token);
  assert.equal(conflitto.status,409);
  assert.match((await conflitto.json()).error, /occupata nel frattempo/);
  assert.equal(eventi.length,1);
  gara.attiva = false;
  exams.push({ subject:"Fisica", date:"2026-12-24" });
  const sessione = { id:"studio", source:"studio-jarvis", title:"Studio · Fisica", createdAt:"2026-12-10T10:00Z",
    start:"2026-12-22T09:00Z", end:"2026-12-22T10:00Z" };
  eventi.push({ ...sessione }, { ...sessione, id:"seconda", start:"2026-12-23T09:00Z", end:"2026-12-23T10:00Z" });
  const primaCopia = structuredClone(eventi);
  const simula = async () => (await (await invia({ operazione:"anticipo", materia:"Fisica", anticipoGiorni:3 })).json()).azioni;
  const proposte = await simula();
  assert.equal(proposte.length, 2);
  assert.deepEqual(eventi, primaCopia);
  esterni.push({ start:"2026-12-17T08:30Z", end:"2026-12-17T08:45Z" });
  assert.equal((await conferma(proposte[0].token)).status,409);
  const doppio = await Promise.all([conferma(proposte[1].token),conferma(proposte[1].token)]);
  assert.deepEqual(doppio.map(r=>r.status).sort(),[200,409]);
  assert.deepEqual(eventi.slice(0,2),primaCopia.slice(0,2));
  assert.equal(eventi[2].start,"2026-12-17T09:00:00.000Z");
  const ripristino = (await doppio.find(r=>r.ok).json()).undo;
  assert.equal((await invia(ripristino)).status,200);
  assert.deepEqual(eventi,primaCopia);
  const altre = await simula();
  exams[0].date = "2026-12-25";
  assert.equal((await conferma(altre[0].token)).status,409);
  exams[0].date = "2026-12-24";
  const salvata = await conferma(altre[1].token);
  esterni.push({ start:"2026-12-23T09:10Z" });
  assert.equal((await invia((await salvata.json()).undo)).status,409);
  assert.notEqual(eventi[2].start,primaCopia[2].start);

  // Giovedì 17: con l'appello venerdì, entrambe le sessioni devono cadere giovedì.
  esterni.length = 0; // Nuovo scenario, senza i conflitti simulati nei casi precedenti.
  exams.push({ subject:"Chimica", date:"2026-12-19" });
  const richiesta = { operazione:"anteprima", materia:"Chimica", dateExcel:["2026-12-18"] };
  const n = eventi.length;
  const scelta = await (await invia(richiesta)).json();
  assert.deepEqual(scelta.azioni,[]);
  assert.deepEqual(scelta.opzioni.map(o=>o.fonte),["Excel","Università"]);
  assert.equal((await invia({...richiesta,dataScelta:"2026-12-21"})).status,409);
  assert.equal((await invia({...richiesta,dateExcel:["2026-02-31"]})).status,409);
  const piano = await (await invia({...richiesta,dataScelta:"2026-12-18"})).json();
  assert.equal(piano.azioni.length,2);
  assert.ok(piano.azioni.every(a=>a.giornoStudio==="giovedì"));
  assert.equal(eventi.length,n);
  exams[0].date = "2026-12-26";
  assert.equal((await conferma(piano.azioni[0].token)).status,200);
  exams[1].date = "2026-12-20";
  assert.equal((await conferma(piano.azioni[1].token)).status,409);
  assert.equal(eventi.length,n+1);
  assert.equal((await invia({operazione:"anteprima",materia:"Biologia",dateExcel:["2026-12-17"]})).status,409);
});

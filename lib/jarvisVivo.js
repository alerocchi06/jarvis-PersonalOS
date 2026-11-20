// Jarvis che parla in Home (18 nov 2026): una piccola "storia" di scene, una dopo l'altra, come i video brevi. Ogni scena ha
// una frase che Jarvis dice, un numero grande e (a volte) un tocco che porta altrove. Solo regole sui dati dell'utente:
// nessuna chiamata al modello. Pura: l'ora e i dati arrivano da fuori.
import { pastoDellaFase, NOME_FASE } from "./homeFase.js";

const saluto = (fase) => ({ mattina: "Buongiorno", pranzo: "Buon pranzo", pomeriggio: "Buon pomeriggio", cena: "Buonasera", notte: "Buonanotte", tardi: "È tardi" }[fase] || "Ciao");
const n = (x, uno, molti) => (x === 1 ? `1 ${uno}` : `${x} ${molti}`);

// dati: { nome, daFare[], ritardo, prossimo{title,start,allDay}, acqua{valore,obiettivo}, carte, esame{title|name}, giorniAdEsame,
//         striscia, taskFatti, domaniPrimo, dieta, gym, pasti, giornoSettimana }, privato: nasconde i dettagli dei pasti.
export function scene(fase, d = {}, { privato = false, ora = (x) => x, titolo = (x) => x } = {}) {
  const out = [];
  const nome = String(d.nome || "").trim();
  const daFare = d.daFare?.length ?? 0;

  out.push({ id: "saluto", icona: "sole", testo: `${saluto(fase)}${nome ? `, ${nome}` : ""}. Ti racconto la giornata.`, grande: NOME_FASE[fase] || "", nota: "" });

  if (daFare) out.push({ id: "task", icona: "lista", testo: d.ritardo ? `Hai ${n(daFare, "cosa", "cose")} da fare, e ${d.ritardo === 1 ? "una è" : `${d.ritardo} sono`} in ritardo.` : `Hai ${n(daFare, "cosa", "cose")} da fare oggi.`, grande: String(daFare), nota: "da fare", vai: { schermata: "crm", etichetta: "Apri i task" } });
  else out.push({ id: "task", icona: "lista", testo: "Non hai niente da fare per oggi. Giornata libera.", grande: "0", nota: "da fare" });

  if (d.prossimo) out.push({ id: "impegno", icona: "calendario", testo: `Il prossimo impegno è ${titolo(d.prossimo.title)}${d.prossimo.allDay ? ", tutto il giorno" : `, alle ${ora(d.prossimo.start)}`}.`, grande: d.prossimo.allDay ? "Oggi" : ora(d.prossimo.start), nota: "prossimo impegno" });

  if (!privato) {
    const pasto = pastoDellaFase(fase, { dieta: d.dieta, gym: d.gym, giornoSettimana: d.giornoSettimana, pasti: d.pasti });
    if (pasto && !pasto.fatto) out.push({ id: "pasto", icona: "forchetta", testo: `È il momento di ${pasto.nome.toLowerCase()}. Quando hai mangiato, segnalo nel Cibo.`, grande: pasto.nome, nota: "da segnare", vai: { schermata: "cibo", etichetta: "Apri il Cibo" } });
  }

  if (d.acqua && d.acqua.obiettivo) {
    const manca = d.acqua.obiettivo - d.acqua.valore;
    out.push({ id: "acqua", icona: "goccia", testo: manca <= 0 ? "Hai bevuto tutta l'acqua di oggi. Bravissimo." : `Hai bevuto ${d.acqua.valore} bicchieri su ${d.acqua.obiettivo}. Ne mancano ${manca}.`, grande: `${d.acqua.valore}/${d.acqua.obiettivo}`, nota: "bicchieri" });
  }

  if (d.carte) out.push({ id: "carte", icona: "libro", testo: `Hai ${n(d.carte, "carta", "carte")} da ripassare oggi.`, grande: String(d.carte), nota: "da ripassare" });
  if (d.esame && Number.isFinite(d.giorniAdEsame) && d.giorniAdEsame >= 0 && d.giorniAdEsame <= 30) out.push({ id: "esame", icona: "libro", testo: d.giorniAdEsame === 0 ? "L'esame è oggi. In bocca al lupo!" : `Il prossimo esame è fra ${n(d.giorniAdEsame, "giorno", "giorni")}.`, grande: String(d.giorniAdEsame), nota: d.giorniAdEsame === 1 ? "giorno all'esame" : "giorni all'esame" });

  if (d.striscia >= 2) out.push({ id: "striscia", icona: "fuoco", testo: `Sei a ${d.striscia} giorni di fila con le tue abitudini. Non fermarti ora.`, grande: String(d.striscia), nota: "giorni di fila" });

  if ((fase === "notte" || fase === "cena") && d.taskFatti) out.push({ id: "fatti", icona: "spunta", testo: `Oggi hai chiuso ${n(d.taskFatti, "task", "task")}. Bel lavoro.`, grande: String(d.taskFatti), nota: "chiusi oggi" });
  if (fase === "notte" && d.domaniPrimo) out.push({ id: "domani", icona: "calendario", testo: `Domani il primo impegno è alle ${ora(d.domaniPrimo.start)}.`, grande: ora(d.domaniPrimo.start), nota: "domani" });

  return out;
}

// ── Jarvis presente in tutta l'app (19 nov 2026): battute brevi, tutte da regole sui dati ──────────────────────────────

// Cosa dire entrando in una schermata (una riga o due, solo se c'è qualcosa di utile). In modalità privata niente pasti.
const PER_SCHERMATA = { crm: ["task"], corpo: ["acqua", "pasto", "striscia"], universita: ["carte", "esame"] };
export function battutaSchermata(schermata, fase, d = {}, opz = {}) {
  const voci = PER_SCHERMATA[schermata];
  if (!voci || !d.ok) return "";
  return scene(fase, d, opz).filter((s) => voci.includes(s.id)).slice(0, 2).map((s) => s.testo).join(" ");
}

// Il saluto all'apertura: breve, con il dato che conta di più.
export function salutoBreve(fase, d = {}, { ora = (x) => x, titolo = (x) => x } = {}) {
  const nome = String(d.nome || "").trim();
  const daFare = d.daFare?.length ?? 0;
  const parti = [`${saluto(fase)}${nome ? `, ${nome}` : ""}.`];
  parti.push(daFare ? `Hai ${n(daFare, "cosa", "cose")} da fare oggi.` : "Oggi non hai niente da fare.");
  if (d.prossimo && !d.prossimo.allDay) parti.push(`Alle ${ora(d.prossimo.start)}: ${titolo(d.prossimo.title)}.`);
  return parti.join(" ");
}

export function battutaAcqua(valore, obiettivo) {
  if (!Number.isFinite(valore) || !obiettivo) return "";
  if (valore >= obiettivo) return "Obiettivo dell'acqua raggiunto. Bravissimo.";
  return `Bicchiere numero ${valore}. Ne mancano ${obiettivo - valore}.`;
}

// Un task in meno (da 3 a 2): lo dice, altrimenti niente. Quando arrivano a zero, festeggia.
export function battutaTask(prima, adesso) {
  if (!Number.isFinite(prima) || !Number.isFinite(adesso) || adesso >= prima) return "";
  if (adesso === 0) return "Tutti i task di oggi sono fatti. Giornata chiusa.";
  return `Fatto. Ti ${adesso === 1 ? "resta 1 task" : `restano ${adesso} task`}.`;
}

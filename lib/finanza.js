// La guardia dei soldi. Regola (decisa con l'utente, 6 nov 2026): tutti gli agenti
// possono usare un'AI gratuita (Groq) TRANNE quando c'entrano i soldi — quelli
// restano sempre su Claude. Qui si riconosce cosa "sembra finanziario": una frase
// o un dato. Pura, senza rete.
import finanze from "./agenti/finanze.js";

// Strumenti che danno soldi: mai a un servizio gratuito, qualunque agente li abbia.
export const MONEY_TOOLS = ["spese", "patrimonio", "debiti", "go_no_go", "scatola_nera"];   // go_no_go legge il budget: mai all'AI gratuita

const AMOUNT = /(\d[\d.,]*\s?(€|euro|eur)\b|€\s?\d)/i;

export function looksFinancial(text) {
  const t = String(text || "");
  return finanze.trigger.test(t) || AMOUNT.test(t);
}

// La salute (regola dell'8 nov 2026: soldi e salute restano sempre su Anthropic): peso, cibo e calorie, medicine, visite, sonno e
// battito, allenamenti. Una guardia a parole, come quella dei soldi: meglio qualche falso allarme (la domanda va su Anthropic, che
// costa poco) che far uscire un dato di salute verso un servizio gratuito.
const SALUTE = /\b(peso|pesat[ae]|kg|chili|calori[ae]|kcal|diet[ae]|pasti?|proteine|carboidrati|grassi|glicemia|insulina|pressione|battito|hrv|sonno|dormit[oai]|medicin[ae]|farmac[io]|pillol[ae]|terapia|visita|medic[oi]|dottor[ei]?|dentista|ospedale|allenament[oi]|palestra|malat[io]|febbre|dolor[ei]|sintomi?|salute)\b/i;
export const looksHealth = (text) => SALUTE.test(String(text || ""));

// Dato sensibile = soldi o salute: mai verso un servizio gratuito.
// Parole di soldi che la guardia dell'instradamento (looksFinancial) non conta, per non cambiare quale agente risponde: qui servono solo
// a decidere se un testo può uscire verso un servizio gratuito.
const SOLDI_EXTRA = /\b(saldo|contanti|mutuo|tasse|imposte|prestito|rata|rate|cassa|carta di credito|iban)\b/i;
export const looksSensitive = (text) => looksFinancial(text) || looksHealth(text) || SOLDI_EXTRA.test(String(text || ""));

// Toglie da un risultato di uno strumento tutto ciò che sembra finanziario, prima che vada a un
// servizio gratuito: elementi degli elenchi (note, task, email, catture...), voci di tipo "spesa" e
// testi sciolti, anche dentro gli oggetti. Il risultato ha la forma degli strumenti: { content: [{ type: "text", text }] }.
function pulisci(v, conta) {
  if (typeof v === "string") {
    if (looksSensitive(v)) {
      conta.n += 1;
      return "[contenuto riservato omesso]";
    }
    return v;
  }
  if (Array.isArray(v)) {
    const kept = v.filter((x) => !(x?.tipo === "spesa" || looksSensitive(JSON.stringify(x))));
    conta.n += v.length - kept.length;
    return kept.map((x) => pulisci(x, conta));
  }
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pulisci(x, conta)]));
  return v;
}

export function redactFinancial(result) {
  const block = result?.content?.[0];
  if (!block || typeof block.text !== "string") return result;
  let data;
  try { data = JSON.parse(block.text); } catch { data = null; }
  if (data !== null && typeof data === "object") {
    const conta = { n: 0 };
    let out = pulisci(data, conta);
    const nota = `${conta.n} ${conta.n === 1 ? "elemento" : "elementi"} finanziari omessi`;
    // la nota anche quando i dati stanno in un oggetto ({ voci: [...] }): senza, l'AI gratuita poteva dire "non hai spese" invece di
    // "sono riservate" (5 dic 2026, brainstorming con Gemini)
    if (conta.n) out = Array.isArray(out) ? [...out, { nota }] : (out && typeof out === "object" ? { ...out, nota_omessi: nota } : out);
    return { ...result, content: [{ ...block, text: JSON.stringify(out) }] };
  }
  if (looksSensitive(block.text)) return { ...result, content: [{ ...block, text: "[contenuto riservato omesso]" }] };
  return result;
}

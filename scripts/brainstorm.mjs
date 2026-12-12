// Il brainstorming a turni con Gemini e Groq (5 dic 2026: "lavorate e pensate tutti e tre insieme, e alla fine di un pensiero ditemi
// cosa avete pensato"; Instinct tolto lo stesso giorno: voleva solo messaggi incollati a mano). Claude (in Claude Code) guida i turni e
// dà il suo parere; Gemini (GEMINI_API_KEY) e Groq (GROQ_API_KEY, la stessa che usa Jarvis) rispondono da qui, insieme.
// Un turno = una domanda e una risposta ciascuno: niente conversazioni tra AI che vanno avanti da sole.
//   node scripts/brainstorm.mjs "tema o domanda del turno" [--contesto "quello che si è detto nei turni prima"]
// Gemini e Groq ricevono solo una descrizione di Jarvis SENZA dati personali (niente nomi, soldi, salute, posta). Ogni turno si aggiunge al
// diario idee/brainstorm/AAAA-MM-GG.md (idee/ è privata: non va mai nella copia pubblica, vedi scripts/copia-pubblica.mjs).
import { readFileSync, mkdirSync, appendFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dividiSpazio, fileInventati } from "./brainstorm-aiuti.mjs";

const RADICE = new URL("..", import.meta.url).pathname;
const env = Object.fromEntries(readFileSync(`${RADICE}.env.local`, "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^"|"$/g, "")]; }));
if (!env.GEMINI_API_KEY && !env.GROQ_API_KEY) { console.error("Mancano GEMINI_API_KEY e GROQ_API_KEY in .env.local"); process.exit(1); }

const args = process.argv.slice(2);
const iC = args.indexOf("--contesto");
const contesto = iC >= 0 ? args.splice(iC, 2)[1] : "";
// --file a,b,c: il codice da allegare, preso dalla COPIA PUBBLICA già ripulita (~/Developer/jarvis-public, la stessa di GitHub):
// così a Gemini e Groq non arriva mai niente di personale. Groq (piano gratuito) ha un tetto di token al minuto: riceve meno codice.
// --grande: proposte grandi e ragionate (il calibro di "collegare WhatsApp", "app nativa"), non 3 righe brevi.
// --valuta: il turno contiene le proposte di tutti; ognuno dà i voti e sceglie.
const grande = args.includes("--grande"); if (grande) args.splice(args.indexOf("--grande"), 1);
const valuta = args.includes("--valuta"); if (valuta) args.splice(args.indexOf("--valuta"), 1);
// --immagini a.jpg,b.jpg: foto delle schermate (SOLO dell'ambiente di prova con i dati finti, FOTO=1 npm run qualita).
// Gemini le vede tutte; Groq le vede con il suo modello per le immagini (al massimo 3, il tetto di Qwen), altrimenti solo il testo.
const iI = args.indexOf("--immagini");
const immagini = iI >= 0 ? args.splice(iI, 2)[1].split(",").map((x) => x.trim()).filter(Boolean).map((p) => ({ nome: p.split("/").pop(), dati: readFileSync(p).toString("base64"), tipo: p.endsWith(".png") ? "image/png" : "image/jpeg" })) : [];
const iF = args.indexOf("--file");
const file = iF >= 0 ? args.splice(iF, 2)[1].split(",").map((x) => x.trim()).filter(Boolean) : [];
const PUBBLICA = `${process.env.HOME}/Developer/jarvis-public/`;
const allegati = file.map((f) => { try { return { nome: f, testo: readFileSync(PUBBLICA + f, "utf8") }; } catch { return { nome: f, testo: "(non trovato nella copia pubblica)" }; } });
const codice = (max) => dividiSpazio(allegati, max);
// La mappa dei file veri: senza, le AI inventano percorsi. Solo i nomi, e solo quelli della copia pubblica.
const tracciati = (dir) => { try { return execFileSync("git", ["-C", dir, "ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean); } catch { return []; } };
const mappa = ["lib/", "components/"].map((d) => `${d} ${tracciati(PUBBLICA).filter((f) => f.startsWith(d) && f.endsWith(".js")).map((f) => f.slice(d.length, -3)).join(" ")}`).join("\n");
let domanda = "";

const JARVIS = `Jarvis è un'app web personale (Next.js + Supabase, su Vercel, installabile sul telefono) per uno studente universitario.
Si scrive o si detta una frase qualsiasi ("ho speso 12 euro di pizza", "domani alle 15 dentista") e Jarvis la salva da sola nel posto
giusto (task, persone, soldi, cibo, salute, obiettivi, memoria, debiti, calendario). Ha: Home che cambia con l'ora del giorno, task con
"rimanda", calendario unico (lezioni, esami, compleanni, tempo di viaggio), soldi e budget, cibo e dieta, sonno e palestra, università
con piano di studio, posta con riepilogo, agenti AI per argomento che rispondono alle domande e chiedono conferma prima di agire,
"tieni d'occhio" sul web, notifiche "Adesso", Telegram, una casa pixel animata. Regole: nessuna chiamata all'AI all'apertura di una
pagina; AI gratuita per le cose semplici, Claude per soldi/salute/posta; l'utente NON vuole altri promemoria che arrivano da soli;
preferisce poche cose fatte bene a tante nuove; è un'app per una persona sola (più due amici con versioni proprie).`;

const MODO_BREVE = `Rispondi in italiano, breve e concreto: al massimo 3 idee in ordine di importanza (una riga ciascuna, con il perché; se c'è codice,
indica file e funzione e cosa cambieresti), poi 1 cosa che NON faresti. Se vedi un bug vero nel codice, mettilo come prima idea.
Niente introduzioni, niente elenchi lunghi.`;
const MODO_GRANDE = `Pensa a fondo, con calma. Proponi 3 cambiamenti GRANDI per Jarvis (il calibro di: collegarlo a WhatsApp, farlo diventare
un'app nativa, farlo parlare con Siri o col Mac, sincronizzarlo con altri servizi), non ritocchi. Per ognuno, in italiano semplice:
titolo; cosa cambia per l'utente nella vita vera; come si fa tecnicamente (pezzi, servizi, API, gratis o a pagamento); quanto lavoro;
cosa deve fare l'utente di persona (account, soldi, permessi); rischi; i primi 3 passi. Ordina dal più utile. Rispetta le regole sopra.`;
// --libero: nessuna forma imposta, segue la richiesta del turno (per esempio "studiate le foto e proponete il ridisegno")
const libero = args.includes("--libero"); if (libero) args.splice(args.indexOf("--libero"), 1);
const MODO_LIBERO = `Rispondi in italiano, in modo approfondito, preciso e concreto, seguendo esattamente la richiesta del turno. Niente introduzioni.`;
const MODO_VALUTA = `Ti vengono date le proposte di tutti (Claude, Gemini, Groq). Valutale tutte, comprese le tue, in italiano semplice:
per ognuna un voto da 1 a 10 su utilità vera, fattibilità e costo, e una riga sul perché (segnala se viola una regola o se è già fatta).
Poi scegli le 3 da costruire per prime, in ordine, e quella da scartare. Sii severo e onesto.`;
// --fuori: un tema che non c'entra con Jarvis (per esempio WhatsApp): niente descrizione dell'app né mappa dei file
const fuori = args.includes("--fuori"); if (fuori) args.splice(args.indexOf("--fuori"), 1);
const istruzioni = (chi, altro) => fuori ? `Sei ${chi} e partecipi a un brainstorming con Claude e ${altro}. Segui la richiesta del turno, in italiano, concreto e senza introduzioni. Non inventare dati: se non sei sicuro che una funzione esista già, dillo.` : `Sei ${chi} e partecipi a un brainstorming con Claude (che sviluppa Jarvis) e ${altro}.
${JARVIS}
I file veri del progetto (tutti .js). Cita SOLO questi, e solo funzioni che vedi nel codice allegato; se non sei sicuro, non citare file.
${mappa}
${valuta ? MODO_VALUTA : grande ? MODO_GRANDE : libero ? MODO_LIBERO : MODO_BREVE}`;

domanda = args.filter((a) => !a.startsWith("--")).join(" ").trim();
if (!domanda) { console.error('Uso: node scripts/brainstorm.mjs "domanda" [--contesto "..."]'); process.exit(1); }
const testo = (max) => `${contesto ? `Nei turni precedenti:\n${contesto}\n\n` : ""}Turno di adesso: ${domanda}${allegati.length ? `\n\nIl codice (cita file e funzione quando proponi qualcosa):\n${codice(max)}` : ""}`;

// Gemini: prova i modelli migliori e scende se uno non è disponibile
async function gemini() {
  if (!env.GEMINI_API_KEY) return { chi: "Gemini", errore: "manca GEMINI_API_KEY" };
  const modelli = (env.GEMINI_MODEL ? [env.GEMINI_MODEL] : []).concat(["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.5-flash"]);   // il Pro non è nel piano gratuito (429), i 2.5 non ci sono più per i nuovi account
  let ultimo = "";
  // se sono tutti sovraccarichi ("high demand") si rifà il giro, dopo una pausa, fino a tre volte
  // BRAINSTORM_GIRI e BRAINSTORM_SECONDI accorciano l'attesa nei giri lunghi (senza, un blocco può restare fermo mezz'ora)
  const giri = Number(process.env.BRAINSTORM_GIRI) || 3;
  for (const [i, m] of Array.from({ length: giri }, () => modelli).flat().entries()) {
    if (i && i % modelli.length === 0) await new Promise((ok) => setTimeout(ok, 45000));
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: istruzioni("Gemini", "Groq") }] }, contents: [{ role: "user", parts: [...immagini.flatMap((i) => [{ text: `Foto: ${i.nome}` }, { inlineData: { mimeType: i.tipo, data: i.dati } }]), { text: testo(400000) }] }], generationConfig: { maxOutputTokens: 16000, temperature: 0.8 } }),   // ampio: i modelli 3.x "pensano" prima di rispondere e consumano token
        signal: AbortSignal.timeout((Number(process.env.BRAINSTORM_SECONDI) || 240) * 1000),   // i modelli 3.x pensano a lungo: 90 secondi non bastavano
      });
      const d = await r.json();
      const t = d.candidates?.[0]?.content?.parts?.map((x) => x.text || "").join("").trim();
      if (r.ok && t) return { chi: "Gemini", modello: m, testo: t };
      ultimo = d.error?.message?.slice(0, 120) || `risposta vuota (${d.candidates?.[0]?.finishReason || r.status})`;
    } catch (e) { ultimo = e.message; }
  }
  return { chi: "Gemini", errore: ultimo };
}

// Groq: la stessa chiave e lo stesso modello che usa Jarvis per l'AI gratuita (lib/agents.js)
async function groq(conFoto = immagini.length > 0) {
  if (!env.GROQ_API_KEY) return { chi: "Groq", errore: "manca GROQ_API_KEY" };
  const m = conFoto ? (env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b") : (env.FREE_LLM_MODEL || "openai/gpt-oss-120b");
  const contenuto = conFoto
    ? [{ type: "text", text: testo(9000) }, ...immagini.slice(0, 3).map((i) => ({ type: "image_url", image_url: { url: `data:${i.tipo};base64,${i.dati}` } }))]
    : testo(9000);
  for (let tentativo = 1; ; tentativo++) try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: m, max_tokens: fuori ? 5000 : grande || valuta || libero ? 6000 : 2000, temperature: 0.8, messages: [{ role: "system", content: istruzioni("Groq", "Gemini") }, { role: "user", content: contenuto }] }),
      signal: AbortSignal.timeout(90000),
    });
    const d = await r.json();
    const t = d.choices?.[0]?.message?.content?.trim();
    // il piano gratuito ha un tetto di parole al minuto: se è quello, si aspetta e si riprova una volta
    if (!t && r.status === 429 && tentativo === 1) { await new Promise((ok) => setTimeout(ok, 65000)); continue; }
    // le foto superano spesso il tetto gratuito: si ripiega sul solo testo invece di restare zitti
    if (!t && conFoto && /too large/i.test(d.error?.message || "")) return groq(false);
    return t ? { chi: "Groq", modello: m, testo: t } : { chi: "Groq", errore: d.error?.message?.slice(0, 120) || `risposta vuota (${r.status})` };
  } catch (e) { return { chi: "Groq", errore: e.message }; }
}

const risposte = await Promise.all([gemini(), groq()]);
const oggi = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
const ora = new Date().toLocaleTimeString("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });
let diario = `\n## ${ora} — ${domanda}\n`;
for (const r of risposte) {
  const falsi = r.testo ? fileInventati(r.testo, tracciati(RADICE)) : [];
  const blocco = r.testo ? `**${r.chi}** (${r.modello}):\n${r.testo}${falsi.length ? `\n\n⚠️ File citati che NON esistono: ${falsi.join(", ")}` : ""}` : `**${r.chi}**: non ha risposto (${r.errore})`;
  console.log(`\n=== ${blocco}`);
  diario += `\n${blocco}\n`;
}
mkdirSync(`${RADICE}idee/brainstorm`, { recursive: true });
appendFileSync(`${RADICE}idee/brainstorm/${oggi}.md`, diario);

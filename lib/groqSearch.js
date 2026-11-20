// Ricerca sul web con lo strumento integrato di Groq (`browser_search`, fatto
// da Exa) sul modello gratuito gpt-oss: la ricerca gira dalla parte di Groq,
// in una sola chiamata. Nessuna rete qui dentro: il client arriva da fuori,
// così si prova con un finto client (tests/groqSearch.test.mjs).
//
// SOLO per cose pubbliche (biglietti, notizie, partite): un servizio gratuito
// può usare quello che riceve per migliorare i suoi prodotti.

// Il modello cita le fonti come 【1†L11-L14】: nel testo per l'utente non servono.
export function stripCitations(text) {
  return String(text || "").replace(/【[^】]*】/g, "").replace(/[ \t]+\n/g, "\n").trim();
}

// Gli indirizzi delle pagine che la ricerca ha davvero restituito (nell'output
// dello strumento), senza doppioni e senza la pagina di ricerca di Exa.
export function sourceUrls(executedTools, max = 3) {
  const seen = [];
  for (const t of Array.isArray(executedTools) ? executedTools : []) {
    for (const m of String(t?.output || "").matchAll(/URL:\s*(https?:\/\/[^\s]+)/g)) {
      const url = m[1].replace(/[)\].,;]+$/, "");
      if (/(^|\.)exa\.ai\//.test(url.replace(/^https?:\/\//, "")) || seen.includes(url)) continue;
      seen.push(url);
    }
  }
  return seen.slice(0, max);
}

// `appendSources: false` per chi si aspetta un JSON puro (il controllo biglietti).
export async function searchWithGroq({ client, model, system, user, maxTokens = 1500, appendSources = true }) {
  const response = await client.chat.completions.create({
    model,
    max_tokens: maxTokens,
    reasoning_effort: "low",
    messages: [
      ...(system ? [{ role: "system", content: system }] : []),
      { role: "user", content: user },
    ],
    tools: [{ type: "browser_search" }],
    tool_choice: "required",
  });
  const message = response.choices?.[0]?.message;
  const searches = (Array.isArray(message?.executed_tools) ? message.executed_tools : []).filter((t) => t?.type === "browser_search").length;
  const urls = sourceUrls(message?.executed_tools);
  const body = stripCitations(message?.content);
  // Il modello non cita sempre l'indirizzo: le pagine che la ricerca ha
  // restituito si aggiungono comunque, dette per quello che sono (non una
  // garanzia che confermino la risposta).
  return {
    text: appendSources && urls.length && body ? `${body}\n\nPagine trovate dalla ricerca (controlla tu):\n${urls.map((u) => `- ${u}`).join("\n")}` : body,
    urls,
    searches,
    usage: { inputTokens: response.usage?.prompt_tokens || 0, outputTokens: response.usage?.completion_tokens || 0 },
  };
}

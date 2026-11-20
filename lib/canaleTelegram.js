// Legge la pagina pubblica di un canale Telegram (t.me/s/<nome>) e ne ricava gli ultimi post. Pura: prende il testo HTML, niente rete.
const decodifica = (t) => String(t || "")
  .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

function idYoutube(url) {
  const m = String(url || "").match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|live\/|shorts\/))([\w-]{6,})/);
  return m ? m[1] : null;
}

export function leggiCanale(html, nome, max = 6) {   // max: quanti post tenere (i più recenti)
  const pezzi = String(html || "").split(/<div class="tgme_widget_message_wrap/).slice(1);
  const post = [];
  for (const blocco of pezzi) {
    const id = blocco.match(/data-post="[^"/]+\/(\d+)"/)?.[1];
    if (!id) continue;
    const testoHtml = blocco.match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)?.[1] || "";
    const testo = decodifica(testoHtml).trim();
    // i link del testo, senza le immagini nascoste (i canali di offerte ne mettono una per la miniatura)
    const link = [...testoHtml.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")).find((u) => !/\/img\/|\.(jpe?g|png|webp)(\?|$)/i.test(u)) || null;
    const data = blocco.match(/<time[^>]*datetime="([^"]+)"/)?.[1] || null;
    const yt = idYoutube(link);
    const foto = blocco.match(/tgme_widget_message_photo_wrap[^>]*background-image:url\('([^']+)'\)/)?.[1] || blocco.match(/link_preview_image[^>]*background-image:url\('([^']+)'\)/)?.[1] || null;
    if (!testo && !foto && !link) continue;
    const pulito = testo.replace(/https?:\/\/\S+/g, "").replace(/\n{3,}/g, "\n\n").trim();
    const righe = pulito.split("\n").map((r) => r.trim()).filter(Boolean);
    const dettagli = righe.slice(1).filter((r) => /€|👉/.test(r) && !/^condiviso da/i.test(r)).slice(0, 6);
    post.push({
      id,
      data,
      testo: pulito,
      titolo: righe[0] || "",
      dettagli,
      link: link || `https://t.me/${nome}/${id}`,
      telegram: `https://t.me/${nome}/${id}`,
      miniatura: yt ? `https://i.ytimg.com/vi/${yt}/mqdefault.jpg` : foto,
    });
  }
  return post.slice(-max).reverse();
}

// Scarica le ultime pagine pubbliche di un canale (circa 20 post l'una) e le mette in un elenco unico dal più recente.
// `pagine`: quante pagine leggere al massimo (3 ≈ 60 post). `finoA`: l'id dell'ultimo post già visto — appena una pagina ci arriva ci si
// ferma (serve a non perdere niente quando tra un controllo e l'altro sono usciti molti post, senza leggere pagine inutili).
export async function scaricaCanale(nome, pagine = 3, finoA = 0) {
  let post = [], prima = "";
  for (let i = 0; i < pagine; i++) {
    const r = await fetch(`https://t.me/s/${nome}${prima ? `?before=${prima}` : ""}`, { headers: { "User-Agent": "Mozilla/5.0" }, next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) { if (i === 0) throw new Error(`telegram ${r.status}`); break; }
    const pagina = leggiCanale(await r.text(), nome, 40);
    if (!pagina.length) break;
    post = post.concat(pagina);
    prima = pagina[pagina.length - 1].id;
    if (finoA && Number(prima) <= Number(finoA)) break;
  }
  return post;
}

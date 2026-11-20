import { test } from "node:test";
import assert from "node:assert/strict";
import { leggiRss, unisci, quantoFa, decodifica, filtra, immagineDi, SEZIONI } from "../lib/news.js";

const xml = `<?xml version="1.0"?><rss><channel>
<item><title>Inter, vittoria &amp; festa - Corriere dello Sport</title><link>https://example.com/a</link><pubDate>Tue, 17 Nov 2026 10:00:00 GMT</pubDate><source url="https://x">Corriere dello Sport</source></item>
<item><title><![CDATA[Borsa: Milano chiude in rialzo - ANSA]]></title><link>https://example.com/b</link><pubDate>Tue, 17 Nov 2026 12:00:00 GMT</pubDate><source>ANSA</source></item>
<item><title>Senza link</title><link>javascript:alert(1)</link></item>
</channel></rss>`;

test("legge le voci, toglie la fonte dal titolo e ordina dal più recente", () => {
  const v = leggiRss(xml);
  assert.deepEqual(v.map((x) => x.titolo), ["Borsa: Milano chiude in rialzo", "Inter, vittoria & festa"]);
  assert.equal(v[0].fonte, "ANSA");
  assert.equal(v[1].quando, "2026-11-17T10:00:00.000Z");
});

test("scarta i link che non sono http(s) e gli XML vuoti", () => {
  assert.ok(leggiRss(xml).every((x) => /^https:/.test(x.link)));
  assert.deepEqual(leggiRss(""), []);
  assert.deepEqual(leggiRss(null), []);
});

test("decodifica entità e toglie i tag", () => {
  assert.equal(decodifica("Tom &amp; Jerry &#39;x&#39; <b>ok</b> &#x41;"), "Tom & Jerry 'x' ok A");
});

test("unisce senza doppioni e alternando gli argomenti", () => {
  const a = [{ titolo: "A1" }, { titolo: "A2" }, { titolo: "A3" }];
  const b = [{ titolo: "B1" }, { titolo: "a1" }, { titolo: "B2" }];
  assert.deepEqual(unisci([a, b], 10).map((x) => x.titolo), ["A1", "B1", "A2", "A3", "B2"]);
  assert.equal(unisci([a, b], 3).length, 3);
});

test("quanto tempo fa", () => {
  const ora = Date.parse("2026-11-17T12:00:00Z");
  assert.equal(quantoFa("2026-11-17T11:59:30Z", ora), "adesso");
  assert.equal(quantoFa("2026-11-17T11:30:00Z", ora), "30 min fa");
  assert.equal(quantoFa("2026-11-17T09:00:00Z", ora), "3 h fa");
  assert.equal(quantoFa("2026-11-16T09:00:00Z", ora), "ieri");
  assert.equal(quantoFa(null, ora), "");
});

test("le sezioni sono quelle scelte e usano solo indirizzi https", () => {
  assert.deepEqual(SEZIONI.map((s) => s.id), ["generali", "interessi", "tech"]);
  assert.ok(SEZIONI.flatMap((s) => s.feed).every((f) => f.url.startsWith("https://") && f.fonte));
  for (const f of SEZIONI.flatMap((s) => s.feed)) if (f.filtro) assert.doesNotThrow(() => new RegExp(f.filtro, "i"));
});

test("la foto: media:content, poi enclosure, poi <img> nella descrizione; solo https", () => {
  assert.equal(immagineDi('<media:content url="http://x.it/a.jpg" medium="image"/>'), "https://x.it/a.jpg");
  assert.equal(immagineDi('<enclosure url="https://x.it/b.jpeg" type="image/jpeg" length="0"/>'), "https://x.it/b.jpeg");
  assert.equal(immagineDi('<enclosure url="https://x.it/audio.mp3" type="audio/mpeg"/>'), "");
  assert.equal(immagineDi('<description><![CDATA[<img src="https://x.it/c.png" width="100%"/>Testo]]></description>'), "https://x.it/c.png");
  assert.equal(immagineDi("<description>niente</description>"), "");
  assert.equal(immagineDi('<media:content url="javascript:alert(1)"/>'), "");
});

test("il sommario viene dalla descrizione, senza tag, accorciato; niente se ripete il titolo", () => {
  const lungo = "parola ".repeat(80);
  const v = leggiRss(`<item><title>T</title><link>https://x.it/1</link><description><![CDATA[<p>${lungo}</p>]]></description></item><item><title>Uguale</title><link>https://x.it/2</link><description>Uguale</description></item>`, 5, "Testata");
  const t = v.find((x) => x.titolo === "T");
  assert.ok(t.sommario.length <= 222 && t.sommario.endsWith("…") && !t.sommario.includes("<"));
  assert.equal(v.find((x) => x.titolo === "Uguale").sommario, "");
  assert.equal(t.fonte, "Testata");
});

test("il filtro tiene solo le voci che parlano dell'argomento", () => {
  const voci = [{ titolo: "Inter, vince", sommario: "" }, { titolo: "Roma perde", sommario: "ma la Inter ride" }, { titolo: "Meteo", sommario: "sole" }];
  assert.equal(filtra(voci, "\\binter\\b").length, 2);
  assert.equal(filtra(voci, null).length, 3);
  assert.equal(filtra(voci, "(rotta").length, 3);   // un filtro sbagliato non nasconde tutto
});

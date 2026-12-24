import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { firmaValida, messaggiDi, comandoDi, rispostaCattura, soloCifre, accorcia } from "../lib/whatsappTesti.js";

test("la firma di Meta: giusta passa, sbagliata o mancante no", () => {
  const corpo = '{"entry":[]}';
  const firma = `sha256=${createHmac("sha256", "segreto").update(corpo).digest("hex")}`;
  assert.equal(firmaValida(corpo, firma, "segreto"), true);
  assert.equal(firmaValida(corpo, firma, "altro"), false);
  assert.equal(firmaValida(corpo + " ", firma, "segreto"), false);
  assert.equal(firmaValida(corpo, null, "segreto"), false);
  assert.equal(firmaValida(corpo, firma, ""), false);
});

test("i messaggi utili di una chiamata, senza le conferme di lettura", () => {
  const corpo = { entry: [{ changes: [{ value: {
    statuses: [{ id: "s1", status: "read" }],
    messages: [
      { id: "m1", from: "393331234567", type: "text", text: { body: "ho speso 12 euro" }, timestamp: "1764850000" },
      { id: "m2", from: "393331234567", type: "audio", audio: { id: "media9" }, timestamp: "1764850010" },
      { id: "m3", from: "393331234567", type: "image", image: { id: "x", mime_type: "image/png", caption: "segna" }, timestamp: "1764850020" },
      { id: "m4", from: "393331234567", type: "document", document: { id: "d1" }, timestamp: "1764850030" },
      { id: "m5", from: "393331234567", type: "text", text: { body: "Ci vediamo giovedì alle 20?" }, context: { forwarded: true }, timestamp: "1764850040" },
    ],
  } }] }] };
  assert.deepEqual(
    messaggiDi(corpo).map((m) => [m.id, m.tipo, m.testo, m.mediaId, m.inoltrato]),
    [
      ["m1", "testo", "ho speso 12 euro", null, false],
      ["m2", "audio", "", "media9", false],
      ["m3", "immagine", "segna", "x", false],
      ["m4", "altro", "", null, false],
      ["m5", "testo", "Ci vediamo giovedì alle 20?", null, true],
    ],
  );
  assert.equal(soloCifre("+39 333 123 4567"), "393331234567");
  assert.deepEqual(messaggiDi({}), []);
});

test("i comandi a parole", () => {
  assert.deepEqual(comandoDi("Oggi"), { tipo: "oggi" });
  assert.deepEqual(comandoDi("/oggi"), { tipo: "oggi" });
  assert.deepEqual(comandoDi("/podcast"), { tipo: "podcast" });
  assert.deepEqual(comandoDi("briefing vocale"), { tipo: "podcast" });
  assert.deepEqual(comandoDi("/agenti"), { tipo: "agenti" });
  assert.deepEqual(comandoDi("agenti"), { tipo: "agenti" });
  assert.deepEqual(comandoDi("/bot"), { tipo: "agenti" });
  assert.deepEqual(comandoDi("/doc"), { tipo: "docs" });
  assert.deepEqual(comandoDi("documenti"), { tipo: "docs" });
  assert.deepEqual(comandoDi("/voli"), { tipo: "voli" });
  assert.deepEqual(comandoDi("voli"), { tipo: "voli" });
  assert.deepEqual(comandoDi("check-in"), { tipo: "voli" });
  assert.deepEqual(comandoDi("/mail"), { tipo: "mail" });
  assert.deepEqual(comandoDi("/posta"), { tipo: "mail" });
  assert.equal(comandoDi("mail"), null, "senza barra passa dal chiarimento intelligente");
  assert.deepEqual(comandoDi("spesa latte, uova e pane"), { tipo: "spesa", cose: ["latte", "uova", "pane"] });
  assert.deepEqual(comandoDi("spesa"), { tipo: "spesa", cose: [] });
  assert.deepEqual(comandoDi("peso 82,4"), { tipo: "peso", kg: 82.4 });
  assert.deepEqual(comandoDi("/incarichi"), { tipo: "incarichi" });
  assert.deepEqual(comandoDi("tieni d'occhio"), { tipo: "incarichi" });
  assert.deepEqual(comandoDi("ok intendevo incarichi, tipo tieni d’occhio"), { tipo: "incarichi" });
  assert.deepEqual(comandoDi("tieni d'occhio i Coldplay"), { tipo: "tieni_docchio", cosa: "Coldplay" });
  assert.deepEqual(comandoDi("aggiungi a tieni d'occhio Artista Esempio tour 2027"), { tipo: "tieni_docchio", cosa: "Artista Esempio tour 2027" });
  assert.deepEqual(comandoDi("monitora Inter-Roma"), { tipo: "tieni_docchio", cosa: "Inter-Roma" });
  assert.equal(comandoDi("task, chiedere a jarvis di tenere d'occhio i coldplay"), null, "un task esplicito non attiva il comando");
  assert.equal(comandoDi("oggi ho speso 10 euro"), null, "una frase che inizia con oggi non è il comando");
  assert.equal(comandoDi("ho fatto la spesa"), null);
});

test("la risposta a una cattura", () => {
  assert.equal(rispostaCattura({ destinazione: "finanze", titolo: "Pizza 12 €" }), "✅ Soldi: Pizza 12 €");
  assert.match(rispostaCattura({ destinazione: "task", titolo: "Chiamare Marco", sicurezza: "bassa" }), /non ne sono sicuro/);
  assert.equal(rispostaCattura({ azione: "elimina", trovato: true, titolo: "Dentista" }), "🗑 Eliminato: «Dentista»");
  assert.match(rispostaCattura(null), /riprova/);
  assert.equal(accorcia("x".repeat(5000)).length, 3900);
});

test("la chiave di Meta va solo verso indirizzi di Meta", async () => {
  const { indirizzoDiMeta } = await import("../lib/whatsappTesti.js");
  assert.equal(indirizzoDiMeta("https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1"), true);
  assert.equal(indirizzoDiMeta("https://evil.com/fbsbx.com"), false);
  assert.equal(indirizzoDiMeta("https://fbsbx.com.evil.com/x"), false);
  assert.equal(indirizzoDiMeta("http://lookaside.fbsbx.com/x"), false, "solo https");
  assert.equal(indirizzoDiMeta("non un url"), false);
});

// ── strada Twilio ──
import { messaggioTwilio, pezziTwilio, indirizzoDiTwilio, firmaTwilioValida } from "../lib/whatsappTesti.js";

test("Twilio: la firma su indirizzo + modulo ordinato (esempio della documentazione di Twilio)", () => {
  // esempio ufficiale: token 12345, firma attesa "0/KCTR6DLpKmkAf8muzZqo1nDgQ="
  const url = "https://mycompany.com/myapp.php?foo=1&bar=2";
  const p = new URLSearchParams({ CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" });
  assert.equal(firmaTwilioValida(url, p, "0/KCTR6DLpKmkAf8muzZqo1nDgQ=", "12345"), true);
  assert.equal(firmaTwilioValida(url, p, "0/KCTR6DLpKmkAf8muzZqo1nDgQ=", "altro"), false);
  assert.equal(firmaTwilioValida(url + "x", p, "0/KCTR6DLpKmkAf8muzZqo1nDgQ=", "12345"), false);
  assert.equal(firmaTwilioValida(url, p, "", "12345"), false);
  assert.equal(firmaTwilioValida(url, p, "0/KCTR6DLpKmkAf8muzZqo1nDgQ=", ""), false);
});

test("Twilio: un messaggio diventa come quelli di Meta", () => {
  assert.deepEqual(messaggioTwilio(new URLSearchParams({ MessageSid: "SM1", From: "whatsapp:+393331234567", Body: "ho speso 3 euro", NumMedia: "0" })),
    { id: "SM1", da: "393331234567", tipo: "testo", testo: "ho speso 3 euro", mediaUrl: null, mimeType: null, inoltrato: false, quando: null });
  const voce = messaggioTwilio({ MessageSid: "SM2", From: "whatsapp:+393331234567", Body: "", NumMedia: "1", MediaContentType0: "audio/ogg", MediaUrl0: "https://api.twilio.com/x" });
  assert.equal(voce.tipo, "audio");
  assert.equal(voce.mediaUrl, "https://api.twilio.com/x");
  assert.equal(messaggioTwilio({ MessageSid: "SM3", NumMedia: "1", MediaContentType0: "image/jpeg", MediaUrl0: "https://api.twilio.com/y" }).tipo, "immagine");
  assert.equal(messaggioTwilio({ MessageSid: "SM4", NumMedia: "1", MediaContentType0: "application/pdf", MediaUrl0: "https://api.twilio.com/z" }).tipo, "altro");
  assert.equal(messaggioTwilio({}), null);
});

test("Twilio: i testi lunghi in pezzi sotto i 1600 caratteri, senza perdere nulla", () => {
  assert.deepEqual(pezziTwilio("ciao"), ["ciao"]);
  assert.deepEqual(pezziTwilio(""), [""]);
  const lungo = Array.from({ length: 120 }, (_, i) => `riga numero ${i} con un po' di testo`).join("\n");
  const pezzi = pezziTwilio(lungo);
  assert.ok(pezzi.length > 1);
  assert.ok(pezzi.every((x) => x.length <= 1500));
  assert.equal(pezzi.join("\n"), lungo);
  assert.ok(pezziTwilio("x".repeat(4000)).every((x) => x.length <= 1500));
});

test("Twilio: le chiavi vanno solo a api.twilio.com", () => {
  assert.equal(indirizzoDiTwilio("https://api.twilio.com/2010-04-01/Accounts/AC1/Messages/MM1/Media/ME1"), true);
  assert.equal(indirizzoDiTwilio("http://api.twilio.com/x"), false);
  assert.equal(indirizzoDiTwilio("https://api.twilio.com.cattivo.it/x"), false);
  assert.equal(indirizzoDiTwilio("https://cattivo.it/api.twilio.com"), false);
  assert.equal(indirizzoDiTwilio("non un indirizzo"), false);
});

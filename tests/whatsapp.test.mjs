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
      { id: "m3", from: "393331234567", type: "image", image: { id: "x" }, timestamp: "1764850020" },
    ],
  } }] }] };
  assert.deepEqual(messaggiDi(corpo).map((m) => [m.id, m.tipo, m.testo, m.mediaId]), [["m1", "testo", "ho speso 12 euro", null], ["m2", "audio", "", "media9"], ["m3", "altro", "", null]]);
  assert.equal(soloCifre("+39 333 123 4567"), "393331234567");
  assert.deepEqual(messaggiDi({}), []);
});

test("i comandi a parole", () => {
  assert.deepEqual(comandoDi("Oggi"), { tipo: "oggi" });
  assert.deepEqual(comandoDi("/oggi"), { tipo: "oggi" });
  assert.deepEqual(comandoDi("spesa latte, uova e pane"), { tipo: "spesa", cose: ["latte", "uova", "pane"] });
  assert.deepEqual(comandoDi("spesa"), { tipo: "spesa", cose: [] });
  assert.deepEqual(comandoDi("peso 82,4"), { tipo: "peso", kg: 82.4 });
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

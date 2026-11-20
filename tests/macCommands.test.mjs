import { test } from "node:test";
import assert from "node:assert/strict";
import { validateMacCommand, describeMacCommand, execFor, MAC_COMMANDS } from "../lib/macCommands.js";

test("i comandi validi passano, normalizzati", () => {
  assert.deepEqual(validateMacCommand({ comando: "apri_app", argomento: "  Spotify " }), { comando: "apri_app", argomento: "Spotify" });
  assert.deepEqual(validateMacCommand({ comando: "musica", argomento: "play_pausa" }), { comando: "musica", argomento: "play_pausa" });
  assert.deepEqual(validateMacCommand({ comando: "volume", argomento: 35 }), { comando: "volume", argomento: "35" });
  assert.deepEqual(validateMacCommand({ comando: "comando_rapido", argomento: "Modalità Cinema (sera)" }), { comando: "comando_rapido", argomento: "Modalità Cinema (sera)" });
  assert.deepEqual(validateMacCommand({ comando: "notifica", argomento: "Chiama Marco — è l'ora ☎️" }), { comando: "notifica", argomento: "Chiama Marco — è l'ora ☎️" });
});

test("fuori lista o argomenti strani: rifiutati", () => {
  for (const bad of [
    { comando: "rm", argomento: "-rf /" }, { comando: "shell", argomento: "ls" }, { comando: "", argomento: "" }, null, undefined, {},
    { comando: "apri_app", argomento: "Safari; rm -rf ~" }, { comando: "apri_app", argomento: "$(whoami)" }, { comando: "apri_app", argomento: "a`b`" },
    { comando: "apri_app", argomento: "a\nb" }, { comando: "apri_app", argomento: "a|b" }, { comando: "apri_app", argomento: "../../x" }, { comando: "apri_app", argomento: "" },
    { comando: "apri_app", argomento: "x".repeat(61) }, { comando: "comando_rapido", argomento: 'x"; do shell script "id' },
    { comando: "musica", argomento: "stop" }, { comando: "volume", argomento: "101" }, { comando: "volume", argomento: "-5" }, { comando: "volume", argomento: "50; say hi" },
    { comando: "notifica", argomento: "" }, { comando: "notifica", argomento: "x".repeat(121) }, { comando: "notifica", argomento: "riga\u0000nulla" },
  ]) assert.equal(validateMacCommand(bad), null, JSON.stringify(bad));
});

test("l'esecuzione non passa mai da una shell e non incolla il testo nei comandi", () => {
  const apri = execFor({ comando: "apri_app", argomento: "Spotify" });
  assert.deepEqual(apri, { file: "open", args: ["-a", "Spotify"] });
  assert.deepEqual(execFor({ comando: "comando_rapido", argomento: "Cinema" }), { file: "shortcuts", args: ["run", "Cinema"] });
  assert.deepEqual(execFor({ comando: "volume", argomento: "40" }), { file: "osascript", args: ["-e", "set volume output volume 40"] });
});

test("la notifica con testo qualunque lo passa come argomento separato", () => {
  const n = execFor({ comando: "notifica", argomento: 'Ciao "Marco" & $(id)' });
  assert.equal(n.file, "osascript");
  assert.equal(n.args.at(-1), 'Ciao "Marco" & $(id)');
  assert.ok(!n.args.slice(0, -1).some((a) => a.includes("Marco") || a.includes("$(id)")));
});

test("musica sceglie l'app e non accetta altro", () => {
  assert.equal(execFor({ comando: "musica", argomento: "prossima" }).args[1], 'tell application "Music" to next track');
  assert.equal(execFor({ comando: "musica", argomento: "play_pausa" }, { musicApp: "Spotify" }).args[1], 'tell application "Spotify" to playpause');
  assert.equal(execFor({ comando: "musica", argomento: "play_pausa" }, { musicApp: 'Evil" to quit' }).args[1], 'tell application "Music" to playpause');
  assert.equal(execFor({ comando: "formatta" }), null);
});

test("ogni comando ha una frase da mostrare sul pulsante e una descrizione", () => {
  assert.equal(describeMacCommand({ comando: "volume", argomento: "30" }), "Sul Mac: volume al 30%");
  assert.match(describeMacCommand({ comando: "apri_app", argomento: "Safari" }), /apri Safari/);
  for (const k of Object.keys(MAC_COMMANDS)) assert.ok(MAC_COMMANDS[k].descrizione && MAC_COMMANDS[k].argomento, k);
});

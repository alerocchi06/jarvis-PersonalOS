import { APP } from "./app.js";
// Il programma che gira dentro Scriptable (app gratuita per iPhone) e disegna
// i widget. Servito da /api/widget/script, così si aggiorna da solo senza
// ricopiarlo ogni volta. Scritto senza backtick: sta dentro una stringa.
export const WIDGET_SCRIPT = String.raw`
// BASE e T arrivano dallo script d'avvio.
var data = null;
try {
  data = await new Request(BASE + "/api/widget?t=" + encodeURIComponent(T) + (typeof MONEY !== "undefined" && MONEY ? "&money=1" : "")).loadJSON();
} catch (e) {}

var family = config.widgetFamily || "medium";
var w = new ListWidget();
w.backgroundColor = new Color("#0d0f1e");
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
w.setPadding(12, 14, 12, 14);

var ORANGE = new Color("#f2b431");
var DIM = new Color("#949aa2");
var WHITE = Color.white();

function line(parent, text, size, color, weight, lines) {
  var t = parent.addText(String(text));
  t.font = weight ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color || WHITE;
  t.lineLimit = lines || 1;
  return t;
}
function when(dateStr, timeStr) {
  var d = new Date(dateStr + "T" + (timeStr || "00:00:00"));
  var day = d.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
  var time = timeStr ? d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "";
  return time ? day + " " + time : day;
}
function whenIso(iso) {
  var d = new Date(iso);
  var sameDay = d.toDateString() === new Date().toDateString();
  var day = sameDay ? "oggi" : d.toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
  return day + " " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
}
function short(name) { return name ? name.replace(/^(Scuderia|FC|AS|SS|US) /, "") : ""; }

if (!data || data.error) {
  line(w, "${APP.nome}", 14, ORANGE, true);
  line(w, "Non riesco a leggere i dati", 12, DIM, false, 2);
} else if (family === "accessoryInline") {
  if (data.event) line(w, whenIso(data.event.start).replace("oggi ", "") + " " + data.event.title, 12);
  else if (data.match) line(w, short(data.match.home) + "-" + short(data.match.away), 12);
  else line(w, data.kcal + " kcal", 12);
} else if (family === "accessoryCircular") {
  var pct = data.kcalGoal ? Math.min(100, Math.round((data.kcal / data.kcalGoal) * 100)) : null;
  line(w, pct != null ? pct + "%" : String(data.tasksOpen), 18, WHITE, true);
  line(w, pct != null ? "kcal" : "task", 9, DIM);
} else if (family === "accessoryRectangular") {
  w.setPadding(0, 0, 0, 0);
  if (data.event) line(w, whenIso(data.event.start) + " " + data.event.title, 12, WHITE, true);
  else line(w, "Nessun impegno", 12, WHITE, true);
  if (data.match) line(w, short(data.match.home) + "-" + short(data.match.away) + " " + when(data.match.date, data.match.time), 11);
  line(w, data.kcal + (data.kcalGoal ? "/" + data.kcalGoal : "") + " kcal · " + data.habitsDone + "/" + data.habitsTotal + " abitudini", 11);
} else if (family === "small") {
  line(w, "Oggi", 12, ORANGE, true);
  line(w, data.kcal + (data.kcalGoal ? " / " + data.kcalGoal : "") + " kcal", 15, WHITE, true);
  line(w, data.habitsDone + "/" + data.habitsTotal + " abitudini", 12, DIM);
  w.addSpacer(6);
  if (data.event) { line(w, whenIso(data.event.start), 11, ORANGE); line(w, data.event.title, 13, WHITE, true, 2); }
  else if (data.task) line(w, data.task.title, 13, WHITE, true, 3);
  else line(w, "Niente in programma", 12, DIM);
} else {
  var row = w.addStack();
  row.layoutHorizontally();
  var left = row.addStack(); left.layoutVertically();
  row.addSpacer(14);
  var right = row.addStack(); right.layoutVertically();

  line(left, "Ciao " + (data.name || ""), 13, ORANGE, true);
  left.addSpacer(4);
  if (data.event) { line(left, whenIso(data.event.start), 10, ORANGE); line(left, data.event.title, 13, WHITE, true, 2); }
  else line(left, "Nessun impegno", 12, DIM);
  left.addSpacer(6);
  if (data.task) { line(left, data.task.urgent ? "In ritardo" : "Da fare", 10, data.task.urgent ? new Color("#ff6b6b") : DIM); line(left, data.task.title, 12, WHITE, false, 2); }
  left.addSpacer(6);
  line(left, data.kcal + (data.kcalGoal ? "/" + data.kcalGoal : "") + " kcal · " + data.habitsDone + "/" + data.habitsTotal + " abitudini", 10, DIM, false, 2);
  if (typeof data.spent === "number") line(left, "Speso oggi: " + data.spent + " €", 10, DIM);

  if (data.match) {
    line(right, "Partita", 10, ORANGE, true);
    line(right, short(data.match.home) + " - " + short(data.match.away), 13, WHITE, true, 2);
    line(right, when(data.match.date, data.match.time), 11, DIM);
    right.addSpacer(8);
  }
  if (data.f1) {
    line(right, "F1", 10, ORANGE, true);
    line(right, data.f1.name, 12, WHITE, true, 2);
    line(right, when(data.f1.date, data.f1.time), 11, DIM);
  }
}

w.url = BASE;
if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
`;

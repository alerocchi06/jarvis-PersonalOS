// La frase grande in cima alla Home: una riga che dice come sarà la giornata, scritta da codice
// (nessuna AI, nessuna chiamata). Pura: le ore e i dati arrivano da fuori.
const unoDue = (n, uno, piu) => (n === 1 ? `1 ${uno}` : `${n} ${piu}`);

// eventi: [{ title, start, allDay }] di oggi, già ordinati; task: quanti da fare oggi; studio: voci di studio di oggi;
// carte: carte del ripasso da fare; pioggia: "18:00" o null; oraImpegno(e) → "18:30".
export function fraseDelGiorno({ eventi = [], task = 0, ritardo = 0, studio = [], carte = 0, pioggia = null, oraImpegno = () => "" } = {}) {
  const parti = [];
  const cose = [];
  if (eventi.length) cose.push(unoDue(eventi.length, "impegno", "impegni"));
  if (task) cose.push(unoDue(task, "task", "task"));
  if (!cose.length && !studio.length && !carte) return pioggia ? `Giornata libera. Pioverà verso le ${pioggia.replace(/^0/, "").replace(":00", "")}.` : "Giornata libera: niente in agenda e nessun task.";
  if (cose.length) parti.push(`Oggi hai ${cose.join(" e ")}.`);
  const primo = eventi[0];
  if (primo && !primo.allDay) parti.push(`Il primo è alle ${oraImpegno(primo)}.`);
  if (ritardo) parti.push(`${unoDue(ritardo, "task è", "task sono")} in ritardo.`.replace("1 task è", "Un task è").replace(/^(\d+) task sono/, "$1 task sono"));
  if (studio.length) parti.push(`Studio: ${studio[0].split(" (")[0].replace(/^([^:]+): (.)/, (m, a, b) => `${a}, ${b.toLowerCase()}`)}${studio.length > 1 ? ", e altro" : ""}.`);
  else if (carte) parti.push(`${unoDue(carte, "carta", "carte")} da ripassare.`);
  if (pioggia) parti.push(`Pioverà verso le ${pioggia.replace(/^0/, "").replace(":00", "")}.`);
  return parti.join(" ");
}

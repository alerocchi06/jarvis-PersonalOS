import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium-min";

// Rispecchia esattamente i passi fatti a mano la prima volta (verificati
// dal vivo su eossushi.myrestoo.net) — party size, data, pranzo/cena,
// l'orario esatto tra quelli mostrati come disponibili in quel momento
// (non prima: solo Restoo lo sa), poi i dati di contatto e la conferma.
// Scritta per il template Restoo standard — non per qualunque sito di
// prenotazione, per questo Jarvis prova l'automatica solo sui ristoranti
// registrati a mano (vedi lib/store.js, restaurants).
const CHROMIUM_PACK_URL = "https://github.com/Sparticuz/chromium/releases/download/v149.0.0/chromium-v149.0.0-pack.x64.tar";

async function clickByText(page, selector, text) {
  const handle = await page.evaluateHandle(
    (sel, txt) => Array.from(document.querySelectorAll(sel)).find((el) => el.textContent.trim().includes(txt)),
    selector,
    text
  );
  const element = handle.asElement();
  if (!element) {
    await handle.dispose();
    return false;
  }
  await element.click();
  await handle.dispose();
  return true;
}

// Persone/data/orario del turno/orario esatto sono tutti la stessa cosa
// nel template Restoo: un contenitore .btn (a volte <label>, a volte
// <div>, mai <button>) — verificato dal vivo sulla pagina reale, non
// indovinato. Il pulsante della data contiene PIÙ testi insieme (giorno
// della settimana, numero, mese — es. "MER 9 SET"), non solo il numero:
// cercare il testo esatto sull'intero .btn non funziona mai. Si cerca
// invece la foglia (l'elemento più interno, senza figli) con quel testo
// esatto, poi si clicca il .btn che la contiene. Più istanze con lo
// stesso testo esistono nascoste nel DOM (un set per ogni data del
// carosello, per esempio): solo quella visibile è quella giusta.
async function clickVisibleBtnByText(page, text, { exact = true } = {}) {
  return page.evaluate(
    (txt, isExact) => {
      const leaves = Array.from(document.querySelectorAll(".btn *")).filter((el) => el.children.length === 0);
      const match = leaves.find((el) => {
        const btn = el.closest(".btn");
        if (!btn || btn.offsetParent === null) return false;
        const t = el.textContent.trim();
        return isExact ? t === txt : t.includes(txt);
      });
      if (match) {
        match.closest(".btn").click();
        return true;
      }
      return false;
    },
    text,
    exact
  );
}

// Il carosello delle date mostra solo oggi + 5 giorni (verificato dal
// vivo) — oltre quello serve aprire il calendario a griglia dietro il
// pulsante ".js-date-options-show" (una classe dedicata, non un "…"
// generico da indovinare — c'è un "…" identico anche dopo il numero di
// persone, ambiguo da cercare per solo testo). Nel calendario, il giorno
// scelto è un ".picker__day" non disabilitato (i giorni del mese prima o
// dopo quello in vista sono "picker__day--disabled", da scartare).
async function clickDateButton(page, dayText, monthAbbr) {
  const clickAmongDateButtons = () =>
    page.evaluate((txt, mese) => {
      const leaves = Array.from(document.querySelectorAll(".js-date-button *")).filter((el) => el.children.length === 0);
      // anche il mese deve combaciare ("MER 9 SET"): il solo numero sceglieva il 9 di un mese qualsiasi
      const match = leaves.find((el) => {
        const btn = el.closest(".js-date-button");
        return btn?.offsetParent !== null && el.textContent.trim() === txt && btn.textContent.toLowerCase().includes(mese);
      });
      if (match) {
        match.closest(".js-date-button").click();
        return true;
      }
      return false;
    }, dayText, monthAbbr);

  if (await clickAmongDateButtons()) return true;

  const opened = await page.evaluate(() => {
    const more = document.querySelector(".js-date-options-show");
    if (more && more.offsetParent !== null) {
      more.click();
      return true;
    }
    return false;
  });
  if (!opened) return false;
  await new Promise((r) => setTimeout(r, 500));

  // si sfoglia il calendario fino al mese giusto; se non si trova si rinuncia (meglio nessuna prenotazione che una sbagliata)
  for (let i = 0; i < 12; i++) {
    const giusto = await page.evaluate((mese) => {
      const titolo = document.querySelector(".picker__month")?.textContent.trim().toLowerCase() || "";
      if (titolo.startsWith(mese)) return true;
      document.querySelector(".picker__nav--next")?.click();
      return false;
    }, monthAbbr);
    if (giusto) break;
    if (i === 11) return false;
    await new Promise((r) => setTimeout(r, 200));
  }

  return page.evaluate((txt) => {
    const day = Array.from(document.querySelectorAll(".picker__day")).find(
      (d) => !d.classList.contains("picker__day--disabled") && d.textContent.trim() === txt
    );
    if (day) {
      day.click();
      return true;
    }
    return false;
  }, dayText);
}

async function fillByLabel(page, placeholder, value) {
  const handle = await page.evaluateHandle(
    (ph) => document.querySelector(`input[placeholder="${ph}"]`),
    placeholder
  );
  const element = handle.asElement();
  if (!element) {
    await handle.dispose();
    return false;
  }
  await element.click({ clickCount: 3 });
  await element.type(value, { delay: 20 });
  await handle.dispose();
  return true;
}

// Ritorna { ok: true, confermato: "..." } oppure { ok: false, motivo: "..." }
// — non lancia mai, chi chiama decide cosa dire su Telegram in entrambi i
// casi (compresi i link di ripiego se fallisce).
export async function executeRestooBooking({ restooUrl, partySize, dateTime, name, email, phone }) {
  // Un tentativo reale è finito ucciso a metà dal timeout della funzione
  // (60s, prima di questo commento) senza che il log a fine funzione
  // potesse mai scrivere niente — questi segnano il tempo passato ad ogni
  // passaggio, così anche un timeout futuro lascia capire dove si è
  // fermato invece di sparire nel nulla.
  const t0 = Date.now();
  const mark = (label) => console.error(`restooBooking: ${label} a +${Date.now() - t0}ms`);

  let browser;
  try {
    chromium.setGraphicsMode = false;
    browser = await puppeteer.launch({
      args: await puppeteer.defaultArgs({ args: chromium.args, headless: "shell" }),
      executablePath: await chromium.executablePath(CHROMIUM_PACK_URL),
      headless: "shell",
      defaultViewport: { width: 1280, height: 900 },
    });
    mark("browser lanciato");
    const page = await browser.newPage();
    // Restoo sceglie la lingua dall'intestazione Accept-Language del
    // browser, non da dove gira il server — un ?lang=it nell'indirizzo non
    // bastava (vista comunque in spagnolo durante un test da qui).
    // "Continuare"/"Confermare prenotazione" sotto sono cercati in
    // italiano: senza questa intestazione quei testi non esisterebbero.
    await page.setExtraHTTPHeaders({ "Accept-Language": "it-IT,it;q=0.9" });
    await page.goto(restooUrl, { waitUntil: "networkidle2", timeout: 30000 });
    // networkidle2 basta per il caricamento della pagina, ma il widget di
    // prenotazione (un'app dentro l'app) può finire di disegnarsi un
    // istante dopo — un secondo di margine prima del primo clic, qui
    // sola volta, non ha lo stesso rimedio di waitForNetworkIdle sotto.
    await new Promise((r) => setTimeout(r, 1000));
    mark("pagina caricata");

    // getDate()/getHours() leggono nel fuso orario del runtime, non
    // dell'utente — su Vercel il runtime è UTC, quindi "le 20 a Roma"
    // (fuso +2) diventava "le 18" per il codice, un buco scoperto solo
    // provando davvero (le 20:00 sono nel turno cena, le 18:00 no,
    // "disponibilità non trovata" ma per il motivo sbagliato). Le parti
    // qui sotto vanno estratte esplicitamente nel fuso dell'utente.
    const target = new Date(dateTime);
    const tz = process.env.USER_TIMEZONE || "Europe/Rome";
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      day: "numeric",
      month: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(target);
    const partsMap = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const day = partsMap.day.padStart(2, "0");
    const monthNames = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
    const monthAbbr = monthNames[Number(partsMap.month) - 1];
    const hour = Number(partsMap.hour);
    const timeLabel = `${partsMap.hour}:${partsMap.minute}`;

    // Persone: span dentro un .btn (js-people-button), testo esatto.
    // Cambiare il numero di persone fa ricontrollare la disponibilità
    // (chiamata di rete vera, vista nel nome della classe
    // js-check-booking-availability) — aspettare la rete, non un tempo
    // fisso a caso, altrimenti si clicca sulla data prima che le date
    // disponibili si siano aggiornate per il nuovo numero di persone.
    const partyOk = await clickVisibleBtnByText(page, String(partySize));
    if (!partyOk) return { ok: false, motivo: `non ho trovato l'opzione per ${partySize} persone` };
    await page.waitForNetworkIdle({ timeout: 8000 }).catch(() => {});
    mark("persone selezionate");

    // Data: se il giorno non è tra quelli mostrati di default, prova a
    // espandere il carosello prima di arrendersi (vedi clickDateButton).
    const dateOk = await clickDateButton(page, String(Number(day)), monthAbbr);
    if (!dateOk) return { ok: false, motivo: `non ho trovato il giorno ${day} ${monthAbbr} tra le date disponibili` };
    await page.waitForNetworkIdle({ timeout: 8000 }).catch(() => {});
    mark("data selezionata");

    // Pranzo/cena (js-service-button): il testo include l'intervallo
    // orario, non un numero esatto — match parziale, poi si controlla
    // quale intervallo contiene l'ora richiesta.
    const serviceOk = await page.evaluate((h) => {
      const btns = Array.from(document.querySelectorAll(".btn"));
      for (const b of btns) {
        if (b.offsetParent === null) continue;
        const m = b.textContent.match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
        if (m) {
          const start = Number(m[1]) + Number(m[2]) / 60;
          const end = Number(m[3]) + Number(m[4]) / 60;
          if (h >= Math.floor(start) - 1 && h <= Math.ceil(end)) {
            b.click();
            return true;
          }
        }
      }
      return false;
    }, hour);
    if (!serviceOk) return { ok: false, motivo: "non ho trovato un turno (pranzo/cena) che copra quell'orario" };
    await page.waitForNetworkIdle({ timeout: 8000 }).catch(() => {});
    mark("turno selezionato");

    const continued = await clickByText(page, "button", "Continuare");
    if (!continued) return { ok: false, motivo: "non ho trovato il pulsante \"Continuare\"" };
    await page.waitForNetworkIdle({ timeout: 10000 }).catch(() => {});
    mark("continuare cliccato");

    // L'orario esatto (js-select-datetime, un <label>) — solo qui si vede
    // la disponibilità vera, non prima.
    const slotOk = await clickVisibleBtnByText(page, timeLabel);
    if (!slotOk) {
      return { ok: false, motivo: `le ${timeLabel} non risultano disponibili in questo momento su Restoo` };
    }
    await page.waitForNetworkIdle({ timeout: 10000 }).catch(() => {});
    mark("orario selezionato");

    const nameOk = await fillByLabel(page, "Nome completo", name || "");
    const emailOk = await fillByLabel(page, "Email", email || "");
    const phoneOk = await fillByLabel(page, "Telefono", phone || "");
    if (!nameOk || !emailOk || !phoneOk) {
      return { ok: false, motivo: "il modulo dati personali non ha i campi attesi (nome/email/telefono)" };
    }
    mark("dati personali compilati");

    // Solo la spunta obbligatoria (condizioni d'uso) — mai quelle
    // facoltative (marketing, ricorda i dati): come fatto a mano.
    const consentOk = await page.evaluate(() => {
      const box = Array.from(document.querySelectorAll('input[type="checkbox"]')).find((c) =>
        (c.closest("label")?.textContent || "").includes("Condizioni d'Uso")
      );
      if (box && !box.checked) {
        box.click();
        return true;
      }
      return Boolean(box);
    });
    if (!consentOk) return { ok: false, motivo: "non ho trovato la casella delle condizioni d'uso" };

    // Questo passaggio (l'invio vero) è rimasto inaffidabile più a lungo
    // di ogni altro in questo file, dopo aver corretto selettori, lingua,
    // fuso orario e maiuscole: il clic parte, nessun errore compare, ma
    // a volte non arriva nemmeno la conferma. L'ipotesi più concreta è un
    // controllo anti-bot lato Restoo che distingue un browser pilotato
    // da codice da uno vero — ma verificarla richiederebbe aggirare
    // proprio quel controllo, cosa che scelgo di non fare qui, anche per
    // una prenotazione vera richiesta dall'utente: il meccanismo sarebbe
    // lo stesso di un'elusione vera e propria, a prescindere dall'intento
    // buono di chi lo userebbe. Se questo passaggio continua a fallire,
    // il limite è di Restoo stesso, non risolvibile da qui — restano i
    // link di ripiego (Maps/OpenTable), mai un buco totale.
    const confirmed = await clickByText(page, "button", "Confermare prenotazione");
    if (!confirmed) return { ok: false, motivo: "non ho trovato il pulsante finale di conferma" };
    mark("invio cliccato");
    await page.waitForNetworkIdle({ timeout: 10000 }).catch(() => {});
    mark("rete tornata a riposo dopo l'invio");
    // Un margine oltre waitForNetworkIdle: un tentativo reale è fallito
    // qui una volta senza errore visibile né conferma — può darsi che la
    // pagina finale impieghi più di quanto waitForNetworkIdle aspetti da
    // sola (un redirect o un'animazione dopo l'ultima chiamata di rete).
    await new Promise((r) => setTimeout(r, 2000));

    // Il sito scrive "PRENOTAZIONE È CONFERMATA" in maiuscolo (come i suoi
    // altri titoli) — un confronto sensibile alle maiuscole qui avrebbe
    // segnalato un fallimento su una prenotazione in realtà andata a buon
    // fine (successo già capitato una volta, scoperto solo dopo). Anche
    // il modulo dati sparito è un secondo segnale: la pagina di conferma
    // non ha più il campo "Nome completo".
    const pageState = await page.evaluate(() => ({
      text: document.body.innerText.slice(0, 500),
      hasNameField: Boolean(document.querySelector('input[placeholder="Nome completo"]')),
    }));
    const successText = pageState.text.toLowerCase().includes("prenotazione è confermata");
    // il modulo sparito da solo non basta: anche una pagina di errore non ha quel campo
    const success = successText || (!pageState.hasNameField && /confermat|prenotazione ricevuta/i.test(pageState.text));
    // Non torna mai nei dati mandati su Telegram (solo un log server, per
    // capire un fallimento senza dover rifare un altro tentativo vero) —
    // vedi i log di Vercel dopo un esito inatteso.
    console.error("restooBooking: stato dopo l'invio:", JSON.stringify({ url: page.url(), successText, hasNameField: pageState.hasNameField, text: pageState.text }));
    if (!success) return { ok: false, motivo: "il sito non ha mostrato la conferma attesa dopo l'invio" };

    return { ok: true };
  } catch (error) {
    return { ok: false, motivo: `errore imprevisto: ${error.message}` };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

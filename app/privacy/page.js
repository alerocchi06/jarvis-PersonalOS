import { APP } from "@/lib/app";

// Pagina pubblica sulla privacy (7 dic 2026): Google la richiede per togliere l'app dallo stato "Test", dove il permesso di Gmail
// scade ogni 7 giorni. Visibile senza accesso (proxy.js). Niente nomi né indirizzi: deve descrivere solo quello che l'app fa.
export const metadata = { title: `${APP.nome} · Privacy` };

export default function Privacy() {
  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "40px 20px", lineHeight: 1.6 }}>
      <h1>{APP.nome} · Privacy</h1>
      <p>{APP.nome} è un&apos;app personale, a uso privato: la usa solo il suo proprietario e non si può creare un account.</p>

      <h2>Quali dati Google usa</h2>
      <ul>
        <li><b>Gmail, in sola lettura:</b> per trovare biglietti e prenotazioni, fare il riepilogo della posta, segnalare le mail urgenti e rispondere alle domande del proprietario. L&apos;app non modifica e non cancella messaggi.</li>
        <li><b>Calendario (eventi):</b> per leggere e aggiungere gli appuntamenti del proprietario.</li>
      </ul>

      <h2>Dove finiscono</h2>
      <ul>
        <li>Il permesso di accesso e le informazioni ricavate (per esempio un appuntamento o un biglietto) sono salvati nel database privato dell&apos;app.</li>
        <li>Per leggere e riassumere i messaggi, il loro testo può essere elaborato da fornitori di intelligenza artificiale (Anthropic e Groq), solo per svolgere quella richiesta.</li>
        <li>I dati non vengono venduti, non servono per pubblicità e non sono condivisi con altri.</li>
      </ul>

      <h2>Come togliere l&apos;accesso</h2>
      <p>In qualsiasi momento dalle impostazioni dell&apos;app, oppure dalla pagina <a href="https://myaccount.google.com/permissions">Autorizzazioni dell&apos;account Google</a>. Per cancellare i dati salvati o per domande, scrivi all&apos;indirizzo di assistenza indicato nella schermata di consenso di Google.</p>
      <p><a href="/informazioni">Che cos&apos;è {APP.nome}</a></p>
    </main>
  );
}

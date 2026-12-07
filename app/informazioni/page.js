import { APP } from "@/lib/app";

// La pagina di presentazione che Google richiede insieme a quella sulla privacy (app/privacy). Visibile senza accesso (proxy.js).
export const metadata = { title: `${APP.nome} · Che cos'è` };

export default function Informazioni() {
  return (
    <main style={{ maxWidth: 680, margin: "0 auto", padding: "40px 20px", lineHeight: 1.6 }}>
      <h1>{APP.nome}</h1>
      <p>{APP.nome} è un assistente personale a uso privato: raccoglie in un posto solo impegni, cose da fare, studio, soldi e salute del suo proprietario.</p>
      <p>Se colleghi Gmail, legge la posta (senza modificarla) per trovare biglietti, riassumere i messaggi e segnalare quelli urgenti.</p>
      <p><a href="/privacy">Privacy</a> · <a href="/login">Entra</a></p>
    </main>
  );
}

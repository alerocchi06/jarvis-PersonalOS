import Link from "next/link";
import { APP } from "@/lib/app";

// Senza questo file, un indirizzo sbagliato mostrava la 404 generica di
// Next — nessun marchio, stile diverso da tutto il resto dell'app.
export default function NotFound() {
  return (
    <div className="state-page">
      <div className="state-card">
        <div className="state-brand">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2L2 7l10 5 10-5-10-5z" />
            <path d="M2 17l10 5 10-5" />
            <path d="M2 12l10 5 10-5" />
          </svg>
          {APP.nome}
        </div>
        <div className="state-title">Pagina non trovata</div>
        <div className="state-body">Questo indirizzo non esiste, o è stato spostato.</div>
        <div className="state-actions">
          <Link href="/">Torna alla Home</Link>
        </div>
      </div>
    </div>
  );
}

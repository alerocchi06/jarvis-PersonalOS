"use client";

import { useEffect, useRef, useState } from "react";
import { cachedFetch } from "@/lib/fetchCache";
import { notifyCapture } from "@/lib/useAutoRefresh";
import { salvaCampoProfilo } from "@/lib/profiloSalva";
import { unisciElenco } from "@/lib/unisciElenco";
import { avvisaNonSalvato } from "@/lib/avviso";

// Libri in lettura o da leggere — un dominio nuovo, non sovrapposto a
// Memoria (note/idee) né a Obiettivi (traguardi, non un elenco). I dati
// vivono in un solo campo jsonb del profilo (profile.reading —
// migration_041_reading.sql), come university: pochi elementi, niente
// tabella a parte. Nessun promemoria, nessuna notifica — solo
// tracciamento su richiesta, aggiornato quando l'utente tocca qualcosa.

const STATUS_ORDER = ["in-corso", "da-leggere", "finito"];
const STATUS_LABELS = { "da-leggere": "Da leggere", "in-corso": "In corso", finito: "Finiti" };

function BookRow({ book, onStart, onFinish, onReopen, onRemove, onProgress, onRate }) {
  const [editingPages, setEditingPages] = useState(false);
  const [pageDraft, setPageDraft] = useState(String(book.currentPage ?? ""));
  const [totalDraft, setTotalDraft] = useState(String(book.pages ?? ""));

  // book.currentPage: controllo esplicito != null, non un semplice
  // truthy check — a pagina 0 (appena iniziato) "0" è falsy in JS e la
  // barra di progresso spariva sostituita da "segna la pagina".
  const pct = book.pages && book.currentPage != null ? Math.min(100, Math.round((book.currentPage / book.pages) * 100)) : null;

  function saveProgress() {
    setEditingPages(false);
    const page = parseInt(pageDraft, 10);
    const total = parseInt(totalDraft, 10);
    // una scrittura sola: erano due, e la seconda (il totale) rimetteva la pagina di prima
    onProgress(Number.isFinite(page) && page >= 0 ? page : null, Number.isFinite(total) && total > 0 ? total : null);
  }

  return (
    <div className="letture-row">
      <div className="letture-row-main">
        <span className="letture-row-title">{book.title}</span>
        {book.author && <span className="letture-row-author"> — {book.author}</span>}
      </div>
      {book.status === "in-corso" && (
        editingPages ? (
          <form
            className="letture-page-edit"
            onSubmit={(e) => { e.preventDefault(); saveProgress(); }}
            // si salva quando esci dai due campi, non passando dall'uno all'altro (se no il totale non si poteva scrivere)
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) saveProgress(); }}
          >
            <input type="number" min="0" autoFocus placeholder="pag." value={pageDraft} onChange={(e) => setPageDraft(e.target.value)} />
            <span className="dim">/</span>
            <input type="number" min="1" placeholder="tot." value={totalDraft} onChange={(e) => setTotalDraft(e.target.value)} />
            {/* con due campi serve un pulsante di invio, se no il tasto Invio non salva */}
            <button type="submit" hidden />
          </form>
        ) : (
          <button type="button" className="letture-progress" onClick={() => setEditingPages(true)} title="Tocca per segnare a che pagina sei">
            {pct != null ? (
              <>
                <span className="letture-progress-bar"><span style={{ width: `${pct}%` }} /></span>
                <span className="letture-progress-label">{book.currentPage}/{book.pages}</span>
              </>
            ) : (
              <span className="dim">segna la pagina</span>
            )}
          </button>
        )
      )}
      {book.status === "finito" && (
        <div className="letture-rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <span
              key={n}
              className={`letture-star${(book.rating || 0) >= n ? " on" : ""}`}
              role="button"
              tabIndex={0}
              aria-label={`${n} stell${n === 1 ? "a" : "e"}`}
              aria-pressed={(book.rating || 0) >= n}
              onClick={() => onRate(book.rating === n ? null : n)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onRate(book.rating === n ? null : n); } }}
            >
              ★
            </span>
          ))}
        </div>
      )}
      <div className="letture-row-actions">
        {book.status === "da-leggere" && <button type="button" className="letture-action" onClick={onStart}>inizia</button>}
        {book.status === "in-corso" && <button type="button" className="letture-action" onClick={onFinish}>finito</button>}
        {book.status === "finito" && <button type="button" className="letture-action ghost" onClick={onReopen}>riapri</button>}
        <button type="button" className="letture-remove" onClick={onRemove} aria-label={`Togli «${book.title}»`}>✕</button>
      </div>
    </div>
  );
}

export default function CardLetture({ active }) {
  const [books, setBooks] = useState([]);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [saving, setSaving] = useState(false);
  // Stesso schema di CardSpese.js/ScreenCRM.js per "elimina": il libro
  // sparisce subito, per cinque secondi c'è "Annulla" — il salvataggio
  // vero (persist, che scrive su Supabase) parte solo allo scadere.
  const [pendingRemove, setPendingRemove] = useState(null); // { book, timer } | null
  // flushRemove scrive "books meno questo libro" cinque secondi dopo il
  // tocco: nel frattempo un'altra modifica (pagina segnata, voto dato,
  // un'altra rimozione) può essere già successa — un ref, non la
  // variabile "books" chiusa nel momento del tocco, tiene il valore
  // davvero più recente al momento in cui si scrive per davvero.
  const booksRef = useRef(books);
  useEffect(() => {
    booksRef.current = books;
  }, [books]);

  useEffect(() => {
    if (!active) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  function load() {
    // Profilo intero, non ?light=1: reading non è tra le colonne leggere
    // lette ogni 90s da mezza Home — questa scheda lo chiede una volta
    // sola, quando la si apre davvero (stessa regola di university).
    cachedFetch("/api/profile", { ttlMs: 10 * 60 * 1000 })
      .then((d) => setBooks(d.profile?.reading || []))
      .catch(() => {});
  }

  async function persist(next) {
    const previous = books;
    setBooks(next);
    try {
      // solo le differenze (libri tolti, cambiati, nuovi) sopra l'elenco appena riletto (lib/unisciElenco.js): un libro aggiornato
      // da un altro dispositivo non si perde
      setBooks(await salvaCampoProfilo("reading", (freschi) => unisciElenco(previous, next, Array.isArray(freschi) ? freschi : [])));
      notifyCapture();
    } catch {
      setBooks(previous);
      avvisaNonSalvato("il libro");
    }
  }

  async function addBook(e) {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    const book = {
      id: crypto.randomUUID(),
      title: title.trim(),
      author: author.trim() || null,
      status: "da-leggere",
      pages: null,
      currentPage: null,
      startedAt: null,
      finishedAt: null,
      rating: null,
    };
    await persist([...books, book]);
    setTitle("");
    setAuthor("");
    setAdding(false);
    setSaving(false);
  }

  function updateBook(id, patch) {
    persist(books.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }

  function removeBook(id) {
    const book = books.find((b) => b.id === id);
    if (!book) return;
    if (pendingRemove) flushRemove(pendingRemove);
    setBooks((prev) => prev.filter((b) => b.id !== id));
    const timer = setTimeout(() => {
      setPendingRemove((cur) => (cur?.book.id === id ? null : cur));
      flushRemove({ book });
    }, 5000);
    setPendingRemove({ book, timer });
  }
  async function flushRemove({ book, timer }) {
    clearTimeout(timer);
    try {
      // Rimozione diretta sul campo riletto dal server (evita che un `previous` già filtrato resusciti il libro)
      setBooks(await salvaCampoProfilo("reading", (freschi) => (Array.isArray(freschi) ? freschi : []).filter((b) => b.id !== book.id)));
      notifyCapture();
    } catch {
      setBooks((prev) => (prev.some((b) => b.id === book.id) ? prev : [...prev, book]));
      avvisaNonSalvato("il libro");
    }
  }
  function undoRemove() {
    if (!pendingRemove) return;
    clearTimeout(pendingRemove.timer);
    const { book } = pendingRemove;
    setPendingRemove(null);
    if (booksRef.current.some((b) => b.id === book.id)) return;
    // persist(), non solo setBooks: se nel frattempo un'altra modifica
    // (pagina, voto, un altro "inizia"/"finito") ha già scritto lo stato
    // senza questo libro, un semplice ripristino locale lascerebbe il
    // server disallineato — persist riscrive tutto, libro incluso.
    persist([...booksRef.current, book]);
  }
  // Se si chiude o si mette via l'app prima dei cinque secondi, il
  // salvataggio parte subito — altrimenti il libro "tolto" ricomparirebbe
  // al ritorno (persist ottimistico legge lo stato al momento, non quello
  // di quando è scattato il tocco).
  useEffect(() => {
    if (!pendingRemove) return;
    function onHide() {
      if (document.visibilityState !== "hidden") return;
      clearTimeout(pendingRemove.timer);
      flushRemove(pendingRemove);
      setPendingRemove(null);
    }
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      clearTimeout(pendingRemove.timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRemove]);

  // Niente "if (loading) return null": a differenza di questo, le altre
  // card della Home (Spese, Salute, Finanze...) restano visibili da
  // subito con l'intestazione, e si riempiono quando arrivano i dati —
  // sparire del tutto durante il caricamento faceva "saltare dentro" lo
  // slot della card un secondo o due dopo le altre, su rete lenta
  // sembrava un buco nel layout più che un caricamento in corso.

  const groups = STATUS_ORDER.map((status) => ({
    status,
    items: books
      .filter((b) => b.status === status)
      .sort((a, b) => (status === "finito" ? (b.finishedAt || "").localeCompare(a.finishedAt || "") : (a.title || "").localeCompare(b.title || "")),
      ),
  })).filter((g) => g.items.length > 0);

  const finishedThisYear = books.filter(
    (b) => b.status === "finito" && b.finishedAt && new Date(b.finishedAt).getFullYear() === new Date().getFullYear(),
  ).length;

  return (
    <div className="card c6" id="card-letture">
      <div className="card-head">
        <h3 className="card-title">
          Letture
          {finishedThisYear > 0 && <span className="letture-count"> · {finishedThisYear} lett{finishedThisYear === 1 ? "o" : "i"} quest'anno</span>}
        </h3>
        <button type="button" className="letture-add-btn" onClick={() => setAdding((a) => !a)}>
          {adding ? "annulla" : "+ libro"}
        </button>
      </div>
      {adding && (
        <form className="letture-add-form" onSubmit={addBook}>
          <input type="text" autoFocus placeholder="Titolo" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input type="text" placeholder="Autore (facoltativo)" value={author} onChange={(e) => setAuthor(e.target.value)} />
          <button type="submit" disabled={!title.trim() || saving}>{saving ? "…" : "Aggiungi"}</button>
        </form>
      )}
      {pendingRemove && (
        <div className="undo-toast" role="status">
          <span>Tolto «{pendingRemove.book.title}»</span>
          <button type="button" onClick={undoRemove}>Annulla</button>
        </div>
      )}
      {books.length === 0 && !adding && (
        <span className="dim" style={{ fontSize: "12.5px" }}>Nessun libro ancora — tocca "+ libro" per aggiungerne uno</span>
      )}
      {groups.map((g) => (
        <div className="letture-group" key={g.status}>
          <div className="letture-group-label">{STATUS_LABELS[g.status]}</div>
          {g.items.map((b) => (
            <BookRow
              key={b.id}
              book={b}
              onStart={() => updateBook(b.id, { status: "in-corso", startedAt: new Date().toISOString() })}
              onFinish={() => updateBook(b.id, { status: "finito", finishedAt: new Date().toISOString() })}
              onReopen={() => updateBook(b.id, { status: "in-corso", finishedAt: null })}
              onRemove={() => removeBook(b.id)}
              onProgress={(currentPage, pages) => updateBook(b.id, { currentPage, pages })}
              onRate={(r) => updateBook(b.id, { rating: r })}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

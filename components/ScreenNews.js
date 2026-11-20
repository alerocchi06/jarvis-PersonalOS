"use client";

import CardNews from "./CardNews";

// La pagina News: le notizie generali, quelle dei tuoi interessi e di tecnologia e AI.
export default function ScreenNews({ active }) {
  return (
    <section id="screen-news" className={`screen${active ? " active" : ""}`}>
      <header className="corpo-testa">
        <h1 className="home-frase">Cosa sta succedendo</h1>
      </header>
      <div className="grid">
        <CardNews active={active} />
      </div>
    </section>
  );
}

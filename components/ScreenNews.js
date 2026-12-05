"use client";

import CardNews from "./CardNews";
import TitoloGrande from "./TitoloGrande";

// La pagina News: le notizie generali, quelle dei tuoi interessi e di tecnologia e AI.
export default function ScreenNews({ active }) {
  return (
    <section id="screen-news" className={`screen${active ? " active" : ""}`}>
      <TitoloGrande>News</TitoloGrande>
      <header className="corpo-testa">
        <h1 className="home-frase">Cosa sta succedendo</h1>
      </header>
      <div className="grid">
        <CardNews active={active} />
      </div>
    </section>
  );
}

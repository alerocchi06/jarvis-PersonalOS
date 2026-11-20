import React from "react";
import { Button } from "jarvis-ui";

export const Varianti = () => (
  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
    <Button variant="primary">Salva</Button>
    <Button variant="success">Completa</Button>
    <Button variant="danger">Elimina</Button>
    <Button variant="ghost">Genera lista dalla dieta</Button>
    <Button variant="pill">↻ leggi da un foglio</Button>
    <Button variant="outline">✨ Suggerisci un pasto</Button>
  </div>
);

export const Accesso = () => (
  <div style={{ width: 260 }}>
    <Button variant="big" style={{ width: "100%" }}>Entra</Button>
  </div>
);

export const Disabilitato = () => (
  <div style={{ display: "flex", gap: 10 }}>
    <Button variant="primary" disabled>Salva</Button>
    <Button variant="ghost" disabled>Preparo la lista…</Button>
  </div>
);

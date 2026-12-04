import React from "react";
import { Card, Badge, Button } from "jarvis-ui";

export const Saluto = () => (
  <Card title="Buongiorno, Mario" sub="mercoledì 16 settembre · 10:17">
    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <span style={{ color: "var(--orange)", fontSize: 12 }}>🔥 Striscia di 8 giorni</span>
      <Badge tone="record">🏆 record</Badge>
    </div>
    <span className="jv-dim" style={{ fontSize: 13 }}>Niente in scadenza oggi</span>
  </Card>
);

export const ConAzione = () => (
  <Card title="Calendario" icon="📅" action={<Button variant="pill">↻ aggiorna</Button>}>
    <span className="jv-dim" style={{ fontSize: 13 }}>Nessun impegno oggi</span>
  </Card>
);

export const Semplice = () => (
  <Card title="Note e idee">
    <div style={{ fontSize: 13 }}>💭 Letto 20 pagine · <span className="jv-faint">31 ago · 02:01</span></div>
    <div style={{ fontSize: 13 }}>💭 Far parlare due Jarvis · <span className="jv-faint">31 ago · 00:11</span></div>
  </Card>
);

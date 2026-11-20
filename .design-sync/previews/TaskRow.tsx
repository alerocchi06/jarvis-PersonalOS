import React from "react";
import { TaskRow } from "jarvis-ui";

export const Oggi = () => (
  <div style={{ width: 360, display: "flex", flexDirection: "column", gap: 8 }}>
    <TaskRow title="Chiamare il commercialista" person="Marco" fascia="oggi" />
    <TaskRow title="Rinnovare l'assicurazione dell'auto" fascia="in-ritardo" />
    <TaskRow title="Sistemare playlist" person="—" fascia="oggi" />
  </div>
);

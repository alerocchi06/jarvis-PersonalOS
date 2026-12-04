import React from "react";
import { Input } from "jarvis-ui";

export const ConEtichetta = () => (
  <div style={{ width: 300, display: "flex", flexDirection: "column", gap: 14 }}>
    <Input label="Nome" defaultValue="Mario" />
    <Input label="Città" placeholder="Es. Milano" />
  </div>
);

export const Password = () => (
  <div style={{ width: 300 }}>
    <Input type="password" placeholder="Password" />
  </div>
);

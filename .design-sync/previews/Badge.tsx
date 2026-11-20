import React from "react";
import { Badge } from "jarvis-ui";

export const Fasce = () => (
  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
    <Badge tone="late">In ritardo</Badge>
    <Badge tone="today">Oggi</Badge>
    <Badge tone="accent">Calendario</Badge>
    <Badge tone="green">Fatto</Badge>
    <Badge tone="record">🏆 record</Badge>
  </div>
);

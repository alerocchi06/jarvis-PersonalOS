import React from "react";
import { TabBar } from "jarvis-ui";

const voci = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "crm", label: "Task", icon: "☰", badge: 3 },
  { id: "finanze", label: "Finanze", icon: "∿" },
  { id: "review", label: "Review", icon: "✓" },
];

export const Telefono = () => <div style={{ width: 375 }}><TabBar items={voci} value="home" /></div>;
export const TaskAttiva = () => <div style={{ width: 375 }}><TabBar items={voci} value="crm" /></div>;

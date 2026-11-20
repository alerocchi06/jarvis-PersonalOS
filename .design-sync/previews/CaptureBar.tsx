import React from "react";
import { CaptureBar } from "jarvis-ui";

export const ARiposo = () => <div style={{ width: 480 }}><CaptureBar /></div>;
export const ConTesto = () => <div style={{ width: 480 }}><CaptureBar value="Ho speso 12 euro di pizza" readOnly /></div>;
export const InAscolto = () => <div style={{ width: 480 }}><CaptureBar status="listening" placeholder="Sto ascoltando…" /></div>;

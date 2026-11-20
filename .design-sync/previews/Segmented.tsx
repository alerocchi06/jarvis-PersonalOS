import React from "react";
import { Segmented } from "jarvis-ui";

const sezioni = [{ id: "calendario", label: "Calendario" }, { id: "salute", label: "Salute" }, { id: "finanza", label: "Finanza" }];

export const SezioniHome = () => <div style={{ width: 340 }}><Segmented options={sezioni} value="calendario" /></div>;
export const SecondaVoce = () => <div style={{ width: 340 }}><Segmented options={sezioni} value="salute" /></div>;

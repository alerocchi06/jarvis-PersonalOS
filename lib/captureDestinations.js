// I sottoinsiemi delle destinazioni della cattura (l'elenco intero è
// DESTINATIONS in lib/classify.js). Stanno qui, senza import, perché li
// usano sia le rotte API sia CaptureBar nel browser — classify.js tira
// dentro il modello e lo store, che nel browser non possono andare.

// Quelle che "Annulla" sa cancellare senza toccare un saldo o una
// cronologia (vedi lib/captureUndo.js).
export const UNDOABLE_DESTINATIONS = ["task", "persone", "obiettivi", "finanze", "nutrizione", "calendario"];

// Quelle fra cui "Sposta" può cambiare destinazione: persone e obiettivi
// vivono nella stessa tabella dei task, finanze e nutrizione hanno una
// cancellazione già nota. Debiti, calendario e memoria restano fuori.
export const MOVABLE_DESTINATIONS = ["task", "persone", "finanze", "nutrizione", "obiettivi"];

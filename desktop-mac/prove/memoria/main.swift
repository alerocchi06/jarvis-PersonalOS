import AppKit
import WebKit
func interno(_ url:URL?) -> Bool { false }
enum Schermo {
    static func avviso(_ a:String,_ b:String) -> NSAlert { fatalError("Interfaccia imprevista") }
}
let fm = FileManager.default
let base = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
let db = Archivio(base)
defer { try? fm.removeItem(at:base) }
let n = try db.salva("Ricordi","Esame","Matematica [[Orari]]")
let orari = try db.salva("Preferenze","Orari","Mattina")
let collegati = try db.cerca("Cosa ricordi di matematica?")
precondition(collegati.map(\.titolo) == ["Esame","Orari"])
precondition((try? db.salva("Ricordi","Esame","Algebra")) == nil)
precondition((try? db.salva("Ricordi","../fuori","Errore")) == nil)
try "Università".write(to:n.url,atomically:true,encoding:.utf8)
let aggiornate = try db.cerca("universita")
precondition(aggiornate.count == 1)
let vecchie = try db.cerca("matematica")
precondition(vecchie.isEmpty)
try fm.removeItem(at:n.url)
try fm.createSymbolicLink(at:n.url,withDestinationURL:orari.url)
let rimaste = try db.cerca("")
precondition(rimaste.count == 1)

// Mark IX: task ed eventi collegati per id_jarvis (zero duplicati, aggiornamento e rimozione)
let t1 = try db.salvaCollegato("Task",idJarvis:"task-123",titolo:"Studiare Analisi",corpo:"Ripassare gli integrali")
let t1Agg = try db.salvaCollegato("Task",idJarvis:"task-123",titolo:"Studiare Analisi",corpo:"Ripassare integrali e serie")
precondition(t1.url.path == t1Agg.url.path)
let taskDopoAgg = try db.noteIn("Task")
precondition(taskDopoAgg.count == 1)
let cercaSerie = try db.cerca("serie")
precondition(cercaSerie.count == 1)
let rimosso = try db.rimuoviCollegato("Task",idJarvis:"task-123")
precondition(rimosso == true)
let taskDopoRim = try db.noteIn("Task")
precondition(taskDopoRim.isEmpty)
let cercaDopoRim = try db.cerca("serie")
precondition(cercaDopoRim.isEmpty)

// Due eventi diversi con lo stesso titolo non si sovrascrivono e restano distinti per id_jarvis
let e1 = try db.salvaCollegato("Eventi",idJarvis:"evt-aaa111",titolo:"Riunione",corpo:"Riunione alle 10")
let e2 = try db.salvaCollegato("Eventi",idJarvis:"evt-bbb222",titolo:"Riunione",corpo:"Riunione alle 15")
precondition(e1.url.path != e2.url.path)
let eventiSalvati = try db.noteIn("Eventi")
precondition(eventiSalvati.count == 2)

// Regola prudente fatti personali: nuovo -> salva, identico -> ignora, contraddizione -> segnala conflitto senza sovrascrivere
if case .salvato(let f1) = try db.salvaFattoAutomatico("Preferenze",titolo:"Posto studio",corpo:"Preferisco studiare in biblioteca") {
    precondition(f1.titolo == "Posto studio")
} else { fatalError("Doveva salvare la nota nuova") }
if case .identico = try db.salvaFattoAutomatico("Preferenze",titolo:"Posto studio",corpo:"preferisco studiare in biblioteca") {
} else { fatalError("Doveva ignorare il duplicato identico") }
if case .conflitto(let vecchia, _, _) = try db.salvaFattoAutomatico("Preferenze",titolo:"Posto studio",corpo:"Preferisco studiare a casa") {
    precondition(vecchia.corpo == "Preferisco studiare in biblioteca")
} else { fatalError("Doveva segnalare conflitto senza sovrascrivere") }

for i in 1...250 { _ = try db.salva("Ricordi","Esempio \(i)","Frase sintetica per la ricerca numero \(i)") }
let start = Date()
for _ in 1...3 {
    let risultati = try db.cerca("Mattina")
    precondition(risultati.count == 1)
}
print("Prove superate. Millisecondi medi per 254 note",Int(Date().timeIntervalSince(start)*1000/3))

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
let collega = try db.salva("Persone","Marco","Il mio collega lavora in negozio e studia economia")
let attivita = try db.salva("Progetti","Apollo","Ho deciso di progettare Apollo con Marco")
let file = try String(contentsOf:attivita.url, encoding:.utf8)
precondition(file.contains("[[Persone/Marco]]"))
let avvio = Date()
let trovati = try db.cerca("Come si chiama il ragazzo che lavora in bottega con me?")
precondition(trovati.first?.titolo == "Marco")
print("Ricerca persona in ms",Int(Date().timeIntervalSince(avvio)*1000))
let ripresa = try db.cerca("Dove eravamo rimasti con Apollo?")
precondition(ripresa.first?.titolo == "Apollo")
let archivio2 = Archivio(base.appendingPathComponent("Prova"))
_ = try archivio2.salva("Ricordi","Luca","Il mio collega lavora in negozio e studia economia")
let semantica = try archivio2.cerca("Come si chiama il ragazzo che lavora in bottega con me?")
precondition(semantica.first?.titolo == "Luca")
print("Collegamenti e ripresa verificati")
let privata = try db.salva("Ricordi","Riservato","Dati")
try "---\nprivato: true\n---\nSegreto".write(to:privata.url,atomically:true,encoding:.utf8)
let senzaPrivata = try db.cerca("")
precondition(!senzaPrivata.contains { $0.titolo == "Riservato" })
let diario = try fm.contentsOfDirectory(atPath:base.appendingPathComponent("Diario").path)
precondition(!diario.isEmpty)
let altro = try db.cerca("Dove eravamo rimasti con Zefiro?")
precondition(altro.isEmpty)
let id1 = try db.salvaCollegato("Eventi",idJarvis:"primo-112233",titolo:"Corso",corpo:"Uno")
let id2 = try db.salvaCollegato("Eventi",idJarvis:"altro-112233",titolo:"Corso",corpo:"Due")
_ = try? db.salvaCollegato("Eventi",idJarvis:"terzo-112233",titolo:"Corso",corpo:"Tre")
let originale = try db.leggi(id2.url,"Eventi")
precondition(originale.corpo == "Due" && id1.url != id2.url)
print("Privacy, diario e protezione collisioni verificati")

// Verifica un turno libero fino al file Markdown, senza toccare la memoria reale.
let archivioDialogo = Archivio(base.appendingPathComponent("Dialogo"))
let fraseLibera = "A proposito, mia sorella studia giurisprudenza a Pisa. Quale libro potrei regalarle?"
let estratti = LettoreDialogo.ricordi(fraseLibera)
precondition(estratti.count == 1)
let fatto = estratti[0]
let titolo = LettoreDialogo.titolo(fatto)
guard case .salvato(let nota) = try archivioDialogo.salvaFattoAutomatico(fatto.sezione,titolo:titolo,corpo:fatto.testo) else { fatalError("Manca il salvataggio") }
let corpo = try archivioDialogo.leggi(nota.url,nota.sezione).corpo
precondition(corpo.contains("Pisa") && !corpo.contains("libro") && fraseLibera.contains(corpo))
guard case .identico = try archivioDialogo.salvaFattoAutomatico(fatto.sezione,titolo:titolo,corpo:corpo) else { fatalError("Doppione") }
guard case .conflitto = try archivioDialogo.salvaFattoAutomatico(fatto.sezione,titolo:titolo,corpo:"Mia sorella studia a Bologna.") else { fatalError("Mancata conferma") }
print("Turno libero, citazione, duplicato e conflitto verificati")

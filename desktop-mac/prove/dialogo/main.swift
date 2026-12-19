import Foundation
import NaturalLanguage
let modello = NLEmbedding.sentenceEmbedding(for:.italian)!
let esempi = [
 "Che giornata! Per concentrarmi meglio mi metto sempre le cuffie. Tu che musica consigli?",
 "Al mattino presto ho la testa molto più lucida.",
 "Ormai abito a Verona da quattro anni.",
 "In negozio il mio collega più stretto è Federico.",
 "La mia compagna di corso si chiama Sara.",
 "Sto preparando una tesi sulla mobilità urbana.",
 "Alla fine per Apollo abbiamo scelto di partire dalla versione mobile.",
 "Non bevo mai caffè dopo cena.",
 "Per me è più comodo ricevere spiegazioni schematiche.",
 "Di solito il sabato mattina gioco a tennis.",
 "Ho fame e mi va una pizza.",
 "La lezione è stata molto noiosa.",
 "Certo va bene grazie mille.",
 "Anna preferisce le risposte corte.",
 "Il treno arriva a Bologna alle 17.",
 "Bello questo progetto, vediamo come va.",
 "Dammi un elenco delle cose da fare.",
 "Il fratello di Luca vive a Roma.",
 "Raccontami qualcosa sui treni italiani."
]
let nuovi = [
 "A proposito, mia sorella studia giurisprudenza a Pisa. Quale libro potrei regalarle?",
 "È da otto anni che lavoro come grafico.",
 "Con i colleghi abbiamo optato per una presentazione senza slide.",
 "Mi danno fastidio le notifiche mentre sto studiando.",
 "Ho un gatto che si chiama Nebbia.",
 "Tutte le settimane mi alleno in piscina.",
 "Da un paio di mesi frequento la facoltà di lettere.",
 "Quando devo ripassare, le mappe concettuali mi aiutano molto.",
 "Come regalo ho scelto quel libro per un mio amico.",
 "In questo preciso momento ho sonno.",
 "Stamattina ho preso il treno in ritardo.",
 "Ho cambiato lo sfondo del mio cellulare.",
 "Se abitassi in Sicilia lavorerei al mare.",
 "Luca mi ha detto che vive a Roma.",
 "Francesca ama il caffè.",
 "Non memorizzare questa cosa. La mia città è Verona.",
 "Mi traduci questa frase in inglese?",
 "Per il mio personaggio inventa una sorella di nome Irene.",
 "Che bella idea! Grazie ancora."
]
let avvio = Date()
var positivi = 0, negativi = 0
for (serie,limite) in [(esempi,10),(nuovi,8)] {
    for (i,t) in serie.enumerated() {
        let esiti = LettoreDialogo.ricordi(t)
        precondition(esiti.allSatisfy{t.contains($0.testo)})
        if i < limite {
            if esiti.isEmpty { print("Omissione",i) } else { positivi += 1 }
        } else {
            precondition(esiti.isEmpty, "Falso ricordo al caso \(i)")
            negativi += 1
        }
    }
}
precondition(positivi >= 16)
print("Positivi",positivi,"su 18. Negativi esclusi",negativi,"su 20. Durata totale",Date().timeIntervalSince(avvio))
let mista = "Il mio responsabile al lavoro è Francesco, come posso prepararmi al colloquio?"
let risultati = LettoreDialogo.ricordi(mista)
precondition(risultati.count == 1 && risultati[0].testo == "Il mio responsabile al lavoro è Francesco")
for t in ["Non salvare il mio nome. Mia sorella si chiama Maria.","Se abitassi a Londra, lavorerei in banca.","Immagina che io viva a Lisbona.","La mia password è un segreto.","Luca dice che il suo migliore amico è Andrea."] {
    precondition(LettoreDialogo.ricordi(t).isEmpty)
}
let start = Date()
for t in nuovi { _ = LettoreDialogo.ricordi(t) }
print("ms per turno", Date().timeIntervalSince(start)*1000/Double(nuovi.count))
precondition(LettoreDialogo.ricordi("Il mio amico sostiene che io sia pigro.").isEmpty)
for frase in ["Vivo a Genova. Non voglio che lo ricordi.", "Preferisco il tè ma non salvarlo", "Non vorrei che tu lo memorizzi. Abito a Milano."] {
    precondition(LettoreDialogo.ricordi(frase).isEmpty)
}

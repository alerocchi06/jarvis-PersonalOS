import Foundation
import NaturalLanguage

// Ogni confronto riguarda il significato della frase intera, non una parola di attivazione.
// Le frasi di riferimento sono sintetiche. Non vengono indicizzate conversazioni reali.
struct RicordoDialogo: Equatable, Sendable {
    let sezione:String
    let testo:String
}

enum LettoreDialogo {
    static let esempi:[String:[String]] = [
        "Preferenze":[
            "Le risposte brevi con esempi sono quelle che capisco meglio",
            "Io mi trovo molto meglio a studiare in biblioteca la mattina",
            "La sera rendo molto di più rispetto al mattino",
            "Mi rilassa suonare il pianoforte nel tempo libero",
            "Non sopporto il caffè amaro, lo bevo sempre con il latte",
            "Quando viaggio scelgo sempre il treno",
            "Ogni domenica vado a correre con i miei amici",
            "La fotografia è la mia grande passione",
            "La mia routine è fare sport al parco tutte le settimane",
            "Per lavorare bene ho bisogno di silenzio e tranquillità",
            "In genere mi concentro soltanto ascoltando musica",
            "Di norma mi organizzo preparando tutto la sera prima",
            "Adoro la montagna ma detesto le spiagge affollate",
            "Per me è fondamentale avere sempre un piano scritto"
        ],
        "Persone":[
            "La ragazza con cui lavoro in negozio si chiama Giulia",
            "Matteo è il mio migliore amico da dieci anni",
            "Mia sorella si chiama Elisa e vive a Bologna",
            "Luca è il collega che mi aiuta con i clienti",
            "Al corso ho fatto amicizia con Pietro, studia economia",
            "Il mio responsabile al lavoro è Francesco"
        ],
        "Università":[
            "Sono iscritto alla facoltà di ingegneria a Padova",
            "La mia tesi riguarda le energie rinnovabili",
            "Ho iniziato a scrivere la tesi di laurea sulla storia della musica",
            "Sono al secondo anno di università, seguo il corso di laurea in lettere",
            "Da settembre frequento un corso serale di giapponese",
            "Ho finalmente superato l'esame di statistica",
            "All'università faccio economia e commercio"
        ],
        "Profilo":[
            "Da quando mi sono trasferito vivo stabilmente a Milano",
            "La mia città di origine è Palermo",
            "Il mio mestiere è quello di assistente alla vendita",
            "Ho iniziato a lavorare come cuoco molti anni fa",
            "Da tre anni faccio il commesso in un negozio di abbigliamento",
            "Il mio sogno è aprire una libreria tutta mia",
            "Lavoro come tecnico informatico per una piccola azienda",
            "Ho un cane di nome Milo",
            "Il mio obiettivo per i prossimi anni è diventare architetto"
        ],
        "Progetti":[
            "Abbiamo stabilito che il progetto partirà con la versione per Mac",
            "Per il nuovo sito abbiamo scelto di usare un tema scuro",
            "Sto sviluppando una applicazione insieme a mia sorella",
            "Il prossimo passo per il nostro progetto è preparare il prototipo",
            "Con il team abbiamo deciso di chiamare il prodotto Aurora"
        ],
        "":[
            "Un giorno ho comprato una cosa per un amico",
            "Stamani sono arrivato in ritardo al lavoro",
            "Ho provato qualcosa di nuovo per la prima volta",
            "Per favore inventa un racconto in cui faccio il medico",
            "Ciao come stai grazie mille",
            "Bene va benissimo continua così",
            "Oggi ho voglia di un gelato",
            "Sono stanco e ora vado a dormire",
            "In questo momento sto lavorando al negozio",
            "Vorrei sapere come funziona questo programma",
            "Spiegami come risolvere questo problema",
            "Aiutami a preparare una presentazione",
            "Mi serve una mano con una cosa",
            "Secondo me questo film non è divertente",
            "Il sole è una stella e la terra è un pianeta",
            "Una ragazza passa per strada e va al lavoro",
            "Andrò a fare la spesa più tardi",
            "Mandami un messaggio quando hai finito",
            "Mi racconti una storia di fantasia",
            "Mi chiedo se sia meglio cambiare lavoro"
        ]
    ]
    private static func vettore(_ s:String,_ modello:NLEmbedding) -> [Double]? {
        guard let v = modello.vector(for:s) else { return nil }
        let norma = sqrt(v.reduce(0){ $0 + $1*$1 })
        return norma > 0 ? v.map{$0/norma} : nil
    }
    private static let riferimenti:[(String,[Double])] = {
        guard let modello = NLEmbedding.sentenceEmbedding(for:.italian) else { return [] }
        return esempi.keys.sorted().flatMap { tipo in
            esempi[tipo]!.compactMap { s in vettore(s,modello).map { (tipo,$0) } }
        }
    }()
    static func classifica(_ s:String, modello:NLEmbedding) -> (String,Double,Double) {
        guard let v = vettore(s,modello) else { return ("",0,0) }
        var categoria = "", migliore = 0.0, scarto = 0.0
        for (tipo,esempio) in riferimenti where esempio.count == v.count {
            var sim = 0.0
            for i in v.indices { sim += v[i]*esempio[i] }
            if tipo.isEmpty { scarto = max(scarto,sim) }
            else if sim > migliore { categoria = tipo; migliore = sim }
        }
        return (categoria,migliore,scarto)
    }
    static func ignora(_ s:String) -> Bool {
        s.range(of:#"(?i)\b(password|passcode|token|credenziali|segreto|pin|risparmio|guadagno|pensione|farmaco|malattia|visita medica|ospedale|codice di accesso|iban|codice fiscale|carta di credito|diagnosi|terapia|farmaci|stipendio|privat[oa]|riservat[oa]|non\s+(?:(?:voglio|vorrei)\s+che\s+(?:tu\s+)?(?:(?:lo|la|li|le|te|ti)\s+){0,2}(?:ricordi|salvi|memorizzi|annoti|registri)|(?:salvar|ricordar|memorizzar|annotar|registrar)(?:e|lo|la|li|le|ti|telo|tela))|dimentica|fuori verbale|off the record)\b|\d{7}|@|https?:|[<>\[\]`]"#,options:.regularExpression) != nil
    }
    static func candidati(_ testo:String) -> [String] {
        guard (8...2400).contains(testo.count), !ignora(testo) else { return [] }
        let diviso = testo.replacingOccurrences(of:#"(?i),\s+(?=(?:come|mi consigli|puoi|che ne|cosa|perché|secondo te|qual[ei]|mi aiuti|hai|dove|quanto)\b)"#,with:"\n\n",options:.regularExpression)
        let frasi = NLTokenizer(unit:.sentence)
        frasi.setLanguage(.italian)
        frasi.string = diviso
        var candidati:[String] = []
        frasi.enumerateTokens(in:diviso.startIndex..<diviso.endIndex) { range,_ in
            let frase = String(diviso[range]).trimmingCharacters(in:.whitespacesAndNewlines)
            guard !frase.contains("?"), frase.count <= 350 else { return true }
            for parte in frase.components(separatedBy:";") {
                let s = parte.trimmingCharacters(in:.whitespacesAndNewlines)
                guard s.split(separator:" ").count >= 3, s.count >= 12,
                      s.range(of:#"(?i)[«»“”\"]|\b(se|forse|supponiamo|immagina|ipotizziamo|potrei|sarei|vorrei|sarebbe|esempio|scherzo|scherzavo|scherzando|inventa|personaggio|raccontami|inventato|stamattina|stamani|poco fa|un attimo|questa mattina|questa sera|ora come ora|al momento|questo momento|ieri sera|la scorsa notte|magari|mettiamo|pensavo che|fossi|ironico|ironia|fingi|finta|dice|disse|sostiene|afferma|ritiene|pensa che|ha detto|ha scritto|secondo lui|secondo lei|stasera|domani|adesso|in questo momento|solo oggi|per ora|stavolta|ricordami|prenota|aggiungi|dimmi|spiegami|aiutami|consigliami|scrivimi|fammi|cercami|inviami|traduci|riassumi|correggi|puoi|potresti|crea|mostrami|programma)\b|^(oggi|ieri|ora|fra poco)\b"#,options:.regularExpression) == nil else { continue }
                candidati.append(s)
            }
            return candidati.count < 6
        }
        return Array(candidati.prefix(6))
    }
    static func personale(_ frase:String) -> Bool {
        if frase.range(of:#"(?i)\b(io|mio|mia|miei|mie|per me|con me|nostr[oaie]|abbiamo|siamo|mi|ci|ho)\b"#,options:.regularExpression) != nil { return true }
        // Il lessico italiano talvolta etichetta la prima persona come nome (es. lavoro).
        if frase.range(of:#"(?i)\b(lavoro come|frequento|abito a|vivo a|studio (?:a|alla|al)|insegno|pratico|gestisco|collaboro|dirigo|suono il|faccio parte)\b"#,options:.regularExpression) != nil { return true }
        let tagger = NLTagger(tagSchemes:[.lexicalClass])
        tagger.string = frase
        tagger.setLanguage(.italian,range:frase.startIndex..<frase.endIndex)
        var prima = false
        tagger.enumerateTags(in:frase.startIndex..<frase.endIndex,unit:.word,scheme:.lexicalClass,options:[.omitWhitespace,.omitPunctuation]) { tag,r in
            let parola = frase[r].lowercased()
            if tag == .verb && (parola.hasSuffix("o") && !parola.hasSuffix("ano") && !parola.hasSuffix("ono") || parola.hasSuffix("iamo") || parola == "sono") {
                prima = true
                return false
            }
            return true
        }
        return prima
    }
    static func titolo(_ r:RicordoDialogo) -> String {
        if r.sezione == "Profilo", r.testo.range(of:#"(?i)\b(abito|vivo|trasferito|trasferita|residenza)\b"#,options:.regularExpression) != nil { return "Residenza" }
        if r.sezione == "Università" && r.testo.lowercased().contains("tesi") { return "Tesi di laurea" }
        return String(r.testo.prefix(60))
    }
    static func ricordi(_ testo:String) -> [RicordoDialogo] {
        let frasi = candidati(testo)
        guard !frasi.isEmpty, let modello = NLEmbedding.sentenceEmbedding(for:.italian) else { return [] }
        var esiti:[RicordoDialogo] = []
        for frase in frasi {
            let (categoria,p,n) = classifica(frase,modello:modello)
            let abituale = frase.range(of:#"(?i)\b(ogni|sempre|abitualmente|di solito|di norma|ogni volta|mai|generalmente|regolarmente)\b"#,options:.regularExpression) != nil
            let durata = frase.range(of:#"(?i)\b(da (?:un |una |due |tre |quattro |molti |alcuni |diversi |parecchi |[0-9]+ |\p{L}+ di )?(?:anni|mesi|anno|tempo)|da quando|ormai|ogni volta|quando|d.abitudine)\b"#,options:.regularExpression) != nil
            let stabile = abituale || durata
            if !stabile && categoria == "Preferenze" && frase.range(of:#"(?i)\b(ho|abbiamo)\s+(?:\p{L}+\s+)?\p{L}+(ato|uto|ito|so|to)\b"#,options:.regularExpression) != nil { continue }
            if frase.range(of:#"(?i)\bdevo\b"#,options:.regularExpression) != nil && !stabile { continue }
            guard personale(frase) || (abituale && categoria == "Preferenze" && frase.range(of:#"(?i)\b(gioco|faccio|pratico|leggo|bevo|uso|vado|scelgo|scrivo)\b"#,options:.regularExpression) != nil),
                  p >= (stabile ? 0.59 : 0.655), p-n >= (stabile ? -0.02 : 0.025) else { continue }
            let sezione = frase.range(of:#"(?i)\b(facoltà|tesi (?:di|su)|laurea|università)\b"#,options:.regularExpression) != nil && categoria != "Persone" ? "Università" : categoria
            let r = RicordoDialogo(sezione:sezione,testo:frase)
            if !testo.contains(frase) {
                let parte = String(frase.dropLast())
                if testo.contains(parte) { esiti.append(RicordoDialogo(sezione:sezione,testo:parte)) }
            } else if !esiti.contains(r) { esiti.append(r) }
            if esiti.count == 2 { break }
        }
        return esiti
    }
}

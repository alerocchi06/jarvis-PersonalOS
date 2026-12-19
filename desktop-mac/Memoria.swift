import AppKit
import WebKit
import NaturalLanguage

struct Archivio {
    let root: URL
    static let personali = ["Preferenze","Ricordi","Persone","Profilo","Progetti","Università","Conversazioni","Conoscenze"]
    static let sezioni = personali + ["Task","Eventi"]
    struct Nota {
        let url: URL
        let sezione: String
        let corpo: String
        let idJarvis: String?
        var titolo: String { url.deletingPathExtension().lastPathComponent }
        var fonte: String { sezione + "/" + titolo }
    }
    enum EsitoFatto {
        case salvato(Nota)
        case identico(Nota)
        case conflitto(esistente: Nota, titoloProposto: String, corpoProposto: String)
    }
    init(_ url: URL = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Jarvis-Memoria")) { root = url }
    func cartella(_ tipo:String) throws -> URL {
        guard Self.sezioni.contains(tipo) || tipo == "Diario" else { throw CocoaError(.fileReadNoPermission) }
        let d = root.appendingPathComponent(tipo)
        for u in [root,d] {
            if !FileManager.default.fileExists(atPath:u.path) {
                try FileManager.default.createDirectory(at:u,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
            }
            guard (try FileManager.default.attributesOfItem(atPath:u.path)[.type] as? FileAttributeType) == .typeDirectory else { throw CocoaError(.fileReadNoPermission) }
        }
        return d
    }
    static func titoloSicuro(_ raw:String) -> String {
        let pulito = raw.replacingOccurrences(of:"[^\\p{L}\\p{N} _’-]",with:" ",options:.regularExpression)
            .replacingOccurrences(of:"\\s+",with:" ",options:.regularExpression)
            .trimmingCharacters(in:.whitespacesAndNewlines)
        let tagliato = String(pulito.prefix(64)).trimmingCharacters(in:.whitespacesAndNewlines)
        if tagliato.range(of:"^[\\p{L}\\p{N}][\\p{L}\\p{N} _’-]{0,79}\\z",options:.regularExpression) != nil { return tagliato }
        return "Nota"
    }
    func leggi(_ u:URL, _ tipo:String) throws -> Nota {
        let base = try cartella(tipo)
        guard u.deletingLastPathComponent().standardizedFileURL.path == base.standardizedFileURL.path,
              !u.lastPathComponent.hasPrefix("."), u.pathExtension == "md" else { throw CocoaError(.fileReadNoPermission) }
        let fd = open(u.path,O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
        guard fd >= 0 else { throw CocoaError(.fileReadNoPermission) }
        let file = FileHandle(fileDescriptor:fd,closeOnDealloc:true)
        defer { try? file.close() }
        var st = stat()
        guard fstat(fd,&st) == 0, st.st_mode & S_IFMT == S_IFREG, st.st_nlink == 1, st.st_size <= 65536,
              let data = try file.read(upToCount:65537), data.count <= 65536,
              let testo = String(data:data,encoding:.utf8) else { throw CocoaError(.fileReadCorruptFile) }
        var idJarvis: String? = nil
        if let r = testo.range(of:"(?s)^---\\r?\\n(.*?)\\n---\\r?\\n",options:.regularExpression) {
            for riga in testo[r].split(separator:"\n") {
                if Self.normalizza(String(riga)).replacingOccurrences(of:" ",with:"") == "privato:true" { throw CocoaError(.fileReadNoPermission) }
                if riga.hasPrefix("id_jarvis:") {
                    let val = riga.dropFirst("id_jarvis:".count).trimmingCharacters(in:.whitespacesAndNewlines)
                    if !val.isEmpty { idJarvis = val }
                }
            }
        }
        let corpo = testo.replacingOccurrences(of:"(?s)^---\\r?\\n.*?\\n---\\r?\\n",with:"",options:.regularExpression).trimmingCharacters(in:.whitespacesAndNewlines)
        return Nota(url:u,sezione:tipo,corpo:corpo,idJarvis:idJarvis)
    }
    func scrivi(_ tipo:String,_ titolo:String,_ corpo:String,idJarvis:String? = nil,sovrascrivi:Bool = false) throws -> Nota {
        let pulito = corpo.trimmingCharacters(in:.whitespacesAndNewlines)
        guard titolo.range(of:"^[\\p{L}\\p{N}][\\p{L}\\p{N} _’-]{0,79}\\z",options:.regularExpression) != nil,
              !pulito.isEmpty, pulito.utf8.count < 60000 else { throw CocoaError(.fileWriteInvalidFileName) }
        let dir = try cartella(tipo)
        let url = dir.appendingPathComponent(titolo+".md")
        let tmp = dir.appendingPathComponent("."+UUID().uuidString)
        var testa = "---\ntipo: \(tipo)\n"
        if let id = idJarvis, id.range(of:"^[A-Za-z0-9_-]{1,80}\\z",options:.regularExpression) != nil {
            testa += "id_jarvis: \(id)\n"
        }
        let formato = DateFormatter(); formato.locale = Locale(identifier:"en_US_POSIX"); formato.dateFormat = "yyyy-MM-dd"; let oggi = formato.string(from:Date())
        testa += "aggiornato: \(oggi)\n"
        let diario = try cartella("Diario").appendingPathComponent(oggi+".md")
        if !FileManager.default.fileExists(atPath:diario.path) {
            let pagina = "# " + oggi + "\n\nNote aggiornate oggi\n\n```query\n[aggiornato:" + oggi + "]\n```\n"
            do { try Data(pagina.utf8).write(to:diario,options:.withoutOverwriting) }
            catch CocoaError.fileWriteFileExists { }
        }
        let riferimenti = ["Diario/"+oggi] + (try collegamenti(tipo,titolo,pulito))
        if !riferimenti.isEmpty {
            testa += "collegamenti:\n" + riferimenti.map { "  - \"[[\($0)]]\"\n" }.joined()
        }
        testa += "---\n\n\(pulito)\n"
        try Data(testa.utf8).write(to:tmp,options:.withoutOverwriting)
        defer { try? FileManager.default.removeItem(at:tmp) }
        try FileManager.default.setAttributes([.posixPermissions:0o600],ofItemAtPath:tmp.path)
        if sovrascrivi {
            var st = stat()
            if lstat(url.path,&st) == 0 {
                guard st.st_mode & S_IFMT == S_IFREG, st.st_nlink == 1 else { throw CocoaError(.fileWriteNoPermission) }
            }
            guard rename(tmp.path,url.path) == 0 else { throw CocoaError(.fileWriteUnknown) }
        } else {
            guard link(tmp.path,url.path) == 0 else { throw CocoaError(.fileWriteFileExists) }
        }
        return Nota(url:url,sezione:tipo,corpo:pulito,idJarvis:idJarvis)
    }
    func salva(_ tipo:String,_ titolo:String,_ corpo:String) throws -> Nota {
        try scrivi(tipo,titolo,corpo,idJarvis:nil,sovrascrivi:false)
    }
    func noteIn(_ tipo:String) throws -> [Nota] {
        let d = try cartella(tipo)
        let urls = try FileManager.default.contentsOfDirectory(at:d,includingPropertiesForKeys:nil,options:.skipsHiddenFiles)
            .filter { $0.pathExtension == "md" }
        return urls.compactMap { try? leggi($0,tipo) }.filter { !$0.corpo.isEmpty }
    }
    // Collega task ed eventi tramite id_jarvis: aggiorna senza mai creare duplicati.
    func salvaCollegato(_ tipo:String,idJarvis:String,titolo:String,corpo:String) throws -> Nota {
        guard ["Task","Eventi"].contains(tipo),
              idJarvis.range(of:"^[A-Za-z0-9_-]{1,80}\\z",options:.regularExpression) != nil else {
            throw CocoaError(.fileWriteInvalidFileName)
        }
        if let esistente = try noteIn(tipo).first(where:{ $0.idJarvis == idJarvis }) {
            return try scrivi(tipo,esistente.titolo,corpo,idJarvis:idJarvis,sovrascrivi:true)
        }
        let base = Self.titoloSicuro(titolo.isEmpty ? corpo : titolo)
        if let creata = try? scrivi(tipo,base,corpo,idJarvis:idJarvis,sovrascrivi:false) { return creata }
        let suffisso = String(idJarvis.suffix(6))
        let unico = Self.titoloSicuro(String(base.prefix(54)) + " " + suffisso)
        return try scrivi(tipo,unico,corpo,idJarvis:idJarvis,sovrascrivi:false)
    }
    @discardableResult
    func rimuoviCollegato(_ tipo:String,idJarvis:String) throws -> Bool {
        guard ["Task","Eventi"].contains(tipo),
              idJarvis.range(of:"^[A-Za-z0-9_-]{1,80}\\z",options:.regularExpression) != nil else { return false }
        guard let esistente = try noteIn(tipo).first(where:{ $0.idJarvis == idJarvis }) else { return false }
        try FileManager.default.trashItem(at:esistente.url,resultingItemURL:nil)
        return true
    }
    // Regola prudente per fatti personali e preferenze: salva subito se nuovo, ignora se identico,
    // segnala conflitto se una nota simile esiste già con contenuto diverso.
    func salvaFattoAutomatico(_ tipo:String,titolo:String,corpo:String,idJarvis:String? = nil) throws -> EsitoFatto {
        guard Self.personali.contains(tipo) else { throw CocoaError(.fileWriteInvalidFileName) }
        let pulito = corpo.trimmingCharacters(in:.whitespacesAndNewlines)
        guard !pulito.isEmpty else { throw CocoaError(.fileWriteInvalidFileName) }
        let base = Self.titoloSicuro(titolo.isEmpty ? pulito : titolo)
        let normCorpo = Self.normalizza(pulito)
        let normTitolo = Self.normalizza(base)
        let chiaviNuove = Self.parole(base + " " + pulito)
        let esistenti = try noteIn(tipo)
        if let id = idJarvis, !id.isEmpty, let collegata = esistenti.first(where:{ $0.idJarvis == id }) {
            if Self.normalizza(collegata.corpo) == normCorpo { return .identico(collegata) }
            return .conflitto(esistente:collegata,titoloProposto:base,corpoProposto:pulito)
        }
        for n in esistenti {
            if Self.normalizza(n.corpo) == normCorpo { return .identico(n) }
            if Self.normalizza(n.titolo) == normTitolo || (tipo == "Preferenze" && !Self.parole(n.corpo).isDisjoint(with:chiaviNuove)) {
                return .conflitto(esistente:n,titoloProposto:base,corpoProposto:pulito)
            }
            let chiaviVecchie = Self.parole(n.titolo + " " + n.corpo)
            let comuni = chiaviNuove.intersection(chiaviVecchie).count
            let minLen = min(chiaviNuove.count, chiaviVecchie.count)
            if minLen > 0 && (comuni >= 2 || (minLen <= 2 && comuni == minLen)) {
                return .conflitto(esistente:n,titoloProposto:base,corpoProposto:pulito)
            }
        }
        return .salvato(try scrivi(tipo,base,pulito,idJarvis:idJarvis,sovrascrivi:false))
    }
    static func normalizza(_ s:String) -> String {
        s.folding(options:[.caseInsensitive,.diacriticInsensitive],locale:Locale(identifier:"it_IT"))
            .replacingOccurrences(of:"\\s+",with:" ",options:.regularExpression)
            .trimmingCharacters(in:.whitespacesAndNewlines)
    }
    static func parole(_ s:String) -> Set<String> {
        let stop:Set<String> = ["che","per","come","cosa","dei","del","con","delle","nelle","della","alla","sul","sui","sulla","dello","gli","una","dai","mio","mia","miei","mie","hai","sono","sai","ricordi","ricordami","cerca","obsidian","memoria","appunti","note","quale","quali","quando","dove","avevo","scritto","vorrei","puoi","dimmi","jarvis","preferisco","preferenza"]
        return Set(s.folding(options:[.caseInsensitive,.diacriticInsensitive],locale:Locale(identifier:"it_IT")).split { !$0.isLetter && !$0.isNumber }.map(String.init).filter { $0.count>1 && !stop.contains($0) })
    }
    func collegamenti(_ tipo:String,_ titolo:String,_ corpo:String) throws -> [String] {
        let chiavi = Self.parole(corpo)
        var esiti:[String] = []
        for categoria in ["Persone","Progetti","Università"] {
            let dir = try cartella(categoria)
            let files = try FileManager.default.contentsOfDirectory(at:dir,includingPropertiesForKeys:nil,options:.skipsHiddenFiles)
            for url in files where url.pathExtension == "md" {
                let t = url.deletingPathExtension().lastPathComponent
                let parole = Self.parole(t)
                guard !(tipo == categoria && titolo == t), t == Self.titoloSicuro(t), !parole.isEmpty,
                      parole.isSubset(of:chiavi), (try? leggi(url,categoria)) != nil else { continue }
                esiti.append(categoria+"/"+t)
                if esiti.count == 6 { return esiti }
            }
        }
        return esiti
    }
    static func espandi(_ parole:Set<String>) -> Set<String> {
        var out = parole
        for gruppo in [["lavoro","lavora","lavorava","negozio","collega","colleghi","bottega"],["studio","studia","studiare","universita","facolta","corso"],["progetto","progetti"],["esame","esami"],["preferisco","preferenze","preferenza"],["abito","vivo","residenza"],["appuntamento","eventi","impegno"],["task","compito","attivita"]] where !parole.isDisjoint(with:gruppo) {
            out.formUnion(gruppo)
        }
        return out
    }
    func cerca(_ q:String) throws -> [Nota] {
        let chiavi = Self.parole(q).subtracting(["si","ti","il","di","me","in","un","da","la","le","mi","al","ma","con","su","lo","eravamo","rimasti","siamo","punto","progetto","progetti","riprendiamo","chi","chiama","chiamava"])
        let estese = Self.espandi(chiavi)
        let ripresa = q.range(of:"rimasti|riprendiamo|a che punto",options:.caseInsensitive) != nil
        var v:[(Nota,Int)] = []
        for tipo in Self.sezioni {
            for n in try noteIn(tipo) {
                let corpo = Self.parole(n.corpo), titolo = Self.parole(n.fonte)
                let precise = chiavi.intersection(titolo).count * 4 + chiavi.intersection(corpo).count
                let punti = precise * 3 + estese.intersection(corpo.union(titolo)).count
                v.append((n,punti))
            }
        }
        if ripresa {
            let attive = v.filter { ["Progetti","Task","Conversazioni","Università"].contains($0.0.sezione) }
            let mirate = attive.filter { $0.1>0 }
            let selezione = chiavi.isEmpty ? attive : mirate
            return selezione.map { coppia -> (Nota,Date) in
                let data = try? coppia.0.url.resourceValues(forKeys:[.contentModificationDateKey]).contentModificationDate
                return (coppia.0,data ?? .distantPast)
            }.sorted { $0.1 > $1.1 }.map { $0.0 }
        }
        // Solo su richiesta. Nessuna copia permanente dei vettori o dei testi.
        if chiavi.count >= 2 && !v.isEmpty && !v.contains(where: { $0.1 >= 8 }),
           let modello = NLEmbedding.sentenceEmbedding(for:.italian) {
            let domanda = String(q.prefix(300))
            let candidati = v.indices.sorted { v[$0].1 > v[$1].1 }.prefix(36)
            for i in candidati {
                let d = modello.distance(between:domanda,and:String(v[i].0.corpo.prefix(400)))
                if d.isFinite && d < 0.79 { v[i].1 += max(1,Int((0.82-d)*15)) }
            }
        }
        let citazioni = v.filter { $0.1>0 }.sorted { $0.1 > $1.1 }.prefix(4).map { $0.0.corpo }.joined(separator:"\n")
        return v.compactMap { n,p -> (Nota,Int)? in
            let link = citazioni.contains("[["+n.titolo+"]]") || citazioni.contains("[["+n.fonte+"]]")
            return chiavi.isEmpty || p>0 || link ? (n,p*2+(link ? 1:0)) : nil
        }.sorted { $0.1 == $1.1 ? $0.0.fonte < $1.0.fonte : $0.1 > $1.1 }.map { $0.0 }
    }
}

@MainActor final class MemoriaMac:NSObject,WKScriptMessageHandlerWithReply {
    let db = Archivio()
    var attiva = false
    private var coda:Task<Void,Never>?
    private var pendenti = 0
    private var generazione = 0
    func interrompiAnalisi() { generazione += 1 }
    private func analizza(_ testo:String, _ rispondi:@escaping(Any?,String?)->Void) {
        let chiave = "memoriaAutomaticaDisattivata"
        guard !UserDefaults.standard.bool(forKey:chiave), pendenti < 6,
              testo.count <= 2400, !LettoreDialogo.ignora(testo) else { rispondi([:],nil); return }
        let precedente = coda, versione = generazione
        pendenti += 1
        coda = Task { @MainActor in
            defer { pendenti -= 1; if pendenti == 0 { coda = nil } }
            await precedente?.value
            guard versione == generazione else { rispondi([:],nil); return }
            let fatti = await Task.detached(priority:.utility) {
                LettoreDialogo.ricordi(testo)
            }.value
            var salvati = 0
            for fatto in fatti {
                guard versione == generazione, !UserDefaults.standard.bool(forKey:chiave),
                      testo.contains(fatto.testo), !attiva else { break }
                attiva = true
                defer { attiva = false }
                do {
                    let titolo = LettoreDialogo.titolo(fatto)
                    let esito = try await Task.detached(priority:.utility) {
                        guard !UserDefaults.standard.bool(forKey:chiave) else { throw CancellationError() }
                        return try Archivio().salvaFattoAutomatico(fatto.sezione,titolo:titolo,corpo:fatto.testo)
                    }.value
                    switch esito {
                    case .salvato: salvati += 1
                    case .identico: break
                    case .conflitto(let nota,let titolo,let nuovo):
                        guard versione == generazione, NSApp.isActive else { continue }
                        if try confermaConflitto(nota,titolo,nuovo,idJarvis:nil)["salvato"] == "1" { salvati += 1 }
                    }
                } catch { continue }
            }
            rispondi(["salvati":String(salvati)],nil)
        }
    }
    func userContentController(_ handler:WKUserContentController,didReceive msg:WKScriptMessage,replyHandler:@escaping(Any?,String?)->Void) {
        guard msg.frameInfo.isMainFrame, interno(msg.frameInfo.request.url), interno(msg.webView?.url), msg.webView?.url?.path == "/",
              let dati = msg.body as? [String:String], let modo = dati["modo"] else { replyHandler(nil,"Richiesta non valida");return }
        if modo == "dialogo" {
            analizza(dati["testo"] ?? "",replyHandler)
            return
        }
        if modo == "rimuovi" {
            guard ["Task","Eventi"].contains(dati["sezione"] ?? "") else { replyHandler(nil,"Sezione non valida");return }
            let sezione = dati["sezione"] ?? "", id = dati["id"] ?? ""
            Task.detached(priority:.utility) {
                let ok = (try? Archivio().rimuoviCollegato(sezione,idJarvis:id)) ?? false
                await MainActor.run { replyHandler(ok ? ["rimosso":"1"] : [:], nil) }
            }
            return
        }
        if modo == "auto" || modo == "fatto" {
            guard !UserDefaults.standard.bool(forKey:"memoriaAutomaticaDisattivata") else { replyHandler(["stato":"Memoria automatica in pausa."],nil);return }
            let sezione = dati["sezione"] ?? "", titolo = dati["titolo"] ?? "", testo = dati["testo"] ?? "", id = dati["id"] ?? ""
            guard (modo == "auto" ? Archivio.sezioni : Archivio.personali).contains(sezione), !testo.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty, testo.count <= 12000 else {
                replyHandler(nil,"Richiesta non valida"); return
            }
            if ["Task","Eventi"].contains(sezione) {
                Task.detached(priority:.utility) {
                    let nota = try? Archivio().salvaCollegato(sezione,idJarvis:id,titolo:titolo,corpo:testo)
                    await MainActor.run {
                        replyHandler(nota != nil ? ["stato":"Salvato in Obsidian · "+sezione,"salvato":"1"] : [:], nil)
                    }
                }
                return
            }
            guard !attiva else { replyHandler([:],nil); return }
            attiva = true
            Task { @MainActor in
                defer { attiva = false }
                do {
                    let esito = try await Task.detached(priority:.utility) {
                        try Archivio().salvaFattoAutomatico(sezione,titolo:titolo,corpo:testo,idJarvis:id.isEmpty ? nil : id)
                    }.value
                    switch esito {
                    case .identico:
                        replyHandler(["stato":"Già presente in Obsidian.","salvato":"1"],nil)
                    case .salvato(let n):
                        replyHandler(["stato":"Ricordo salvato in Obsidian · "+n.fonte,"salvato":"1"],nil)
                    case .conflitto(let esistente, let titoloProposto, let corpoProposto):
                        replyHandler(try confermaConflitto(esistente,titoloProposto,corpoProposto,idJarvis:id.isEmpty ? nil : id),nil)
                    }
                } catch {
                    replyHandler(["stato":"Salvataggio locale non riuscito. Controlla il titolo e riprova."],nil)
                }
            }
            return
        }
        guard !attiva, let testo = dati["testo"], testo.count <= 12000,
              ["Preferenze","Ricordi","cerca","locale"].contains(modo) else { replyHandler(nil,"Richiesta non valida");return }
        attiva = true
        Task { @MainActor in
            defer { attiva = false }
            do {
                if modo != "cerca" && modo != "locale" { replyHandler(try salva(modo,testo),nil);return }
                let note = try await Task.detached(priority:.userInitiated) { try Archivio().cerca(testo) }.value
                if modo == "locale" {
                    guard !note.isEmpty else { replyHandler(["assente":"1"],nil); return }
                    let risultati = note.prefix(4).map { $0.fonte + "\n" + String($0.corpo.prefix(360)) }
                    let a = Schermo.avviso("Dalla tua memoria sul Mac", "Fonti pertinenti, consultate sul dispositivo")
                    let (box,t) = editor(risultati.joined(separator:"\n\n"))
                    t.isEditable = false
                    a.accessoryView = box
                    a.addButton(withTitle:"Chiudi")
                    a.addButton(withTitle:"Apri la prima nota")
                    if a.runModal() == .alertSecondButtonReturn, let n = note.first {
                        var url = URLComponents(string:"obsidian://open")!
                        url.queryItems = [URLQueryItem(name:"path",value:n.url.path)]
                        if let u = url.url { NSWorkspace.shared.open(u) }
                    }
                    replyHandler(["locale":"1"],nil); return
                }
                guard !note.isEmpty else { replyHandler(["stato":"Nessuna nota trovata. Prova con meno parole."],nil);return }
                replyHandler(try scegli(note,testo),nil)
            } catch {
                replyHandler(["stato":"Operazione interrotta. Verifica il titolo, eventuali duplicati o modifiche della nota."],nil)
            }
        }
    }
    func confermaConflitto(_ esistente:Archivio.Nota,_ titoloProposto:String,_ corpoProposto:String,idJarvis:String?) throws -> [String:String] {
        let a = Schermo.avviso("Possibile conflitto in Obsidian · "+esistente.fonte,
                               "Esiste già una nota simile:\n«\(esistente.corpo.prefix(240))»\n\nNuova informazione:\n«\(corpoProposto.prefix(240))»\n\nVuoi sostituire quella salvata?")
        a.addButton(withTitle:"Mantieni vecchia").keyEquivalent = "\u{1b}"
        a.addButton(withTitle:"Sostituisci")
        a.addButton(withTitle:"Salva separata")
        let esito = a.runModal()
        if esito == .alertSecondButtonReturn {
            guard try db.leggi(esistente.url,esistente.sezione).corpo == esistente.corpo else { throw CocoaError(.fileReadUnknown) }
            _ = try db.scrivi(esistente.sezione,esistente.titolo,corpoProposto,idJarvis:idJarvis ?? esistente.idJarvis,sovrascrivi:true)
            return ["stato":"Nota aggiornata in Obsidian · "+esistente.fonte,"salvato":"1"]
        }
        if esito == .alertThirdButtonReturn {
            let suffisso = String(UUID().uuidString.prefix(4))
            let titoloUnico = Archivio.titoloSicuro(String(titoloProposto.prefix(56)) + " " + suffisso)
            let nuova = try db.scrivi(esistente.sezione,titoloUnico,corpoProposto,idJarvis:idJarvis,sovrascrivi:false)
            return ["stato":"Nota salvata in Obsidian · "+nuova.fonte,"salvato":"1"]
        }
        return [:]
    }
    func editor(_ s:String,_ larghezza:CGFloat=480) -> (NSScrollView,NSTextView) {
        let scroll = NSScrollView(frame:NSMakeRect(0,0,larghezza,180))
        scroll.hasVerticalScroller = true
        let t = NSTextView(frame:scroll.bounds)
        t.font = .systemFont(ofSize:14); t.isRichText = false
        t.isAutomaticSpellingCorrectionEnabled = false
        t.string = s; scroll.documentView = t
        return (scroll,t)
    }
    func salva(_ tipo:String,_ s:String) throws -> [String:String] {
        let a = Schermo.avviso("Salva in Obsidian · "+tipo,"Controlla titolo e contenuto. Puoi collegare altre note con [[Titolo]].")
        let (box,t) = editor(s)
        let v = NSView(frame:NSMakeRect(0,0,480,222))
        let titolo = NSTextField(frame:NSMakeRect(0,190,480,30))
        titolo.stringValue = String(s.replacingOccurrences(of:"[^\\p{L}\\p{N} ]",with:" ",options:.regularExpression).prefix(52)).trimmingCharacters(in:.whitespaces)
        v.addSubview(box); v.addSubview(titolo); a.accessoryView = v
        a.addButton(withTitle:"Salva sul Mac"); a.addButton(withTitle:"Annulla").keyEquivalent = "\u{1b}"
        guard a.runModal() == .alertFirstButtonReturn else { return [:] }
        _ = try db.salva(tipo,titolo.stringValue.trimmingCharacters(in:.whitespaces),t.string)
        return ["stato":"Nota salvata in Obsidian · "+tipo,"salvato":"1"]
    }
    func scegli(_ note:[Archivio.Nota],_ domanda:String) throws -> [String:String] {
        let a = Schermo.avviso("Memoria · \(note.count) note","Scegli una fonte locale. Per correggerla aprila in Obsidian.")
        let lista = NSPopUpButton(frame:NSMakeRect(0,0,480,30))
        for (i,n) in note.enumerated() { lista.addItem(withTitle:"\(i+1). "+n.fonte) }
        a.accessoryView = lista
        a.addButton(withTitle:"Leggi"); a.addButton(withTitle:"Chiudi").keyEquivalent = "\u{1b}"
        while a.runModal() == .alertFirstButtonReturn {
            let n = note[lista.indexOfSelectedItem]
            let corrente = try db.leggi(n.url,n.sezione)
            let b = Schermo.avviso(n.fonte,"Domanda: "+domanda+"\nPuoi ridurre il testo per questa risposta. La nota originale resta invariata. Solo «Invia» condivide domanda, fonte ed estratto con Jarvis e Anthropic a consumo.")
            let (box,t) = editor(corrente.corpo)
            b.accessoryView = box
            b.addButton(withTitle:"Indietro").keyEquivalent = "\u{1b}"
            b.addButton(withTitle:"Apri in Obsidian")
            b.addButton(withTitle:"Cestino…")
            if !domanda.isEmpty { b.addButton(withTitle:"Invia") }
            let esito = b.runModal()
            if esito == .alertFirstButtonReturn { continue }
            guard try db.leggi(n.url,n.sezione).corpo == corrente.corpo else { throw CocoaError(.fileReadUnknown) }
            if esito == .alertSecondButtonReturn {
                var c = URLComponents(string:"obsidian://open")!
                c.queryItems = [URLQueryItem(name:"path",value:n.url.path)]
                if let url = c.url, NSWorkspace.shared.open(url) { return [:] }
                throw CocoaError(.fileReadUnknown)
            }
            if esito == .alertThirdButtonReturn {
                let conferma = Schermo.avviso("Spostare nel Cestino?",n.fonte+" sarà rimossa dalle ricerche di Jarvis.")
                conferma.addButton(withTitle:"Annulla"); conferma.addButton(withTitle:"Sposta nel Cestino")
                guard conferma.runModal() == .alertSecondButtonReturn else { continue }
                guard try db.leggi(n.url,n.sezione).corpo == corrente.corpo else { throw CocoaError(.fileReadUnknown) }
                try FileManager.default.trashItem(at:n.url,resultingItemURL:nil)
                return ["stato":"Nota spostata nel Cestino."]
            }
            guard esito.rawValue == 1003, !domanda.isEmpty else { return [:] }
            guard t.string.utf16.count <= 5000, domanda.utf16.count <= 1200, !t.string.isEmpty else {
                Schermo.avviso("Riduci il testo","Massimo 5.000 caratteri per la nota e 1.200 per la domanda.").runModal(); continue
            }
            return ["fonte":n.fonte,"estratto":t.string]
        }
        return [:]
    }
}

import AppKit
import Speech
import AVFoundation
import WebKit
import Accelerate

// La soglia segue il rumore costante.
struct FiltroAudio {
    var fondo: Float = 0.0004
    var quiete = 0.0
    mutating func rileva(_ livello: Float, durata: Double) -> Bool {
        let suono = livello >= max(0.001, fondo * 2.4)
        let passo = Float(min(1, durata / (livello < fondo ? 0.4 : 4)))
        fondo += passo * (min(livello, fondo * 3) - fondo)
        quiete = suono ? 0 : quiete + durata
        return suono
    }
}

func copiaAudio(_ b: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
    guard b.frameLength > 0, let copia = AVAudioPCMBuffer(pcmFormat:b.format,frameCapacity:b.frameLength) else { return nil }
    copia.frameLength = b.frameLength
    let dest = UnsafeMutableAudioBufferListPointer(copia.mutableAudioBufferList)
    for (i,src) in UnsafeMutableAudioBufferListPointer(b.mutableAudioBufferList).enumerated() {
        guard let a = src.mData, let z = dest[i].mData, src.mDataByteSize <= dest[i].mDataByteSize else { return nil }
        memcpy(z,a,Int(src.mDataByteSize))
    }
    return copia
}

let nome = Bundle.main.object(forInfoDictionaryKey:"CFBundleName") as? String ?? ""
let home: URL = {
    guard let indirizzo = Bundle.main.object(forInfoDictionaryKey:"SitoAssistente") as? String,
      let home = URL(string: indirizzo), home.scheme == "https",
      home.host?.isEmpty == false, home.user == nil, home.password == nil,
      home.query == nil, home.fragment == nil, home.path.isEmpty || home.path == "/",
      (home.port ?? 443) == 443, !nome.isEmpty else { exit(64) }
    return home
}()

func interno(_ url: URL?) -> Bool {
    url?.scheme == "https" && url?.host == home.host && (url?.port ?? 443) == 443
        && url?.user == nil && url?.password == nil
}

// Il ponte web usa Jarvis come parola interna. Il comando resta intatto.
struct Richiamo {
    let re: NSRegularExpression
    init(_ nome: String) {
        let alternative = nome.lowercased() == "jarvis" ? "jarvis|giarvis|jervis|gervis|jarves" :
            NSRegularExpression.escapedPattern(for:nome)
        re = try! NSRegularExpression(pattern: #"(?i)(?:^|[.!?]\s+)((?:(?:ehi|ei|hey|ok|ciao|svegliati|sveglia|ascolta)[, ]+)?)(?:\#(alternative))(?=$|[\s,.!?…:])(.*)$"#)
    }
    func callAsFunction(_ frase: String) -> String? {
        guard let m = re.firstMatch(in:frase, range:NSRange(frase.startIndex...,in:frase)),
              let saluto = Range(m.range(at:1),in:frase),
              let comando = Range(m.range(at:2),in:frase) else { return nil }
        return String(frase[saluto]) + "Jarvis" + String(frase[comando])
    }
}
let richiamo = Richiamo(nome)

final class Jarvis: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler, NSWindowDelegate {
    var finestra: NSWindow!
    var web: WKWebView!
    var barra: NSStatusItem!
    var stato = NSMenuItem(title: "Accedi a \(nome)", action: nil, keyEquivalent: "")
    var pausa = NSMenuItem(title: "Sospendi ascolto", action: #selector(toggle), keyEquivalent: "")
    var sospeso = UserDefaults.standard.bool(forKey:"pausaManuale")
    var blocchi = Set<String>()
    var permessi = false
    var attesa = Date.distantPast
    var continuazione = false
    var cambioAudio: NSObjectProtocol?
    var sessione: String?
    var giro = 0, errori = 0
    var filtro = FiltroAudio()
    var coda = [AVAudioPCMBuffer]()
    var secondi = 0.0
    var motore: AVAudioEngine?
    var lavoro: SFSpeechRecognitionTask?
    var richiesta: SFSpeechAudioBufferRecognitionRequest?
    let italiano = SFSpeechRecognizer(locale: Locale(identifier: "it-IT"))
    var silenzio: Timer?, rinnovo: Timer?
    var ultimo = "", inviato = ""
    var seguito = Date.distantPast
    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.inactiveSchedulingPolicy = .throttle
        config.userContentController.add(self, name: "jarvisMac")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        finestra = NSWindow(contentRect: NSRect(x:0,y:0,width:1160,height:780),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
        finestra.isReleasedWhenClosed = false
        finestra.delegate = self
        finestra.title = nome
        finestra.minSize = NSSize(width:420,height:540)
        finestra.contentView = web
        finestra.center()
        finestra.setFrameAutosaveName("Jarvis")
        let menus = NSMenu()
        NSApp.mainMenu = menus
        let principale = NSMenu()
        menus.addItem(withTitle:nome, action:nil, keyEquivalent:"").submenu = principale
        principale.addItem(withTitle:"Mostra \(nome)", action:#selector(mostra), keyEquivalent:"1").target = self
        principale.addItem(withTitle:"Ricarica", action:#selector(ricarica), keyEquivalent:"r").target = self
        principale.addItem(withTitle:"Nascondi \(nome)", action:#selector(NSApplication.hide(_:)), keyEquivalent:"h")
        principale.addItem(withTitle:"Esci da \(nome)", action:#selector(NSApplication.terminate(_:)), keyEquivalent:"q")
        let edit = NSMenu(title:"Modifica")
        menus.addItem(withTitle:"Modifica",action:nil,keyEquivalent:"").submenu = edit
        for (titolo,azione,tasto) in [("Annulla","undo:","z"),("Taglia","cut:","x"),("Copia","copy:","c"),("Incolla","paste:","v"),("Seleziona tutto","selectAll:","a")] {
            edit.addItem(withTitle:titolo, action:Selector(azione),keyEquivalent:tasto)
        }
        barra = NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
        let menu = NSMenu()
        menu.addItem(stato)
        menu.addItem(.separator())
        menu.addItem(withTitle:"Apri \(nome)",action:#selector(mostra),keyEquivalent:"").target = self
        pausa.target = self
        pausa.title = sospeso ? "Riprendi ascolto" : "Sospendi ascolto"
        principale.addItem(withTitle:"Pausa o ripresa ascolto",action:#selector(toggle),keyEquivalent:"m").target = self
        principale.items.last?.keyEquivalentModifierMask = [.command,.shift]
        menu.addItem(pausa)
        menu.addItem(withTitle:"Riprova microfono",action:#selector(riprova),keyEquivalent:"").target = self
        menu.addItem(withTitle:"Esci da \(nome)",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"")
        barra.menu = menu
        indica("Accedi a \(nome)")
        let centro = NSWorkspace.shared.notificationCenter
        centro.addObserver(self,selector:#selector(blocca),name:NSWorkspace.screensDidSleepNotification,object:nil)
        centro.addObserver(self,selector:#selector(blocca),name:NSWorkspace.sessionDidResignActiveNotification,object:nil)
        centro.addObserver(self,selector:#selector(sblocca),name:NSWorkspace.sessionDidBecomeActiveNotification,object:nil)
        centro.addObserver(self,selector:#selector(sblocca),name:NSWorkspace.screensDidWakeNotification,object:nil)
        for (n,sel) in [("com.apple.screenIsLocked",#selector(blocca)),("com.apple.screenIsUnlocked",#selector(sblocca))] {
            DistributedNotificationCenter.default().addObserver(self,selector:sel,name:Notification.Name(n),object:nil)
        }
        mostra()
        if CommandLine.arguments.contains("--verifica-finestra") {
            web.load(URLRequest(url: home.appendingPathComponent("login")))
            DispatchQueue.main.asyncAfter(deadline:.now()+20){ exit(2) }
        } else { ricarica() }
    }
    func indica(_ testo:String, acceso:Bool = false) {
        stato.title = testo
        let simbolo = acceso ? "waveform" : "mic.slash"
        barra.button?.image = NSImage(systemSymbolName:simbolo,accessibilityDescription:nome + " · " + testo)
        barra.button?.title = barra.button?.image == nil ? nome : ""
        barra.button?.toolTip = testo
        finestra.title = "\(nome) · " + testo
    }
    @objc func mostra() { finestra.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps:true) }
    @objc func ricarica() { web.load(URLRequest(url: home)) }
    func tipo(_ n: Notification) -> String {
        switch n.name {
        case NSWorkspace.screensDidSleepNotification, NSWorkspace.screensDidWakeNotification: return "schermo"
        case NSWorkspace.sessionDidResignActiveNotification, NSWorkspace.sessionDidBecomeActiveNotification: return "sessione"
        default: return "blocco"
        }
    }
    @objc func blocca(_ n: Notification) {
        blocchi.insert(tipo(n))
        cancella(); ferma(); indica("In pausa")
    }
    @objc func sblocca(_ n: Notification) {
        blocchi.remove(tipo(n))
        if blocchi.isEmpty { avvia() }
    }
    @objc func toggle() {
        sospeso.toggle()
        UserDefaults.standard.set(sospeso,forKey:"pausaManuale")
        pausa.title = sospeso ? "Riprendi ascolto" : "Sospendi ascolto"
        if sospeso { cancella(); ferma(); indica("In pausa") } else { riprova() }
    }
    @objc func riprova() { errori = 0; ferma(); avvia() }
    func windowShouldClose(_ sender:NSWindow) -> Bool { sender.orderOut(nil); return false }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool) -> Bool { mostra(); return true }
    func applicationWillTerminate(_ notification:Notification) { ferma() }
    func webView(_ view:WKWebView, decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping(WKNavigationActionPolicy)->Void) {
        let url = action.request.url
        if interno(url) && action.targetFrame != nil { decisionHandler(.allow); return }
        if action.navigationType == .linkActivated, let url, ["https","http","mailto","tel"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }
        decisionHandler(.cancel)
    }
    func webView(_ view: WKWebView,didStartProvisionalNavigation navigation: WKNavigation!) {
        sessione = nil; ferma(); indica("Collegamento…")
    }
    func webView(_ view: WKWebView,didFinish navigation: WKNavigation!) {
        if view.url?.path == "/login" {
            indica("Accedi a \(nome)")
            if CommandLine.arguments.contains("--verifica-finestra") {
                view.evaluateJavaScript("!!document.querySelector('input[type=password]') && !!window.webkit.messageHandlers.jarvisMac") { value,_ in
                    print("Accesso e collegamento Mac", value as? Bool == true)
                    exit(value as? Bool == true ? 0 : 1)
                }
            }
        }
    }
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) { sessione = nil; ferma(); ricarica() }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error) {
        indica("Connessione assente · ⌘R per riprovare")
    }
    func userContentController(_ handler:WKUserContentController,didReceive msg:WKScriptMessage) {
        guard !CommandLine.arguments.contains("--verifica-finestra"), msg.frameInfo.isMainFrame, interno(msg.frameInfo.request.url), interno(web.url), web.url?.path == "/",
              let dati = msg.body as? [String:String], let id = dati["id"] else { return }
        switch dati["azione"] {
        case "inizia":
            guard sessione != id else { return }
            sessione = id
            if sospeso || !blocchi.isEmpty { indica("In pausa") } else { riprova() }
        case "seguito": seguito = Date().addingTimeInterval(8)
        case "fine" where id == sessione:
            sessione = nil; ferma(); indica("Ascolto sospeso")
        default: break
        }
    }
    var consentito: Bool { sessione != nil && blocchi.isEmpty && !sospeso && interno(web.url) && web.url?.path == "/" }
    func avvia() {
        guard consentito, motore == nil, !permessi else { return }
        let audio = AVCaptureDevice.authorizationStatus(for:.audio)
        let voce = SFSpeechRecognizer.authorizationStatus()
        if audio == .notDetermined || (audio == .authorized && voce == .notDetermined) {
            permessi = true
            indica("Autorizza microfono e riconoscimento vocale")
            let fine: () -> Void = { DispatchQueue.main.async { self.permessi = false; self.avvia() } }
            if audio == .notDetermined { AVCaptureDevice.requestAccess(for:.audio){ _ in fine() } }
            else { SFSpeechRecognizer.requestAuthorization { _ in fine() } }
            return
        }
        guard audio == .authorized, voce == .authorized else { indica("Controlla i permessi in Privacy e sicurezza"); return }
        guard let italiano, italiano.supportsOnDeviceRecognition else { indica("Riconoscimento locale italiano non disponibile"); return }
        let engine = AVAudioEngine()
        let input = engine.inputNode
        let format = input.outputFormat(forBus:0)
        guard format.channelCount > 0, format.sampleRate > 0 else { indica("Microfono non disponibile"); return }
        let n = giro
        let posti = DispatchSemaphore(value: 12)
        input.installTap(onBus:0,bufferSize:2048,format:format){ [weak self] buffer,_ in
            guard posti.wait(timeout:.now()) == .success else { return }
            guard let copia = copiaAudio(buffer) else { posti.signal(); return }
            DispatchQueue.main.async {
                defer { posti.signal() }
                guard let self, self.giro == n else { return }
                self.elabora(copia)
            }
        }
        motore = engine
        do { try engine.start() } catch { ferma(); indica("Microfono non disponibile"); return }
        indica("In ascolto sul Mac",acceso:true)
        cambioAudio = NotificationCenter.default.addObserver(forName:.AVAudioEngineConfigurationChange,object:engine,queue:.main) { [weak self] _ in
            guard let self, self.giro == n else { return }
            self.ferma()
            self.indica("Cambio microfono…")
            let nuovo = self.giro
            DispatchQueue.main.asyncAfter(deadline:.now()+0.5) {
                if self.giro == nuovo { self.avvia() }
            }
        }
    }
    func elabora(_ buffer: AVAudioPCMBuffer) {
        if attesa != .distantPast && attesa <= Date() {
            attesa = .distantPast
            indica("In ascolto sul Mac",acceso:true)
        }
        let durata = Double(buffer.frameLength) / buffer.format.sampleRate
        var livello: Float = 1
        if let canali = buffer.floatChannelData {
            livello = 0
            for i in 0..<Int(buffer.format.channelCount) {
                var rms: Float = 0
                vDSP_rmsqv(canali[i], vDSP_Stride(buffer.stride), &rms, vDSP_Length(buffer.frameLength))
                livello = max(livello,rms)
            }
        }
        let suono = filtro.rileva(livello,durata:durata)
        if let richiesta {
            richiesta.append(buffer)
            if filtro.quiete >= 3 {
                consegna()
                terminaFrase()
            }
            return
        }
        // Conserva in RAM l'inizio della parola, anche se pronunciato piano.
        coda.append(buffer)
        secondi += durata
        while secondi > 0.55 && coda.count > 1 {
            secondi -= Double(coda.removeFirst().frameLength) / buffer.format.sampleRate
        }
        guard suono, let italiano, consentito else { return }
        let n = giro
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.requiresOnDeviceRecognition = true
        req.shouldReportPartialResults = true
        req.contextualStrings = [nome,"Ehi \(nome)","Svegliati \(nome)"]
        richiesta = req
        lavoro = italiano.recognitionTask(with:req){ risultato,errore in
            DispatchQueue.main.async {
                guard n == self.giro, self.richiesta === req, self.consentito else { return }
                if let risultato {
                    self.errori = 0
                    self.leggi(risultato.bestTranscription)
                }
                if errore != nil || risultato?.isFinal == true { self.riparti(errore != nil) }
            }
        }
        for b in coda { req.append(b) }
        coda.removeAll()
        secondi = 0
        rinnovo = Timer.scheduledTimer(withTimeInterval:50,repeats:false){ _ in
            if n == self.giro && self.richiesta === req { self.riparti(false) }
        }
    }
    func leggi(_ t: SFTranscription) {
        var indice = 0
        for i in t.segments.indices where i > 0 {
            let p = t.segments[i-1]
            if t.segments[i].timestamp - p.timestamp - p.duration > 1.3 { indice = i }
        }
        let testo = t.segments.dropFirst(indice).map{$0.substring}.joined(separator:" ")
        var trovato = richiamo(testo)
        if trovato == nil && !ultimo.isEmpty {
            trovato = richiamo(t.formattedString)
            if trovato == nil && indice > 0 {
                let inizio = t.segments.prefix(indice).map{$0.substring}.joined(separator:" ")
                if let prima = richiamo(inizio) { trovato = prima + " " + testo }
            }
        }
        if trovato == nil && seguito > Date() && testo.range(of: #"(?i)^(e|invece|e invece) (oggi|domani|dopodomani|ieri|stasera|stamattina|questa settimana|la prossima settimana|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)[?.!]*$"#, options:.regularExpression) != nil { trovato = testo }
        // Il riconoscitore può aver chiuso il primo segmento dopo il solo nome.
        if trovato == nil && (continuazione || (attesa > Date() && ultimo.isEmpty)) && !testo.isEmpty {
            continuazione = true
            trovato = "Jarvis " + testo
        }
        guard let frase = trovato else {
            if !ultimo.isEmpty { silenzio?.invalidate(); ultimo = ""; cancella() }
            return
        }
        if frase == ultimo { return }
        ultimo = frase
        silenzio?.invalidate()
        silenzio = Timer.scheduledTimer(withTimeInterval:0.65,repeats:false){ _ in self.consegna() }
    }
    func cancella() {
        attesa = .distantPast
        seguito = .distantPast
        web.evaluateJavaScript("window.dispatchEvent(new Event('jarvis:mac-annulla'))")
    }
    func consegna() {
        guard consentito, let id = sessione, !ultimo.isEmpty, ultimo != inviato else { return }
        inviato = ultimo
        let soloNome = ultimo.range(of:#"(?i)^(?:(?:ehi|ei|hey|ok|ciao|svegliati|sveglia|ascolta)[, ]+)?jarvis[,.!?…: ]*$"#,options:.regularExpression) != nil
        attesa = soloNome ? Date().addingTimeInterval(8) : .distantPast
        indica(soloNome ? "Ti ascolto…" : "In ascolto sul Mac",acceso:true)
        web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('jarvis:mac-frase',{detail:{id,frase}}))",arguments:["id":id,"frase":ultimo],in:nil,in:.page,completionHandler:nil)
    }
    func riparti(_ errore:Bool) {
        if !errore || (ultimo.isEmpty && filtro.quiete >= 1.5) {
            consegna()
            terminaFrase()
            return
        }
        ferma()
        errori += 1
        guard errori < 4 else { indica("Ascolto interrotto · Riprova microfono"); return }
        let n = giro
        DispatchQueue.main.asyncAfter(deadline:.now() + 2) { if self.giro == n { self.avvia() } }
    }
    func terminaFrase() {
        richiesta?.endAudio()
        richiesta = nil
        lavoro?.cancel()
        lavoro = nil
        silenzio?.invalidate(); rinnovo?.invalidate()
        continuazione = false
        silenzio = nil; rinnovo = nil; ultimo = ""; inviato = ""
    }
    func ferma() {
        if let cambioAudio { NotificationCenter.default.removeObserver(cambioAudio) }
        cambioAudio = nil
        attesa = .distantPast
        giro += 1
        terminaFrase()
        coda.removeAll()
        secondi = 0
        filtro = FiltroAudio()
        if let m = motore { m.stop(); m.inputNode.removeTap(onBus:0) }
        motore = nil
    }
}

if CommandLine.arguments.contains("--verifica") {
    let richiamo = Richiamo("Jarvis")
    precondition(richiamo("Ehi Jarvis che ho oggi") != nil)
    precondition(Richiamo("Luna")("Ehi Luna, chiama Luna") == "Ehi Jarvis, chiama Luna")
    precondition(Richiamo("Luna")("Lunare") == nil)
    precondition(Richiamo("Luna")("Jarvis") == nil)
    precondition(Richiamo("Luna Blu")("luna blu") == "Jarvis")
    precondition(Richiamo(nome)(nome) == "Jarvis")
    precondition(richiamo("Jarvis") != nil)
    precondition(richiamo("Non chiamare Jarvis") == nil)
    precondition(interno(home) && !interno(URL(string:"http://example.com/")) && !interno(URL(string:"https://x." + home.host!)))
    var f = FiltroAudio()
    for _ in 0..<1200 { precondition(!f.rileva(0.0003,durata:0.05)) }
    precondition(f.rileva(0.008,durata:0.05) && f.quiete == 0)
    for _ in 0..<61 { _ = f.rileva(0,durata:0.05) }
    precondition(f.quiete >= 3)
    for _ in 0..<400 { _ = f.rileva(0.003,durata:0.05) }
    precondition(!f.rileva(0.003,durata:0.05))
    precondition(f.rileva(0.02,durata:0.05))
    print("Richiamo, origine, silenzio, rumore costante e ripresa verificati")
} else {
    let app = NSApplication.shared
    let delegato = Jarvis()
    app.setActivationPolicy(.regular)
    app.delegate = delegato
    app.run()
}

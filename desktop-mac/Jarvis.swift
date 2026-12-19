import AppKit
import CoreLocation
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
// Il filtro lavora solo sul Mac. Scarta l'audio già letto e conserva la correzione.
func turnoUtente(_ testo: String, eco: String) -> String? {
    let parole = testo.split(whereSeparator: { $0.isWhitespace })
    func norm(_ t:String) -> [String] {
        t.folding(options:[.diacriticInsensitive,.caseInsensitive],locale:Locale(identifier:"it_IT"))
            .split(whereSeparator:{ !$0.isLetter && !$0.isNumber }).map(String.init)
    }
    let voce = norm(eco)
    if voce.isEmpty { return testo.isEmpty ? nil : testo }
    let dette = Set(voce)
    let segnali:Set<String> = ["aspetta","fermo","fermati","basta","stop","annulla","scusa","interrompi","zitto"]
    var nuove = 0, inizio = 0
    for (i,p) in parole.enumerated() {
        guard let w = norm(String(p)).first else { continue }
        if segnali.contains(w) && !dette.contains(w) { return parole.dropFirst(i).joined(separator:" ") }
        if dette.contains(w) { continue }
        if nuove == 0 { inizio = i }
        nuove += 1
        if nuove >= 2 { return parole.dropFirst(inizio < 3 ? 0 : inizio).joined(separator:" ") }
    }
    return nil
}

func attesaVoce(_ testo:String, sospesa:Bool) -> TimeInterval {
    if sospesa { return 1.65 }
    if testo.range(of:#"(?i)^(stop|fermati|basta|annulla|zitto)[.!? ]*$"#,options:.regularExpression) != nil { return 0.30 }
    return 0.55
}

let richiamo = Richiamo(nome)

// Una sola lettura per richiesta. La pagina riceve solo la zona approssimativa.
final class MeteoMac: NSObject, WKScriptMessageHandlerWithReply, CLLocationManagerDelegate {
    private var sensore: CLLocationManager?
    private var risposta: ((Any?, String?) -> Void)?
    private var limite: Timer?
    private var avviato = false

    func userContentController(_ handler: WKUserContentController, didReceive msg: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard msg.frameInfo.isMainFrame, interno(msg.frameInfo.request.url),
              interno(msg.webView?.url), msg.webView?.url?.path == "/",
              msg.body as? String == "zona" else { replyHandler(nil,"origine"); return }
        termina("annullata")
        risposta = replyHandler
        let m = CLLocationManager()
        sensore = m
        m.desiredAccuracy = kCLLocationAccuracyKilometer
        m.delegate = self
        limite = Timer.scheduledTimer(withTimeInterval: 30, repeats: false) { [weak self] _ in self?.termina("tempo") }
        if m.authorizationStatus == .notDetermined { m.requestWhenInUseAuthorization() }
        else { locationManagerDidChangeAuthorization(m) }
    }
    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        guard m === sensore else { return }
        switch m.authorizationStatus {
        case .notDetermined: return
        case .denied, .restricted: termina("negata")
        default:
            if !avviato { avviato = true; m.requestLocation() }
        }
    }
    func locationManager(_ m: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard m === sensore else { return }
        guard let l = locations.last, l.horizontalAccuracy >= 0,
              abs(l.timestamp.timeIntervalSinceNow) < 600 else { termina("assente"); return }
        termina(nil, ["latitude": (l.coordinate.latitude * 10).rounded()/10,
                      "longitude": (l.coordinate.longitude * 10).rounded()/10])
    }
    func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        if m === sensore { termina((error as? CLError)?.code == .denied ? "negata" : "assente") }
    }
    private func termina(_ errore: String?, _ punto: [String:Double]? = nil) {
        limite?.invalidate()
        sensore?.delegate = nil
        sensore?.stopUpdatingLocation()
        sensore = nil
        avviato = false
        let fine = risposta
        risposta = nil
        fine?(punto, errore)
    }
}


// Un solo processo per tutta la conversazione. Nessuna porta di rete.
final class VoceMac: NSObject, WKScriptMessageHandlerWithReply {
    private let cartella = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/Jarvis/Voce")
    var disponibile: Bool {
        ["env/bin/python","voce_locale.py","kokoro-v1.0.onnx","voices-v1.0.bin"].allSatisfy {
            FileManager.default.isReadableFile(atPath:cartella.appendingPathComponent($0).path)
        }
    }
    private let coda = DispatchQueue(label:"jarvis.voce", qos:.userInitiated)
    private let bloccoEpoca = NSLock()
    private var epoca = 0
    private var processo: Process?
    private var ingresso: FileHandle?
    private var uscita: FileHandle?
    private var giro = 0
    private var richieste = 0
    private func avanzaEpoca() {
        bloccoEpoca.lock(); epoca += 1; bloccoEpoca.unlock()
    }
    private func epocaCorrente() -> Int {
        bloccoEpoca.lock(); defer { bloccoEpoca.unlock() }; return epoca
    }
    private func chiudi() {
        try? ingresso?.close()
        if let p = processo, p.isRunning { p.terminate() }
        processo = nil
        ingresso = nil
        uscita = nil
    }
    private func avviaProcesso() throws {
        if processo?.isRunning == true { return }
        chiudi()
        let p = Process(), i = Pipe(), o = Pipe()
        p.executableURL = cartella.appendingPathComponent("env/bin/python")
        p.currentDirectoryURL = cartella
        p.arguments = ["-I", "voce_locale.py"]
        p.standardInput = i
        p.standardOutput = o
        p.standardError = FileHandle.nullDevice
        try p.run()
        processo = p
        ingresso = i.fileHandleForWriting
        uscita = o.fileHandleForReading
    }
    func prepara() {
        guard disponibile else { return }
        coda.async {
            try? self.avviaProcesso()
            self.giro += 1
            let n = self.giro
            self.coda.asyncAfter(deadline:.now()+90) { if self.giro == n { self.chiudi() } }
        }
    }
    private func genera(_ testo:String) throws -> Data {
        try avviaProcesso()
        guard let p = processo, let ingresso, let uscita else { throw CocoaError(.fileReadUnknown) }
        let limite = DispatchWorkItem { if p.isRunning { p.terminate() } }
        DispatchQueue.global().asyncAfter(deadline:.now()+35,execute:limite)
        defer { limite.cancel() }
        var dati = try JSONEncoder().encode(testo)
        dati.append(10)
        try ingresso.write(contentsOf:dati)
        func leggi(_ n:Int) throws -> Data {
            var risposta = Data()
            while risposta.count < n {
                guard let parte = try uscita.read(upToCount:n-risposta.count), !parte.isEmpty else { throw CocoaError(.fileReadCorruptFile) }
                risposta.append(parte)
            }
            return risposta
        }
        let n = try leggi(4).reduce(0) { $0 * 256 + Int($1) }
        guard (45...8000000).contains(n) else { throw CocoaError(.fileReadCorruptFile) }
        return try leggi(n)
    }
    func userContentController(_ handler:WKUserContentController, didReceive msg:WKScriptMessage, replyHandler:@escaping(Any?,String?)->Void) {
        guard msg.frameInfo.isMainFrame, interno(msg.frameInfo.request.url), interno(msg.webView?.url),
              msg.webView?.url?.path == "/", let testo = msg.body as? String,
              !testo.isEmpty, testo.utf8.count <= 2400 else { replyHandler(nil,"richiesta non valida"); return }
        if testo == "__ferma__" {
            avanzaEpoca()
            replyHandler(nil, nil)
            return
        }
        guard richieste < 8 else { replyHandler(nil,"richiesta non valida"); return }
        let miaEpoca = epocaCorrente()
        richieste += 1
        coda.async {
            if self.epocaCorrente() != miaEpoca {
                DispatchQueue.main.async {
                    self.richieste -= 1
                    replyHandler(nil,"annullata")
                }
                return
            }
            let dati = try? self.genera(testo).base64EncodedString()
            if dati == nil { self.chiudi() }
            self.giro += 1
            let n = self.giro
            self.coda.asyncAfter(deadline:.now()+90) { if self.giro == n { self.chiudi() } }
            let scartata = self.epocaCorrente() != miaEpoca
            DispatchQueue.main.async {
                self.richieste -= 1
                if scartata { replyHandler(nil,"annullata") }
                else { replyHandler(dati,dati == nil ? "voce non disponibile" : nil) }
            }
        }
    }
}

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
    var scadenzaTurno = Date.distantPast
    var turno: String?
    var ecoTurno = ""
    var interrotto = false
    var seguito = Date.distantPast
    let voceLocale = VoceMac()
    let memoriaChat = MemoriaMac()
    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(WKUserScript(source:"window.jarvisDialogoMac = 1; window.jarvisMemoriaIX = true; window.jarvisRicordiDialogo = true; window.jarvisVoceInPausa = true", injectionTime:.atDocumentStart, forMainFrameOnly:true))
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.inactiveSchedulingPolicy = .throttle
        // Solo animazioni CSS cicliche. Lascia terminare transizioni e messaggi.
        let risparmio = """
        (() => {
          // Evita ridisegni continui degli aloni e dei bordi, anche sugli pseudo-elementi.
          const stile = document.createElement('style');
          stile.textContent = `
            [data-look="nuovo"] body:has(.rq-largo)::before,
            [data-look="nuovo"] .rq-largo::after,
            [data-look="nuovo"] .rq-ora::after,
            .home-orbit .card::after, .home-scroll-hint,
            .jarvis-orb-halo, .jarvis-orb-scan,
            .casa-room.ha-badge::after, .jv-faccia, .jv-faccia i,
            #capture-bar .mic-btn.hands-free { animation: none !important; }
            .casa-room.ha-badge::after { opacity: .65; }
          `;
          document.head.append(stile);
          const ferme = new WeakSet();
          function pausa(a) {
            if (a instanceof CSSAnimation && a.playState === 'running' &&
                a.effect?.getTiming().iterations === Infinity) {
              a.pause();
              ferme.add(a);
            }
          }
          function nuova(e) {
            for (const a of e.target.getAnimations()) pausa(a);
          }
          function aggiorna() {
            if (document.hidden || !document.hasFocus()) {
              document.addEventListener('animationstart', nuova, true);
              document.getAnimations().forEach(pausa);
            } else {
              document.removeEventListener('animationstart', nuova, true);
              for (const a of document.getAnimations()) {
                if (!ferme.delete(a)) continue;
                if (a.playState === 'paused' && a.effect?.target?.isConnected) a.play();
              }
            }
          }
          window.addEventListener('blur', aggiorna);
          window.addEventListener('focus', aggiorna);
          document.addEventListener('visibilitychange', aggiorna);
          aggiorna();
        })();
        """
        config.userContentController.addUserScript(WKUserScript(source:risparmio, injectionTime:.atDocumentEnd, forMainFrameOnly:true))
        config.userContentController.addScriptMessageHandler(memoriaChat,contentWorld:.page,name:"memoriaMac")
        config.userContentController.addScriptMessageHandler(MeteoMac(), contentWorld: .page, name: "meteoMac")
        if voceLocale.disponibile {
            config.userContentController.addScriptMessageHandler(voceLocale, contentWorld:.page, name:"voceMac")
        }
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
        let versione = Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as? String ?? "1"
        let mark = Bundle.main.object(forInfoDictionaryKey:"JarvisMark") as? String ?? "I"
        menu.addItem(withTitle:"\(nome) · Mark \(mark) · v\(versione)",action:nil,keyEquivalent:"")
        menu.addItem(stato)
        for m in [menu, principale] {
            m.addItem(withTitle:"Freefall · Assistente schermo…",action:#selector(leggiFinestra),keyEquivalent:"").target = self
        }
        if voceLocale.disponibile {
            menu.addItem(withTitle:"Prova voce locale",action:#selector(provaVoceLocale),keyEquivalent:"").target = self
        }
        menu.addItem(.separator())
        menu.addItem(withTitle:"Apri \(nome)",action:#selector(mostra),keyEquivalent:"").target = self
        pausa.target = self
        pausa.title = sospeso ? "Riprendi ascolto" : "Sospendi ascolto"
        principale.addItem(withTitle:"Pausa o ripresa ascolto",action:#selector(toggle),keyEquivalent:"m").target = self
        principale.items.last?.keyEquivalentModifierMask = [.command,.shift]
        menu.addItem(pausa)
        menu.addItem(withTitle:"Riprova microfono",action:#selector(riprova),keyEquivalent:"").target = self
        let memoria = menu.addItem(withTitle:"Memoria automatica",action:#selector(toggleMemoria(_:)),keyEquivalent:"")
        memoria.target = self
        memoria.state = UserDefaults.standard.bool(forKey:"memoriaAutomaticaDisattivata") ? .off : .on
        menu.addItem(withTitle:"Permessi…",action:#selector(apriPermessi),keyEquivalent:"").target = self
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
        } else {
            ricarica()
            DispatchQueue.main.asyncAfter(deadline:.now()+1.2) { Permessi.chiediAlPrimoAvvio(nome) }
        }
    }
    func indica(_ testo:String, acceso:Bool = false) {
        stato.title = testo
        let simbolo = acceso ? "waveform" : "mic.slash"
        barra.button?.image = NSImage(systemSymbolName:simbolo,accessibilityDescription:nome + " · " + testo)
        barra.button?.title = barra.button?.image == nil ? nome : ""
        barra.button?.toolTip = testo
        finestra.title = "\(nome) · " + testo
    }
    @objc func provaVoceLocale() {
        guard interno(web.url), web.url?.path == "/" else { return }
        web.evaluateJavaScript("window.dispatchEvent(new Event('jarvis:prova-voce-locale'))")
    }
    @objc func apriPermessi() {
        mostra()
        Permessi.mostra(nome, primoAvvio: false)
    }
    private var letturaAttiva = false
    @objc func leggiFinestra() {
        guard !letturaAttiva else { return }
        letturaAttiva = true
        Task { @MainActor in
            defer { letturaAttiva = false }
            await Schermo.apri(web)
        }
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
    @objc func toggleMemoria(_ voce:NSMenuItem) {
        let spegni = voce.state == .on
        UserDefaults.standard.set(spegni,forKey:"memoriaAutomaticaDisattivata")
        if spegni { memoriaChat.interrompiAnalisi() }
        voce.state = spegni ? .off : .on
    }
    @objc func toggle() {
        sospeso.toggle()
        UserDefaults.standard.set(sospeso,forKey:"pausaManuale")
        web.evaluateJavaScript("window.jarvisVoceInPausa = \(sospeso)")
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
        memoriaChat.interrompiAnalisi()
        sessione = nil; ferma(); indica("Collegamento…")
    }
    func webView(_ view: WKWebView,didFinish navigation: WKNavigation!) {
        if interno(view.url) { view.evaluateJavaScript("window.jarvisVoceInPausa = \(sospeso)") }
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
        case "dialogo":
            guard !sospeso && blocchi.isEmpty else { return }
            sessione = id
            errori = 0
            ecoTurno = ""
            interrotto = false
            terminaFrase()
            coda.removeAll()
            secondi = 0
            if motore == nil { avvia() }
            guard motore != nil else { return }
            turno = id
            scadenzaTurno = Date().addingTimeInterval(75)
            indica("Conversazione aperta", acceso:true)
        case "lettura" where turno == id:
            scadenzaTurno = Date().addingTimeInterval(45)
            ecoTurno = String((ecoTurno + " " + (dati["testo"] ?? "")).suffix(1400))
        case "ascolta" where turno == id:
            scadenzaTurno = Date().addingTimeInterval(20)
            // Dopo «aspetta» il seguito può essere già nel microfono.
            if !interrotto {
                terminaFrase()
                coda.removeAll()
                secondi = 0
            }
            ecoTurno = ""
            interrotto = false
            indica("Ti ascolto…", acceso:true)
        case "inizia":
            guard sessione != id else { return }
            sessione = id
            turno = nil
            ecoTurno = ""
            interrotto = false
            terminaFrase()
            coda.removeAll()
            secondi = 0
            if sospeso || !blocchi.isEmpty { indica("In pausa") }
            else if motore == nil { riprova() }
            else { errori = 0; indica("In ascolto sul Mac", acceso:true) }
        case "seguito": seguito = Date().addingTimeInterval(12)
        case "fine" where id == sessione:
            sessione = nil
            turno = nil
            ecoTurno = ""
            interrotto = false
            terminaFrase()
            coda.removeAll()
            secondi = 0
            indica("Ascolto sospeso")
            // Breve margine prima di fermare il motore audio: evita riavvii inutili tra turni ravvicinati.
            let n = giro
            DispatchQueue.main.asyncAfter(deadline:.now()+0.25) { [weak self] in
                guard let self, self.sessione == nil, self.giro == n else { return }
                self.ferma()
            }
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
        // Anche quando WebKit rallenta i timer in background, il Mac chiude il turno.
        if turno != nil && Date() >= scadenzaTurno {
            sessione = nil
            ferma()
            indica("Conversazione conclusa")
            return
        }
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
        if turno != nil { req.contextualStrings += ["Aspetta","fermati","ambientala","continua","riprendi"] }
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
        if let id = turno {
            guard let parlato = turnoUtente(testo, eco:ecoTurno) else { return }
            if !interrotto {
                interrotto = true
                scadenzaTurno = Date().addingTimeInterval(20)
                web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('jarvis:turno-inizio',{detail:{id}}))",arguments:["id":id],in:nil,in:.page,completionHandler:nil)
            }
            guard ultimo != parlato else { return }
            ultimo = parlato
            silenzio?.invalidate()
            let sospesa = parlato.range(of:#"(?i)^(aspetta|scusa|un attimo|fermo)[,.!?… ]*$"#,options:.regularExpression) != nil || parlato.range(of:#"(?i)\b(?:che|per|con|se|di|vorrei|stavo|una|un|e|ma|perché|come|quindi|secondo|mi|il|la)$"#,options:.regularExpression) != nil
            let attesa = attesaVoce(parlato,sospesa:sospesa)
            let immediata = attesa <= 0.35
            silenzio = Timer.scheduledTimer(withTimeInterval:attesa,repeats:false){ [weak self] _ in
                guard let self, self.turno == id, self.ultimo == parlato else { return }
                if !sospesa && !immediata && self.filtro.quiete < 0.20 {
                    // Se sta ancora parlando, lascia spazio al prossimo risultato parziale.
                    self.silenzio = Timer.scheduledTimer(withTimeInterval:0.85-attesa,repeats:false){ [weak self] _ in
                        guard let self, self.turno == id, self.ultimo == parlato else { return }
                        self.consegna()
                    }
                } else { self.consegna() }
            }
            return
        }
        var trovato = richiamo(testo)
        if trovato == nil && !ultimo.isEmpty {
            trovato = richiamo(t.formattedString)
            if trovato == nil && indice > 0 {
                let inizio = t.segments.prefix(indice).map{$0.substring}.joined(separator:" ")
                if let prima = richiamo(inizio) { trovato = prima + " " + testo }
            }
        }
        if trovato == nil && seguito > Date() && testo.range(of: #"(?i)^(?:(?:e|invece|e invece) (?:oggi|domani|dopodomani|ieri|stasera|stamattina|questa settimana|la prossima settimana|lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica)|approfondisci|spiegami(?: meglio)?|spiega(?: meglio)?|dimmi di pi[uù]|continua|riassumi|ripeti|perch[eé]|in che senso|cio[eè]|fai un esempio|altro|e poi|e quindi|e invece)[?.!]*$"#, options:.regularExpression) != nil { trovato = testo }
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
        if turno == id {
            web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('jarvis:turno-frase',{detail:{id,frase}}))",arguments:["id":id,"frase":ultimo],in:nil,in:.page,completionHandler:nil)
            terminaFrase()
            return
        }
        let soloNome = ultimo.range(of:#"(?i)^(?:(?:ehi|ei|hey|ok|ciao|svegliati|sveglia|ascolta)[, ]+)?jarvis[,.!?…: ]*$"#,options:.regularExpression) != nil
        attesa = soloNome ? Date().addingTimeInterval(8) : .distantPast
        if !soloNome { voceLocale.prepara() }
        indica(soloNome ? "Ti ascolto…" : "In ascolto sul Mac",acceso:true)
        web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('jarvis:mac-frase',{detail:{id,frase}}))",arguments:["id":id,"frase":ultimo],in:nil,in:.page,completionHandler:nil)
    }
    func riparti(_ errore:Bool) {
        if !errore || (ultimo.isEmpty && filtro.quiete >= 1.5) {
            consegna()
            terminaFrase()
            return
        }
        errori += 1
        // Un errore momentaneo di riconoscimento durante un turno aperto non deve chiudere la conversazione.
        if turno != nil && errori < 3 {
            consegna()
            terminaFrase()
            return
        }
        ferma()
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
        if let id = turno {
            turno = nil
            ecoTurno = ""
            interrotto = false
            web.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('jarvis:turno-fine',{detail:{id}}))",arguments:["id":id],in:nil,in:.page,completionHandler:nil)
        }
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

if CommandLine.arguments.contains("--ocr-locale") { do { try Schermo.worker() } catch { exit(2) } } else if CommandLine.arguments.contains("--test-schermo") { Schermo.prova() } else if CommandLine.arguments.contains("--verifica") {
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
    precondition(turnoUtente("domani alle nove",eco:"Ci vediamo domani alle nove.") == nil)
    precondition(turnoUtente("domani alle nove aspetta cambiamo argomento",eco:"Domani alle nove") == "aspetta cambiamo argomento")
    precondition(turnoUtente("sul mare aspetta ambientala in montagna",eco:"Una storia sul mare") == "aspetta ambientala in montagna")
    precondition(attesaVoce("Aspetta",sospesa:true) == 1.65)
    precondition(attesaVoce("Fermati",sospesa:false) == 0.30)
    precondition(attesaVoce("E come finisce",sospesa:false) == 0.55)
    precondition(turnoUtente("stop",eco:"Puoi scegliere") == "stop")
    precondition(turnoUtente("E il Milan?",eco:"") == "E il Milan?")
    precondition(turnoUtente("parliamo di cinema",eco:"Ti racconto una storia") != nil)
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

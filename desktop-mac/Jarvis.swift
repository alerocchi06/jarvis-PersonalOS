import AppKit
import CoreLocation
import AVFoundation
import IOKit.ps
import WebKit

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
    guard b.frameLength > 0, let copia = AVAudioPCMBuffer(pcmFormat: b.format, frameCapacity: b.frameLength) else { return nil }
    copia.frameLength = b.frameLength
    let dest = UnsafeMutableAudioBufferListPointer(copia.mutableAudioBufferList)
    for (i, src) in UnsafeMutableAudioBufferListPointer(b.mutableAudioBufferList).enumerated() {
        guard let a = src.mData, let z = dest[i].mData, src.mDataByteSize <= dest[i].mDataByteSize else { return nil }
        memcpy(z, a, Int(src.mDataByteSize))
    }
    return copia
}

let nome = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? ""
let home: URL = {
    guard let indirizzo = Bundle.main.object(forInfoDictionaryKey: "SitoAssistente") as? String,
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
            NSRegularExpression.escapedPattern(for: nome)
        re = try! NSRegularExpression(pattern: #"(?i)(?:^|[.!?]\s+)((?:(?:ehi|ei|hey|ok|ciao|svegliati|sveglia|ascolta)[, ]+)?)(?:\#(alternative))(?=$|[\s,.!?…:])(.*)$"#)
    }
    func callAsFunction(_ frase: String) -> String? {
        guard let m = re.firstMatch(in: frase, range: NSRange(frase.startIndex..., in: frase)),
              let saluto = Range(m.range(at: 1), in: frase),
              let comando = Range(m.range(at: 2), in: frase) else { return nil }
        return String(frase[saluto]) + "Jarvis" + String(frase[comando])
    }
}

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
              msg.body as? String == "zona" else { replyHandler(nil, "origine"); return }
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
        termina(nil, ["latitude": (l.coordinate.latitude * 10).rounded() / 10,
                      "longitude": (l.coordinate.longitude * 10).rounded() / 10])
    }
    func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        if m === sensore { termina((error as? CLError)?.code == .denied ? "negata" : "assente") }
    }
    private func termina(_ errore: String?, _ punto: [String: Double]? = nil) {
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

final class FinestraJarvis: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

final class Jarvis: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, NSWindowDelegate {
    var finestra: FinestraJarvis!
    var web: WKWebView!
    var barra: NSStatusItem!
    var stato = NSMenuItem(title: "Accedi a \(nome)", action: nil, keyEquivalent: "")
    var pausa = NSMenuItem(title: "Sospendi ascolto", action: #selector(toggle), keyEquivalent: "")
    let memoriaChat = MemoriaMac()
    var timerBatteria: Timer?
    var allarmeBatteriaSuonato = false
    var miniHudAttivo = false
    var frameNormale: NSRect?
    var voceMenuHud: NSMenuItem?
    lazy var voce = VoceMotore(nome: nome, sospesoIniziale: UserDefaults.standard.bool(forKey: "pausaManuale")) { [weak self] testo, acceso in
        self?.indica(testo, acceso: acceso)
    }
    lazy var voceCompat = VoceMacCompat(kokoro: voce.kokoro)

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        let statoPausa = voce.eSospeso ? "true" : "false"
        config.userContentController.addUserScript(WKUserScript(
            source: "window.jarvisVoceV2 = 1; window.jarvisMemoriaIX = true; window.jarvisRicordiDialogo = true; window.jarvisVoceInPausa = \(statoPausa);",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.inactiveSchedulingPolicy = .throttle
        // Solo animazioni CSS cicliche. Lascia terminare transizioni e messaggi.
        let risparmio = """
        (() => {
          const stile = document.createElement('style');
          stile.textContent = `
            [data-look="nuovo"] body:has(.rq-largo)::before,
            [data-look="nuovo"] .rq-largo::after,
            [data-look="nuovo"] .rq-ora::after,
            .home-orbit .card::after, .home-scroll-hint,
            .jarvis-orb-halo, .jarvis-orb-scan,
            .casa-room.ha-badge::after { animation: none !important; }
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
        config.userContentController.addUserScript(WKUserScript(source: risparmio, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        config.userContentController.addScriptMessageHandler(memoriaChat, contentWorld: .page, name: "memoriaMac")
        config.userContentController.addScriptMessageHandler(MeteoMac(), contentWorld: .page, name: "meteoMac")
        if voce.kokoro.disponibile {
            config.userContentController.addScriptMessageHandler(voceCompat, contentWorld: .page, name: "voceMac")
        }
        config.userContentController.add(voce, name: "voceV2")

        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        voce.collegaWeb(web)
        voce.onApriSchermo = { [weak self] in self?.leggiFinestra() }
        voce.onApriPermessi = { [weak self] in self?.apriPermessi() }
        voce.onToggleMiniHud = { [weak self] in self?.toggleMiniHud() }
        voce.onRidimensionaMiniHud = { [weak self] altezza in self?.ridimensionaMiniHud(altezza) }

        finestra = FinestraJarvis(contentRect: NSRect(x: 0, y: 0, width: 1160, height: 780), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
        finestra.isReleasedWhenClosed = false
        finestra.delegate = self
        finestra.title = nome
        finestra.minSize = NSSize(width: 420, height: 540)
        finestra.contentView = web
        finestra.center()
        finestra.setFrameAutosaveName("Jarvis")

        let menus = NSMenu()
        NSApp.mainMenu = menus
        let principale = NSMenu()
        menus.addItem(withTitle: nome, action: nil, keyEquivalent: "").submenu = principale
        principale.addItem(withTitle: "Mostra \(nome)", action: #selector(mostra), keyEquivalent: "1").target = self
        principale.addItem(withTitle: "Ricarica", action: #selector(ricarica), keyEquivalent: "r").target = self
        principale.addItem(withTitle: "Nascondi \(nome)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        principale.addItem(withTitle: "Esci da \(nome)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = NSMenu(title: "Modifica")
        menus.addItem(withTitle: "Modifica", action: nil, keyEquivalent: "").submenu = edit
        for (titolo, azione, tasto) in [("Annulla", "undo:", "z"), ("Taglia", "cut:", "x"), ("Copia", "copy:", "c"), ("Incolla", "paste:", "v"), ("Seleziona tutto", "selectAll:", "a")] {
            edit.addItem(withTitle: titolo, action: Selector(azione), keyEquivalent: tasto)
        }

        barra = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        let menu = NSMenu()
        let versione = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1"
        let mark = Bundle.main.object(forInfoDictionaryKey: "JarvisMark") as? String ?? "I"
        menu.addItem(withTitle: "\(nome) · Mark \(mark) · v\(versione)", action: nil, keyEquivalent: "")
        menu.addItem(stato)
        for m in [menu, principale] {
            m.addItem(withTitle: "Freefall · Assistente schermo…", action: #selector(leggiFinestra), keyEquivalent: "").target = self
        }
        let titoloProva = voce.kokoro.disponibile ? "Prova voce locale" : "Prova voce"
        menu.addItem(withTitle: titoloProva, action: #selector(provaVoceLocale), keyEquivalent: "").target = self
        menu.addItem(.separator())
        menu.addItem(withTitle: "Apri \(nome)", action: #selector(mostra), keyEquivalent: "").target = self
        pausa.target = self
        pausa.title = voce.eSospeso ? "Riprendi ascolto" : "Sospendi ascolto"
        principale.addItem(withTitle: "Pausa o ripresa ascolto", action: #selector(toggle), keyEquivalent: "m").target = self
        principale.items.last?.keyEquivalentModifierMask = [.command, .shift]
        principale.addItem(withTitle: "Mini-HUD vetro", action: #selector(toggleMiniHud), keyEquivalent: "u").target = self
        principale.items.last?.keyEquivalentModifierMask = [.command, .shift]
        let hudItem = menu.addItem(withTitle: "Mini-HUD vetro", action: #selector(toggleMiniHud), keyEquivalent: "")
        hudItem.target = self
        voceMenuHud = hudItem
        menu.addItem(pausa)
        menu.addItem(withTitle: "Riprova microfono", action: #selector(riprova), keyEquivalent: "").target = self
        let memoria = menu.addItem(withTitle: "Memoria automatica", action: #selector(toggleMemoria(_:)), keyEquivalent: "")
        memoria.target = self
        memoria.state = UserDefaults.standard.bool(forKey: "memoriaAutomaticaDisattivata") ? .off : .on
        menu.addItem(withTitle: "Permessi…", action: #selector(apriPermessi), keyEquivalent: "").target = self
        menu.addItem(withTitle: "Esci da \(nome)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
        barra.menu = menu
        indica("Accedi a \(nome)")

        let centro = NSWorkspace.shared.notificationCenter
        centro.addObserver(self, selector: #selector(blocca), name: NSWorkspace.screensDidSleepNotification, object: nil)
        centro.addObserver(self, selector: #selector(blocca), name: NSWorkspace.sessionDidResignActiveNotification, object: nil)
        centro.addObserver(self, selector: #selector(sblocca), name: NSWorkspace.sessionDidBecomeActiveNotification, object: nil)
        centro.addObserver(self, selector: #selector(sblocca), name: NSWorkspace.screensDidWakeNotification, object: nil)
        for (n, sel) in [("com.apple.screenIsLocked", #selector(blocca)), ("com.apple.screenIsUnlocked", #selector(sblocca))] {
            DistributedNotificationCenter.default().addObserver(self, selector: sel, name: Notification.Name(n), object: nil)
        }
        mostra()
        if CommandLine.arguments.contains("--verifica-finestra") {
            web.load(URLRequest(url: home.appendingPathComponent("login")))
            DispatchQueue.main.asyncAfter(deadline: .now() + 20) { exit(2) }
        } else {
            ricarica()
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) { Permessi.chiediAlPrimoAvvio(nome) }
        }
    }

    func indica(_ testo: String, acceso: Bool = false) {
        stato.title = testo
        pausa.title = voce.eSospeso ? "Riprendi ascolto" : "Sospendi ascolto"
        let simbolo = acceso ? "waveform" : "mic.slash"
        barra.button?.image = NSImage(systemSymbolName: simbolo, accessibilityDescription: nome + " · " + testo)
        barra.button?.title = barra.button?.image == nil ? nome : ""
        barra.button?.toolTip = testo
        finestra.title = "\(nome) · " + testo
    }

    @objc func provaVoceLocale() {
        voce.provaVoceLocale()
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
    @objc func mostra() {
        finestra.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        voce.sbloccaTuttoEAvvia()
    }
    func applicationDidBecomeActive(_ notification: Notification) {
        voce.sbloccaTuttoEAvvia()
    }
    @objc func ricarica() { web.load(URLRequest(url: home)) }
    func tipo(_ n: Notification) -> String {
        switch n.name {
        case NSWorkspace.screensDidSleepNotification, NSWorkspace.screensDidWakeNotification: return "schermo"
        case NSWorkspace.sessionDidResignActiveNotification, NSWorkspace.sessionDidBecomeActiveNotification: return "sessione"
        default: return "blocco"
        }
    }
    @objc func blocca(_ n: Notification) {
        voce.aggiungiBlocco(tipo(n))
    }
    @objc func sblocca(_ n: Notification) {
        let sbloccoSchermo = (n.name.rawValue == "com.apple.screenIsUnlocked" || n.name == NSWorkspace.screensDidWakeNotification)
        voce.rimuoviBlocco(tipo(n), sbloccaTutti: sbloccoSchermo)
    }
    @objc func toggleMemoria(_ voceItem: NSMenuItem) {
        let spegni = voceItem.state == .on
        UserDefaults.standard.set(spegni, forKey: "memoriaAutomaticaDisattivata")
        if spegni { memoriaChat.interrompiAnalisi() }
        voceItem.state = spegni ? .off : .on
    }
    @objc func toggle() {
        voce.impostaSospeso(!voce.eSospeso)
        pausa.title = voce.eSospeso ? "Riprendi ascolto" : "Sospendi ascolto"
    }
    @objc func riprova() {
        voce.riprovaMicrofono()
    }
    private func sincronizzaStatoMiniHudAlWeb() {
        let flag = miniHudAttivo ? "1" : ""
        let js = "if('\(flag)'){document.documentElement.dataset.miniHud='1';}else{delete document.documentElement.dataset.miniHud;}window.dispatchEvent(new CustomEvent('jarvis:mini-hud-mac',{detail:{attivo:\(miniHudAttivo ? "true" : "false")}}));"
        web.evaluateJavaScript(js, completionHandler: nil)
    }

    private func ridimensionaMiniHud(_ altezza: CGFloat) {
        guard miniHudAttivo else { return }
        let h = max(62, min(320, altezza))
        let f = finestra.frame
        guard abs(f.height - h) > 2 else { return }
        // Ancorato al bordo superiore: si allunga e si richiude verso il basso come la Dynamic Island
        let nuovo = NSRect(x: f.origin.x, y: f.maxY - h, width: f.width, height: h)
        finestra.setFrame(nuovo, display: true, animate: true)
    }

    @objc func toggleMiniHud() {
        miniHudAttivo.toggle()
        voceMenuHud?.state = miniHudAttivo ? .on : .off
        if miniHudAttivo {
            frameNormale = finestra.frame
            web.setValue(false, forKey: "drawsBackground")
            finestra.contentView = web
            finestra.styleMask = [.borderless]
            finestra.isOpaque = false
            finestra.backgroundColor = .clear
            finestra.hasShadow = false
            finestra.isMovableByWindowBackground = true
            finestra.level = .floating
            finestra.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            finestra.minSize = NSSize(width: 360, height: 62)
            let schermo = (finestra.screen ?? NSScreen.main)?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
            let w: CGFloat = min(470, max(400, schermo.width * 0.34))
            let h: CGFloat = 64
            let rect = NSRect(x: round(schermo.midX - w / 2), y: schermo.maxY - h - 10, width: w, height: h)
            finestra.setFrame(rect, display: true, animate: true)
            finestra.makeKeyAndOrderFront(nil)
        } else {
            web.setValue(true, forKey: "drawsBackground")
            finestra.styleMask = [.titled, .closable, .resizable, .miniaturizable]
            finestra.titleVisibility = .visible
            finestra.titlebarAppearsTransparent = false
            finestra.isMovableByWindowBackground = false
            finestra.contentView = web
            finestra.isOpaque = true
            finestra.backgroundColor = .windowBackgroundColor
            finestra.hasShadow = true
            finestra.level = .normal
            finestra.collectionBehavior = []
            finestra.minSize = NSSize(width: 420, height: 540)
            if let f = frameNormale {
                finestra.setFrame(f, display: true, animate: true)
            }
            finestra.makeKeyAndOrderFront(nil)
        }
        sincronizzaStatoMiniHudAlWeb()
    }
    func windowShouldClose(_ sender: NSWindow) -> Bool { sender.orderOut(nil); return false }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool { mostra(); return true }
    func applicationWillTerminate(_ notification: Notification) {
        timerBatteria?.invalidate()
        voce.spegniTutto()
    }

    private func leggiStatoBatteria() -> (percentuale: Int, inCarica: Bool)? {
        guard let blob = IOPSCopyPowerSourcesInfo()?.takeRetainedValue(),
              let list = IOPSCopyPowerSourcesList(blob)?.takeRetainedValue() as? [CFTypeRef] else { return nil }
        for ps in list {
            guard let info = IOPSGetPowerSourceDescription(blob, ps)?.takeUnretainedValue() as? [String: Any],
                  let curr = info[kIOPSCurrentCapacityKey as String] as? Int,
                  let maxCap = info[kIOPSMaxCapacityKey as String] as? Int, maxCap > 0 else { continue }
            let pct = max(0, min(100, Int(round(Double(curr) * 100.0 / Double(maxCap)))))
            let fonte = info[kIOPSPowerSourceStateKey as String] as? String ?? ""
            let inCarica = (fonte == (kIOPSACPowerValue as String)) || (info[kIOPSIsChargingKey as String] as? Bool == true)
            return (pct, inCarica)
        }
        return nil
    }

    private func inviaBatteriaAlWeb() {
        guard let b = leggiStatoBatteria() else { return }
        let allarme = !b.inCarica && b.percentuale < 20
        if allarme && !allarmeBatteriaSuonato {
            allarmeBatteriaSuonato = true
            NSSound(named: NSSound.Name("Basso"))?.play()
        } else if !allarme {
            allarmeBatteriaSuonato = false
        }
        let js = "window.jarvisBatteria={percentuale:\(b.percentuale),inCarica:\(b.inCarica ? "true" : "false"),allarme:\(allarme ? "true" : "false")};window.dispatchEvent(new CustomEvent('jarvis:batteria-mac',{detail:window.jarvisBatteria}));"
        DispatchQueue.main.async { [weak self] in
            self?.web?.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    private func avviaControlloBatteria() {
        inviaBatteriaAlWeb()
        timerBatteria?.invalidate()
        timerBatteria = Timer.scheduledTimer(withTimeInterval: 60, repeats: true) { [weak self] _ in
            self?.inviaBatteriaAlWeb()
        }
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if interno(url) && action.targetFrame != nil { decisionHandler(.allow); return }
        if action.navigationType == .linkActivated, let url, ["https", "http", "mailto", "tel"].contains(url.scheme ?? "") { NSWorkspace.shared.open(url) }
        decisionHandler(.cancel)
    }
    func webView(_ view: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        memoriaChat.interrompiAnalisi()
        voce.paginaCaricata(valida: false)
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        let valida = interno(view.url) && view.url?.path == "/"
        if valida {
            voce.paginaCaricata(valida: true)
            avviaControlloBatteria()
            if miniHudAttivo {
                sincronizzaStatoMiniHudAlWeb()
            }
        } else if view.url?.path == "/login" {
            voce.paginaCaricata(valida: false)
            indica("Accedi a \(nome)")
            if CommandLine.arguments.contains("--verifica-finestra") {
                view.evaluateJavaScript("!!document.querySelector('input[type=password]') && !!window.webkit.messageHandlers.voceV2") { value, _ in
                    print("Accesso e collegamento Mac v2", value as? Bool == true)
                    exit(value as? Bool == true ? 0 : 1)
                }
            }
        }
    }
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        voce.paginaCaricata(valida: false)
        ricarica()
    }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        indica("Connessione assente · ⌘R per riprovare")
    }
}

if CommandLine.arguments.contains("--ocr-locale") {
    do { try Schermo.worker() } catch { exit(2) }
} else if CommandLine.arguments.contains("--test-schermo") {
    Schermo.prova()
} else if CommandLine.arguments.contains("--test-voce") {
    VoceMotore.eseguiProve()
} else if CommandLine.arguments.contains("--verifica") {
    let richiamo = Richiamo("Jarvis")
    precondition(richiamo("Ehi Jarvis che ho oggi") != nil)
    precondition(Richiamo("Luna")("Ehi Luna, chiama Luna") == "Ehi Jarvis, chiama Luna")
    precondition(Richiamo("Luna")("Lunare") == nil)
    precondition(Richiamo("Luna")("Jarvis") == nil)
    precondition(Richiamo("Luna Blu")("luna blu") == "Jarvis")
    precondition(Richiamo(nome)(nome) == "Jarvis")
    precondition(richiamo("Jarvis") != nil)
    precondition(richiamo("Non chiamare Jarvis") == nil)
    precondition(interno(home) && !interno(URL(string: "http://example.com/")) && !interno(URL(string: "https://x." + home.host!)))
    var f = FiltroAudio()
    for _ in 0..<1200 { precondition(!f.rileva(0.0003, durata: 0.05)) }
    precondition(f.rileva(0.008, durata: 0.05) && f.quiete == 0)
    for _ in 0..<61 { _ = f.rileva(0, durata: 0.05) }
    precondition(f.quiete >= 3)
    for _ in 0..<400 { _ = f.rileva(0.003, durata: 0.05) }
    precondition(!f.rileva(0.003, durata: 0.05))
    precondition(f.rileva(0.02, durata: 0.05))
    VoceMotore.eseguiProve()
    print("Richiamo, origine, silenzio, rumore costante e VoceMotore v2 verificati")
} else {
    let app = NSApplication.shared
    let delegato = Jarvis()
    app.setActivationPolicy(.regular)
    app.delegate = delegato
    app.run()
}

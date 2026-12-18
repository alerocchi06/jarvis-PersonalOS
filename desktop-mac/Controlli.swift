import AppKit
import ScreenCaptureKit
import ApplicationServices

struct Bersaglio {
    let elemento: AXUIElement
    let ruolo: String
    let titolo: String
    let rettangolo: CGRect
    var scrive: Bool { ruolo != "AXButton" }
    static func dato(_ e: AXUIElement,_ k: String) -> CFTypeRef? {
        var v: CFTypeRef?
        guard AXUIElementCopyAttributeValue(e,k as CFString,&v) == .success else { return nil }
        return v
    }
    static func area(_ e: AXUIElement) -> CGRect? {
        var r = CGRect.zero
        guard let p = dato(e,"AXPosition"), let s = dato(e,"AXSize"),
              CFGetTypeID(p) == AXValueGetTypeID(), CFGetTypeID(s) == AXValueGetTypeID(),
              AXValueGetValue(p as! AXValue,.cgPoint,&r.origin),
              AXValueGetValue(s as! AXValue,.cgSize,&r.size), !r.isEmpty else { return nil }
        return r
    }
    static func consentito(_ ruolo:String, _ tipo:String?, _ attivo:Bool) -> Bool {
        attivo && ["AXButton","AXTextField","AXTextArea"].contains(ruolo) &&
        ["","AXSearchField","AXStandardButton"].contains(tipo ?? "")
    }
    static func verifica(_ e: AXUIElement, _ pid:pid_t, _ finestra:AXUIElement) -> Bersaglio? {
        var id:pid_t = 0
        guard AXUIElementGetPid(e,&id) == .success, id == pid,
              let ruolo = dato(e,"AXRole") as? String,
              consentito(ruolo,dato(e,"AXSubrole") as? String,dato(e,"AXEnabled") as? Bool == true),
              let padre = dato(e,"AXWindow"), CFEqual(padre,finestra),
              let r = area(e), let f = area(finestra), f.contains(r),
              dato(e,"AXHidden") as? Bool != true else { return nil }
        let titolo = ["AXTitle","AXDescription","AXPlaceholderValue"].compactMap { dato(e,$0) as? String }.first { !$0.isEmpty } ?? ""
        if ruolo == "AXButton" {
            var azioni:CFArray?
            guard !titolo.isEmpty, AXUIElementCopyActionNames(e,&azioni) == .success,
                  (azioni as? [String])?.contains("AXPress") == true else { return nil }
        } else {
            var ok:DarwinBoolean = false
            guard AXUIElementIsAttributeSettable(e,"AXSelectedText" as CFString,&ok) == .success, ok.boolValue,
                  selezioneVuota(e) else { return nil }
        }
        return Bersaglio(elemento:e,ruolo:ruolo,titolo:titolo,rettangolo:r)
    }
    static func selezioneVuota(_ e:AXUIElement) -> Bool {
        var range = CFRange()
        guard let v = dato(e,"AXSelectedTextRange"), CFGetTypeID(v) == AXValueGetTypeID(),
              AXValueGetValue(v as! AXValue,.cfRange,&range) else { return false }
        return range.length == 0
    }
    static func finestra(_ app:AXUIElement,_ w:SCWindow) -> AXUIElement? {
        guard let lista = dato(app,"AXWindows") as? [AXUIElement] else { return nil }
        let valide = lista.filter { area($0) == w.frame && (dato($0,"AXTitle") as? String ?? "") == (w.title ?? "") }
        return valide.count == 1 ? valide.first : nil
    }
    @MainActor static func scegli(_ w:SCWindow) async {
        guard AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt":true] as CFDictionary) else {
            Schermo.avviso("Serve Accessibilità","Autorizza questa app in Privacy e sicurezza → Accessibilità, poi riprova.").runModal(); return
        }
        guard let pid = w.owningApplication?.processID, let app = NSRunningApplication(processIdentifier:pid) else { return }
        let ax = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(ax,0.25)
        guard let f = finestra(ax,w) else {
            Schermo.avviso("Finestra non identificabile","Riapri la finestra in primo piano e riprova.").runModal(); return
        }
        var coda = [f], risultati:[Bersaglio] = []
        let limite = Date().addingTimeInterval(2)
        var i = 0
        while i < coda.count && i < 350 && Date() < limite {
            let e = coda[i]; i += 1
            if let b = verifica(e,pid,f) { risultati.append(b) }
            if coda.count < 350, let figli = dato(e,"AXVisibleChildren") as? [AXUIElement] ?? dato(e,"AXChildren") as? [AXUIElement] {
                coda.append(contentsOf:figli.prefix(350-coda.count))
            }
            if i % 12 == 0 { await Task.yield() }
        }
        guard !risultati.isEmpty else {
            Schermo.avviso("Nessun controllo compatibile","Servono un pulsante con nome o un campo modificabile senza selezione.").runModal(); return
        }
        let nome = (app.localizedName ?? "") + " · " + (w.title ?? "")
        let a = Schermo.avviso("Scegli un’azione",nome + "\nIl testo viene inserito al cursore, senza premere Invio.")
        let box = NSView(frame:NSMakeRect(0,0,490,76))
        let lista = NSPopUpButton(frame:NSMakeRect(0,42,490,30))
        let testo = NSTextField(frame:NSMakeRect(0,0,490,30))
        testo.placeholderString = "Testo da inserire (solo per i campi)"
        for (i,b) in risultati.enumerated() {
            lista.addItem(withTitle:"\(i+1). \(b.scrive ? "Scrivi" : "Premi") · \(b.titolo) (\(Int(b.rettangolo.minX)), \(Int(b.rettangolo.minY)))")
        }
        box.addSubview(lista); box.addSubview(testo); a.accessoryView = box
        a.addButton(withTitle:"Rivedi"); a.addButton(withTitle:"Annulla").keyEquivalent = "\u{1b}"
        guard a.runModal() == .alertFirstButtonReturn, let titolo = lista.titleOfSelectedItem else { return }
        let b = risultati[lista.indexOfSelectedItem], valore = testo.stringValue
        guard b.scrive ? (!valore.isEmpty && valore.count <= 500 && valore.rangeOfCharacter(from:.controlCharacters) == nil) : valore.isEmpty else {
            Schermo.avviso("Verifica il testo","Per scrivere usa una riga di massimo 500 caratteri. Per un pulsante lascia il campo vuoto.").runModal(); return
        }
        let conferma = Schermo.avviso("Confermi questa singola azione?",nome + "\n" + titolo + (b.scrive ? "\n“" + valore + "”" : "\nIl pulsante potrebbe eseguire un’operazione irreversibile."))
        conferma.addButton(withTitle:"Annulla").keyEquivalent = "\u{1b}"
        conferma.addButton(withTitle:"Esegui")
        let inizio = Date()
        guard conferma.runModal() == .alertSecondButtonReturn else { return }
        guard let elenco = try? await SCShareableContent.excludingDesktopWindows(true,onScreenWindowsOnly:true),
              elenco.windows.contains(where: { $0.windowID == w.windowID && $0.owningApplication?.processID == pid && $0.frame == w.frame && $0.title == w.title && $0.isOnScreen }),
              !app.isTerminated, let attuale = finestra(ax,w), CFEqual(attuale,f),
              let nuovo = verifica(b.elemento,pid,f), nuovo.titolo == b.titolo, nuovo.ruolo == b.ruolo,
              nuovo.rettangolo == b.rettangolo, Date().timeIntervalSince(inizio) < 30 else {
            Schermo.avviso("Azione annullata","Il bersaglio è cambiato o la conferma è scaduta.").runModal(); return
        }
        let esito = b.scrive ? AXUIElementSetAttributeValue(b.elemento,"AXSelectedText" as CFString,valore as CFString) : AXUIElementPerformAction(b.elemento,"AXPress" as CFString)
        Schermo.avviso(esito == .success ? "Comando accettato" : "Esito non confermato","Controlla il risultato nella finestra.").runModal()
    }
}

import AppKit
import ApplicationServices
let home = URL(string:"https://example.org")!
func interno(_ url:URL?) -> Bool { false }
guard AXIsProcessTrusted(), let pid = Int32(CommandLine.arguments[1]) else { print("AX non autorizzato");exit(1) }
let a = AXUIElementCreateApplication(pid)
guard let ws = Bersaglio.dato(a,"AXWindows") as? [AXUIElement], let f = ws.first, Bersaglio.dato(f,"AXTitle") as? String == "Collaudo Jarvis 7834", let es = Bersaglio.dato(f,"AXChildren") as? [AXUIElement] else { print("Finestra assente"); exit(2) }
let validi = es.compactMap { Bersaglio.verifica($0,pid,f) }
print("Controlli riconosciuti",validi.map { $0.ruolo })
guard validi.count == 2, let testo = validi.first(where: { $0.scrive }), let b = validi.first(where: {!$0.scrive}), b.titolo == "Conferma prova" else {
    for e in es { print(Bersaglio.dato(e,"AXRole") ?? "-", Bersaglio.dato(e,"AXSubrole") ?? "-") }
    exit(3)
}
precondition(AXUIElementSetAttributeValue(testo.elemento,"AXSelectedText" as CFString,"Jarvis 7834" as CFString) == .success)
precondition(AXUIElementPerformAction(b.elemento,"AXPress" as CFString) == .success)

let home = URL(string:"https://example.org")!
func interno(_ url:URL?) -> Bool { false }
import AppKit
import ScreenCaptureKit
import ApplicationServices
let app = NSApplication.shared
let finestra = NSWindow(contentRect:NSMakeRect(0,0,500,160),styleMask:[.titled],backing:.buffered,defer:false)
finestra.title = "Prova locale Mark VIII"
let etichetta = NSTextField(labelWithString:"Jarvis 123")
etichetta.font = .systemFont(ofSize:36)
etichetta.frame = NSMakeRect(20,80,440,60)
finestra.contentView!.addSubview(etichetta)
let campo = NSTextField(frame:NSMakeRect(20,20,240,30))
finestra.contentView!.addSubview(campo)
let pulsante = NSButton(title:"Prova",target:nil,action:nil)
pulsante.frame = NSMakeRect(300,20,110,30)
finestra.contentView!.addSubview(pulsante)
finestra.center()
finestra.orderFrontRegardless()
Task { @MainActor in
    do {
        try await Task.sleep(nanoseconds:500_000_000)
        let elenco = try await SCShareableContent.currentProcess
        guard let w = elenco.windows.first(where: { $0.windowID == CGWindowID(finestra.windowNumber) }) else { print("Finestra sintetica assente"); exit(2) }
        let c = SCStreamConfiguration()
        c.width = 1000; c.height = 380; c.capturesAudio = false
        let img = try await SCScreenshotManager.captureImage(contentFilter:SCContentFilter(desktopIndependentWindow:w),configuration:c)
        let testo = try await Task.detached { try Schermo.leggi(img) }.value
        guard testo.contains("123") else { print("OCR non riuscito"); exit(3) }
        print("Cattura e OCR della sola finestra sintetica riusciti")
        do {
            let risposta = try await Schermo.interpreta(img,domanda:"Quale numero leggi?")
            print("IA locale riconosce 123",risposta.contains("123"))
        } catch { print("IA locale non pronta") }
        exit(0)
    } catch { print(error.localizedDescription); exit(1) }
}
DispatchQueue.main.asyncAfter(deadline:.now()+20){ exit(4) }
app.run()

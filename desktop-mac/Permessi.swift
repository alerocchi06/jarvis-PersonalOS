import AppKit
import AVFoundation
import CoreLocation
import Speech

@MainActor enum Permessi {
    private static let chiave = "permessiInizialiFatti"
    private static var geo: CLLocationManager?

    static func statoTesto() -> (riepilogo: String, tuttiPronti: Bool) {
        let mic = AVCaptureDevice.authorizationStatus(for: .audio) == .authorized
        let voce = SFSpeechRecognizer.authorizationStatus() == .authorized
        let schermo = CGPreflightScreenCaptureAccess()
        let access = AXIsProcessTrusted()
        let posStato = CLLocationManager().authorizationStatus
        let pos = posStato == .authorizedAlways || posStato == .authorized
        let segna: (Bool) -> String = { $0 ? "✓" : "○" }
        let righe = [
            "\(segna(mic)) Microfono — ascolto vocale quando lo attivi",
            "\(segna(voce)) Riconoscimento vocale — comandi in italiano sul Mac",
            "\(segna(schermo)) Registrazione schermo — lettura finestra con Freefall",
            "\(segna(access)) Accessibilità — clic e testo solo dopo tua conferma",
            "\(segna(pos)) Posizione (opzionale) — meteo e Casa Pixel automatici",
        ].joined(separator: "\n")
        return (righe, mic && voce && schermo && access)
    }

    static func chiediAlPrimoAvvio(_ nome: String) {
        guard !UserDefaults.standard.bool(forKey: chiave) else { return }
        if statoTesto().tuttiPronti {
            UserDefaults.standard.set(true, forKey: chiave)
            return
        }
        mostra(nome, primoAvvio: true)
    }

    static func mostra(_ nome: String, primoAvvio: Bool = false) {
        let info = statoTesto()
        let a = NSAlert()
        a.messageText = primoAvvio
            ? "Configura i permessi di \(nome) (solo questa volta)"
            : "Permessi di \(nome)"
        a.informativeText = info.riepilogo + "\n\n" + (info.tuttiPronti
            ? "Tutti i permessi principali sono già attivi."
            : "Premi «Autorizza tutto ora» per concedere i permessi una sola volta. Per Schermo e Accessibilità macOS può chiederti di attivare l’interruttore in Privacy e sicurezza.")
        a.addButton(withTitle: info.tuttiPronti ? "Chiudi" : "Autorizza tutto ora")
        if !info.tuttiPronti {
            a.addButton(withTitle: "Apri Privacy e sicurezza")
            a.addButton(withTitle: primoAvvio ? "Più tardi" : "Chiudi").keyEquivalent = "\u{1b}"
        }
        let esito = a.runModal()
        UserDefaults.standard.set(true, forKey: chiave)
        if info.tuttiPronti { return }
        if esito == .alertFirstButtonReturn {
            Task { @MainActor in await richiediTutti() }
        } else if esito == .alertSecondButtonReturn {
            apriPrivacy()
        }
    }

    private static func richiediTutti() async {
        if AVCaptureDevice.authorizationStatus(for: .audio) == .notDetermined {
            _ = await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
                AVCaptureDevice.requestAccess(for: .audio) { ok in c.resume(returning: ok) }
            }
        }
        if SFSpeechRecognizer.authorizationStatus() == .notDetermined {
            _ = await withCheckedContinuation { (c: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
                SFSpeechRecognizer.requestAuthorization { s in c.resume(returning: s) }
            }
        }
        let m = CLLocationManager()
        if m.authorizationStatus == .notDetermined {
            geo = m
            m.requestWhenInUseAuthorization()
        }
        if !CGPreflightScreenCaptureAccess() {
            _ = CGRequestScreenCaptureAccess()
        }
        if !AXIsProcessTrusted() {
            _ = AXIsProcessTrustedWithOptions(["AXTrustedCheckOptionPrompt": true] as CFDictionary)
        }
    }

    private static func apriPrivacy() {
        if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy") {
            NSWorkspace.shared.open(url)
        }
    }
}

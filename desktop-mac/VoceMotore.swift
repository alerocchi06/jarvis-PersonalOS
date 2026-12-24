import AppKit
import AVFoundation
import Speech
import WebKit
import Accelerate
import os

private let logVoce = Logger(subsystem: "com.example.jarvis.desktop", category: "voce")

// VoceMotore v2 (Mark VII ricostruito da zero):
// Un solo motore audio nativo per microfono + cancellazione eco hardware Apple (VoiceProcessingIO)
// + sintesi locale Kokoro (con fallback nativo Apple AVSpeechSynthesizer) + riproduzione diretta
// su AVAudioPlayerNode + macchina a 5 stati puliti.
// Zero audio attraverso WKWebView durante il dialogo vocale, interruzione in 0 ms, 0% CPU in pausa.

enum StatoVoce: String, Equatable {
    case pausa
    case attesa
    case pensa
    case parla
    case ascolta
}

enum ComandoUtente: Equatable {
    case pausa
    case fine
    case attendi
    case domanda(String)
    case domandaEPausa(String)
}

private let regexIntentoPausa = #"(?i)(?:(?:spegni|spegnere|chiudi|chiudere|disattiva|disattivare|blocca|bloccare|muta|mutare|stacca|staccare|silenzi(?:a|are))(?:\s+(?:anche|subito|ora|adesso|pure))?\s+(?:(?:il\s+)?(?:tuo\s+)?)?(?:microfono|mic)|(?:smett(?:i|ila|ere)|finisci|basta|cessa)(?:\s+(?:anche|subito|ora|adesso))?\s+di\s+ascoltar(?:e|mi)|non\s+(?:mi\s+)?ascoltar(?:e|mi)(?:\s+pi[uù])?|(?:metti(?:ti)?|mettere|vai|andare|passa)\s+in\s+pausa(?:\s+(?:il\s+)?microfono)?|pausa\s+microfono|(?:vai|mettiti)\s+a\s+dormire|\b(?:in pausa|dormi|riposa)\b)"#
private let regexSoloStopORiempitivo = #"(?i)^(?:(?:ehi|ei|hey|ok|allora|dai|ora|adesso|subito|per favore|per piacere|grazie|puoi|potresti|vorrei|ti prego|anche|e|e poi|poi|quindi|invece|ma|fermati|stop|basta|annulla|zitto|aspetta|fermo|interrompi|scusa|jarvis)[ ,;:!.…]*)*$"#

func classificaFraseMac(_ frase: String) -> ComandoUtente {
    let pulizia = frase
        .trimmingCharacters(in: .whitespacesAndNewlines)
        .replacingOccurrences(of: #"(?i)^(?:(?:ehi|ei|hey|ok|ciao)[ ,]+)?jarvis\b[ ,:!?]*"#, with: "", options: .regularExpression)
        .replacingOccurrences(of: #"(?i)^(?:(?:ok|allora|dai|ora|adesso|per favore|per piacere|puoi|potresti|vorrei che|ti prego)[ ,]+)+"#, with: "", options: .regularExpression)
        .replacingOccurrences(of: #"(?i)(?:[ ,;:]+(?:per favore|per piacere|grazie|ora|adesso|subito|dai|pure|un attimo|un secondo))+$"#, with: "", options: .regularExpression)
        .replacingOccurrences(of: #"[.!?…]+$"#, with: "", options: .regularExpression)
        .trimmingCharacters(in: .whitespacesAndNewlines)
    if pulizia.isEmpty { return .attendi }
    if pulizia.range(of: #"(?i)^(?:stop|basta|fermati|annulla|zitto|chiudi (?:la )?conversazione|fine conversazione|lascia (?:stare|perdere)|grazie basta|grazie e basta|ciao jarvis|a dopo|dimentica questa conversazione)$"#, options: .regularExpression) != nil {
        return .fine
    }
    if pulizia.range(of: #"(?i)^(?:aspetta|un attimo|scusa|fermo|interrompi|ehm+|mmm+)$"#, options: .regularExpression) != nil {
        return .attendi
    }
    // Multi-richiesta: toglie eventuale prefisso di stop/interruzione ("fermati e ...", "basta, invece ...", "aspetta ...")
    let senzaPrefisso = pulizia
        .replacingOccurrences(of: #"(?i)^(?:(?:fermati|stop|basta|annulla|zitto|aspetta|fermo|interrompi|scusa)[ ,:!.…]+)+(?:(?:e poi|e|poi|invece|allora|ora|adesso|per favore|per piacere|puoi|potresti|anche)[ ,]+)*"#, with: "", options: .regularExpression)
        .trimmingCharacters(in: .whitespacesAndNewlines)
    if senzaPrefisso.isEmpty { return .attendi }

    // Riconoscimento flessibile di qualsiasi comando di pausa/spegnimento microfono (anche con "anche", "puoi spegnere", "il tuo microfono", "per favore"...)
    if let matchPausa = senzaPrefisso.range(of: regexIntentoPausa, options: .regularExpression) {
        let prima = String(senzaPrefisso[..<matchPausa.lowerBound])
            .replacingOccurrences(of: #"[ ,;:.!?…]+$"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let dopo = String(senzaPrefisso[matchPausa.upperBound...])
            .replacingOccurrences(of: #"^[ ,;:.!?…]+"#, with: "", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        let primaVuota = prima.isEmpty || prima.range(of: regexSoloStopORiempitivo, options: .regularExpression) != nil
        let dopoVuota = dopo.isEmpty || dopo.range(of: regexSoloStopORiempitivo, options: .regularExpression) != nil
        if primaVuota && dopoVuota {
            return .pausa
        }
        if !primaVuota && dopoVuota {
            let domandaPulita = prima
                .replacingOccurrences(of: #"(?i)[ ,;]+(?:e poi|poi|e|quindi)$"#, with: "", options: .regularExpression)
                .trimmingCharacters(in: .whitespacesAndNewlines)
            return domandaPulita.isEmpty ? .pausa : .domandaEPausa(domandaPulita)
        }
    }
    return .domanda(senzaPrefisso)
}

// Misura se una parola trascritta è uguale o una storpiatura fonetica da riverbero di una parola appena detta da Jarvis.
private func distanzaLettere(_ a: [Character], _ b: [Character], maxDist: Int) -> Int {
    if abs(a.count - b.count) > maxDist { return maxDist + 1 }
    if a.isEmpty { return b.count }
    if b.isEmpty { return a.count }
    var prev = Array(0...b.count)
    var curr = [Int](repeating: 0, count: b.count + 1)
    for i in 1...a.count {
        curr[0] = i
        var rigaMin = curr[0]
        for j in 1...b.count {
            let costo = (a[i - 1] == b[j - 1]) ? 0 : 1
            curr[j] = min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + costo)
            if curr[j] < rigaMin { rigaMin = curr[j] }
        }
        if rigaMin > maxDist { return maxDist + 1 }
        swap(&prev, &curr)
    }
    return prev[b.count]
}

private let particelleEco: Set<String> = [
    "a", "e", "i", "o", "u", "c", "l", "d", "s", "m", "n", "t", "v",
    "il", "lo", "la", "le", "li", "un", "di", "da", "in", "su", "al", "ai", "ad", "ed", "od", "ne", "ci", "vi", "si", "mi", "ti"
]

private func simileAParolaEco(_ w: String, dette: Set<String>, detteChars: [[Character]]) -> Bool {
    if dette.contains(w) || particelleEco.contains(w) { return true }
    guard w.count >= 4 else { return false }
    let wc = Array(w)
    let tol = w.count >= 7 ? 2 : 1
    for dc in detteChars where dc.count >= 4 {
        if wc.count >= 5 && dc.count >= 5 && wc[0] == dc[0] && wc[1] == dc[1] && wc[2] == dc[2] && wc[3] == dc[3] {
            return true
        }
        if distanzaLettere(wc, dc, maxDist: tol) <= tol {
            return true
        }
    }
    return false
}

// Filtro eco di sicurezza (in aggiunta alla cancellazione eco hardware di macOS):
// durante la riproduzione lascia passare subito i comandi di stop ("fermati", "stop", "basta"…)
// o frasi con parole davvero nuove (non semplici storpiature da riverbero di ciò che Jarvis sta dicendo).
func filtraEcoParlato(_ testo: String, fraseInCorso: String, aecAttivo: Bool) -> String? {
    let trimmed = testo.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty { return nil }
    func norm(_ s: String) -> [String] {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "it_IT"))
            .split(whereSeparator: { !$0.isLetter && !$0.isNumber })
            .map(String.init)
    }
    let dette = Set(norm(fraseInCorso))
    if dette.isEmpty { return trimmed }
    let detteChars = dette.map { Array($0) }
    let segnali: Set<String> = ["fermati", "stop", "basta", "annulla", "zitto", "aspetta", "fermo", "scusa", "interrompi", "cambiamo"]
    let parole = trimmed.split(whereSeparator: { $0.isWhitespace })
    var nuove = 0
    var primoIndice = 0
    let sogliaNuove = aecAttivo ? 2 : 3
    for (i, p) in parole.enumerated() {
        guard let w = norm(String(p)).first else { continue }
        if segnali.contains(w) && !dette.contains(w) {
            return parole.dropFirst(i).joined(separator: " ")
        }
        if simileAParolaEco(w, dette: dette, detteChars: detteChars) { continue }
        if nuove == 0 { primoIndice = i }
        nuove += 1
        if nuove >= sogliaNuove {
            let start = (primoIndice == 1 && parole[0].count <= 3) ? 0 : primoIndice
            return parole.dropFirst(start).joined(separator: " ")
        }
    }
    return nil
}

// Converte un WAV PCM 16-bit mono/stereo (prodotto da voce_locale.py / Kokoro) in AVAudioPCMBuffer Float32 in RAM.
func leggiWavPCM(_ data: Data) -> AVAudioPCMBuffer? {
    guard data.count >= 44 else { return nil }
    let riff = String(data: data.subdata(in: 0..<4), encoding: .ascii)
    let wave = String(data: data.subdata(in: 8..<12), encoding: .ascii)
    guard riff == "RIFF", wave == "WAVE" else { return nil }

    func u16(_ off: Int) -> UInt16 {
        UInt16(data[off]) | (UInt16(data[off + 1]) << 8)
    }
    func u32(_ off: Int) -> UInt32 {
        UInt32(data[off]) | (UInt32(data[off + 1]) << 8) | (UInt32(data[off + 2]) << 16) | (UInt32(data[off + 3]) << 24)
    }

    var offset = 12
    var canali: UInt16 = 0
    var sampleRate: UInt32 = 0
    var bitsPerSample: UInt16 = 0
    var pcmRange: Range<Int>?

    var guardLoop = 0
    while offset + 8 <= data.count && guardLoop < 32 {
        guardLoop += 1
        let chunkId = String(data: data.subdata(in: offset..<(offset + 4)), encoding: .ascii) ?? ""
        let chunkSize = Int(u32(offset + 4))
        let bodyStart = offset + 8
        let bodyEnd = min(data.count, bodyStart + chunkSize)
        if chunkId == "fmt " && bodyEnd - bodyStart >= 16 {
            let audioFormat = u16(bodyStart)
            guard audioFormat == 1 else { return nil } // PCM
            canali = u16(bodyStart + 2)
            sampleRate = u32(bodyStart + 4)
            bitsPerSample = u16(bodyStart + 14)
        } else if chunkId == "data" && bodyEnd > bodyStart {
            pcmRange = bodyStart..<bodyEnd
            break
        }
        offset = bodyStart + chunkSize + (chunkSize % 2)
    }

    guard canali >= 1, canali <= 2, sampleRate >= 8000, bitsPerSample == 16, let pcmRange else { return nil }
    let bytesPerFrame = Int(canali) * 2
    let frameCount = (pcmRange.upperBound - pcmRange.lowerBound) / bytesPerFrame
    guard frameCount > 0,
          let format = AVAudioFormat(standardFormatWithSampleRate: Double(sampleRate), channels: AVAudioChannelCount(canali)),
          let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frameCount)),
          let floatData = buffer.floatChannelData else { return nil }

    buffer.frameLength = AVAudioFrameCount(frameCount)
    let ch = Int(canali)
    data.withUnsafeBytes { raw in
        guard let base = raw.baseAddress else { return }
        let ptr = base.advanced(by: pcmRange.lowerBound).assumingMemoryBound(to: Int16.self)
        let scale: Float = 1.0 / 32768.0
        if ch == 1 {
            let dst = floatData[0]
            for i in 0..<frameCount {
                dst[i] = Float(Int16(littleEndian: ptr[i])) * scale
            }
        } else {
            let dst0 = floatData[0]
            let dst1 = floatData[1]
            for i in 0..<frameCount {
                dst0[i] = Float(Int16(littleEndian: ptr[i * 2])) * scale
                dst1[i] = Float(Int16(littleEndian: ptr[i * 2 + 1])) * scale
            }
        }
    }
    return buffer
}

// Processo Python Kokoro locale: si avvia su richiesta e si chiude dopo 90s di inattività (0% CPU a riposo).
final class SintesiKokoro {
    private let cartella = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/Jarvis/Voce")
    var disponibile: Bool {
        ["env/bin/python", "voce_locale.py", "kokoro-v1.0.onnx", "voices-v1.0.bin"].allSatisfy {
            FileManager.default.isReadableFile(atPath: cartella.appendingPathComponent($0).path)
        }
    }
    private let coda = DispatchQueue(label: "jarvis.voce.kokoro", qos: .userInitiated)
    private let lock = NSLock()
    private var epoca = 0
    private var processo: Process?
    private var ingresso: FileHandle?
    private var uscita: FileHandle?
    private var giro = 0

    func annullaTutto() {
        lock.lock(); epoca += 1; lock.unlock()
    }
    private func epocaCorrente() -> Int {
        lock.lock(); defer { lock.unlock() }; return epoca
    }
    func chiudiSubito() {
        annullaTutto()
        coda.async { self.chiudiProcesso() }
    }
    func prepara() {
        guard disponibile else { return }
        coda.async {
            try? self.avviaProcesso()
            self.armaSpegnimento()
        }
    }
    func sintetizzaAsync(_ testo: String, completamento: @escaping (AVAudioPCMBuffer?) -> Void) {
        guard disponibile else { DispatchQueue.main.async { completamento(nil) }; return }
        let miaEpoca = epocaCorrente()
        coda.async {
            if self.epocaCorrente() != miaEpoca {
                DispatchQueue.main.async { completamento(nil) }
                return
            }
            let buf: AVAudioPCMBuffer?
            if let wav = try? self.genera(testo), self.epocaCorrente() == miaEpoca {
                buf = leggiWavPCM(wav)
            } else {
                buf = nil
            }
            self.armaSpegnimento()
            let valido = self.epocaCorrente() == miaEpoca
            DispatchQueue.main.async { completamento(valido ? buf : nil) }
        }
    }
    func sintetizzaBase64Async(_ testo: String, completamento: @escaping (String?, String?) -> Void) {
        guard disponibile else { DispatchQueue.main.async { completamento(nil, "voce non disponibile") }; return }
        let miaEpoca = epocaCorrente()
        coda.async {
            if self.epocaCorrente() != miaEpoca {
                DispatchQueue.main.async { completamento(nil, "annullata") }
                return
            }
            let b64 = try? self.genera(testo).base64EncodedString()
            self.armaSpegnimento()
            let scartata = self.epocaCorrente() != miaEpoca
            DispatchQueue.main.async {
                if scartata { completamento(nil, "annullata") }
                else { completamento(b64, b64 == nil ? "voce non disponibile" : nil) }
            }
        }
    }

    private func armaSpegnimento() {
        giro += 1
        let n = giro
        coda.asyncAfter(deadline: .now() + 90) { [weak self] in
            guard let self, self.giro == n else { return }
            self.chiudiProcesso()
        }
    }
    private func chiudiProcesso() {
        try? ingresso?.close()
        if let p = processo, p.isRunning { p.terminate() }
        processo = nil; ingresso = nil; uscita = nil
    }
    private func avviaProcesso() throws {
        if processo?.isRunning == true { return }
        chiudiProcesso()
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
    private func genera(_ testo: String) throws -> Data {
        try avviaProcesso()
        guard let p = processo, let ingresso, let uscita else { throw CocoaError(.fileReadUnknown) }
        let limite = DispatchWorkItem { if p.isRunning { p.terminate() } }
        DispatchQueue.global().asyncAfter(deadline: .now() + 30, execute: limite)
        defer { limite.cancel() }
        var dati = try JSONEncoder().encode(String(testo.prefix(780)))
        dati.append(10)
        try ingresso.write(contentsOf: dati)
        func leggi(_ n: Int) throws -> Data {
            var out = Data()
            while out.count < n {
                guard let parte = try uscita.read(upToCount: n - out.count), !parte.isEmpty else {
                    chiudiProcesso()
                    throw CocoaError(.fileReadCorruptFile)
                }
                out.append(parte)
            }
            return out
        }
        let n = try leggi(4).reduce(0) { $0 * 256 + Int($1) }
        guard (45...8_000_000).contains(n) else {
            chiudiProcesso()
            throw CocoaError(.fileReadCorruptFile)
        }
        return try leggi(n)
    }
}

// Compatibilità per Modalità Jarvis (lib/speech.js) sullo stesso processo Kokoro senza duplicarlo.
final class VoceMacCompat: NSObject, WKScriptMessageHandlerWithReply {
    private let kokoro: SintesiKokoro
    private var richieste = 0
    init(kokoro: SintesiKokoro) { self.kokoro = kokoro }
    func userContentController(_ handler: WKUserContentController, didReceive msg: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard msg.frameInfo.isMainFrame, interno(msg.frameInfo.request.url), interno(msg.webView?.url),
              msg.webView?.url?.path == "/", let testo = msg.body as? String,
              !testo.isEmpty, testo.utf8.count <= 2400 else { replyHandler(nil, "richiesta non valida"); return }
        if testo == "__ferma__" {
            kokoro.annullaTutto()
            replyHandler(nil, nil)
            return
        }
        guard richieste < 8 else { replyHandler(nil, "richiesta non valida"); return }
        richieste += 1
        kokoro.sintetizzaBase64Async(testo) { [weak self] dati, errore in
            self?.richieste = max(0, (self?.richieste ?? 1) - 1)
            replyHandler(dati, errore)
        }
    }
}

// Fallback nativo Apple (AVSpeechSynthesizer) se Kokoro non è installato sul Mac:
// genera buffer PCM per passare comunque attraverso AVAudioPlayerNode + cancellazione eco hardware!
final class SintesiSistema: NSObject, AVSpeechSynthesizerDelegate, @unchecked Sendable {
    private let synth = AVSpeechSynthesizer()
    private var epoca = 0
    private var codaParla: [(testo: String, epoca: Int, onFine: () -> Void)] = []
    private var inCorso: (epoca: Int, onFine: () -> Void)?

    override init() {
        super.init()
        synth.delegate = self
    }

    func annullaTutto() {
        epoca += 1
        codaParla.removeAll()
        inCorso = nil
        if synth.isSpeaking { synth.stopSpeaking(at: .immediate) }
    }

    private func voceItaliana() -> AVSpeechSynthesisVoice? {
        let voci = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.lowercased().hasPrefix("it") }
        return voci.first(where: { $0.quality == .premium })
            ?? voci.first(where: { $0.quality == .enhanced })
            ?? AVSpeechSynthesisVoice(language: "it-IT")
    }

    // Sintetizza in RAM su buffer PCM così l'audio passa da AVAudioPlayerNode + AEC hardware.
    func sintetizzaBufferAsync(_ testo: String, completamento: @escaping ([AVAudioPCMBuffer]) -> Void) {
        let miaEpoca = epoca
        let utt = AVSpeechUtterance(string: String(testo.prefix(780)))
        utt.voice = voceItaliana()
        utt.rate = AVSpeechUtteranceDefaultSpeechRate
        let s = AVSpeechSynthesizer()
        var raccolti: [AVAudioPCMBuffer] = []
        var chiuso = false
        let chiudi: ([AVAudioPCMBuffer]) -> Void = { lista in
            DispatchQueue.main.async {
                guard !chiuso else { return }
                chiuso = true
                let valido = self.epoca == miaEpoca
                completamento(valido ? lista : [])
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) {
            if !chiuso { s.stopSpeaking(at: .immediate); chiudi(raccolti) }
        }
        s.write(utt) { buf in
            guard let pcm = buf as? AVAudioPCMBuffer else { return }
            if pcm.frameLength == 0 {
                chiudi(raccolti)
                return
            }
            if let copia = copiaAudio(pcm) {
                raccolti.append(copia)
            }
        }
    }

    // Ultima spiaggia se write() non produce frame su un sistema particolare.
    func parlaDiretto(_ testo: String, onFine: @escaping () -> Void) {
        let miaEpoca = epoca
        codaParla.append((testo, miaEpoca, onFine))
        avanza()
    }

    private func avanza() {
        guard inCorso == nil, !codaParla.isEmpty else { return }
        let prossimo = codaParla.removeFirst()
        guard prossimo.epoca == epoca else { avanza(); return }
        inCorso = (prossimo.epoca, prossimo.onFine)
        let utt = AVSpeechUtterance(string: String(prossimo.testo.prefix(780)))
        utt.voice = voceItaliana()
        synth.speak(utt)
    }

    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            guard let cur = self.inCorso else { return }
            self.inCorso = nil
            if cur.epoca == self.epoca { cur.onFine() }
            self.avanza()
        }
    }
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        DispatchQueue.main.async { self.inCorso = nil }
    }
}

// Motore vocale unico per l'app Mac: gestisce stato, microfono, AEC hardware, player audio e bridge web.
final class VoceMotore: NSObject, WKScriptMessageHandler {
    private weak var web: WKWebView?
    private let onStatoUI: (String, Bool) -> Void
    private let richiamo: Richiamo
    private let nome: String
    let kokoro = SintesiKokoro()
    private let sistema = SintesiSistema()
    var onApriSchermo: (() -> Void)?
    var onApriPermessi: (() -> Void)?
    var onToggleMiniHud: (() -> Void)?
    var onRidimensionaMiniHud: ((CGFloat) -> Void)?

    private(set) var stato: StatoVoce = .pausa
    private var sospesoManualmente: Bool
    private var blocchi = Set<String>()
    private var paginaPronta = false
    private var permessiInCorso = false

    // Audio engine unico (microfono + AEC hardware + player)
    private var engine: AVAudioEngine?
    private var player: AVAudioPlayerNode?
    private var formatoPlayer: AVAudioFormat?
    private var aecAttivo = false
    private var aecDisabilitatoSessione = false
    private var riavviiAudioRecenti = [Date]()
    private var cambioAudioObs: NSObjectProtocol?
    private var giroEngine = 0
    private var epocaAudio = 0

    // Riconoscimento vocale on-device Apple
    private let italiano = SFSpeechRecognizer(locale: Locale(identifier: "it-IT"))
    private var richiestaSR: SFSpeechAudioBufferRecognitionRequest?
    private var lavoroSR: SFSpeechRecognitionTask?
    private var filtro = FiltroAudio()
    private var preBuffer = [AVAudioPCMBuffer]()
    private var preSecondi = 0.0
    private var erroriSR = 0
    private var rinnovoSR: Timer?

    // Stato del turno corrente
    private var turnoId: String?
    private var fraseInRiproduzione = ""
    private var ecoDaScartarePerTaskSR = ""
    private var ecoCodaRecente = ""
    private var scadenzaEcoCoda = Date.distantPast
    private var ignoraAudioFinoA = Date.distantPast
    private var rispostaFinita = false
    private var pausaDopoRisposta = false
    private var pendentiSintesi = 0
    private var bufferInCoda = 0
    private var ultimaParziale = ""
    private var ultimaInviata = ""
    private var timerSilenzio: Timer?
    private var timerScadenza: Timer?
    private var attesaSoloNome = false

    init(nome: String, sospesoIniziale: Bool, onStatoUI: @escaping (String, Bool) -> Void) {
        self.nome = nome
        self.richiamo = Richiamo(nome)
        self.sospesoManualmente = sospesoIniziale
        self.onStatoUI = onStatoUI
        super.init()
    }

    func collegaWeb(_ webView: WKWebView) {
        self.web = webView
    }

    var eSospeso: Bool { sospesoManualmente }

    func impostaSospeso(_ nuovo: Bool) {
        logVoce.notice("impostaSospeso(\(nuovo, privacy: .public))")
        sospesoManualmente = nuovo
        UserDefaults.standard.set(nuovo, forKey: "pausaManuale")
        aggiornaFlagWeb()
        if nuovo {
            passaA(.pausa, motivo: "In pausa")
        } else {
            blocchi.removeAll()
            erroriSR = 0
            seConsentitoAvvia()
        }
    }

    func aggiungiBlocco(_ chiave: String) {
        logVoce.notice("aggiungiBlocco(\(chiave, privacy: .public))")
        blocchi.insert(chiave)
        passaA(.pausa, motivo: "In pausa")
    }

    func rimuoviBlocco(_ chiave: String, sbloccaTutti: Bool = false) {
        if sbloccaTutti { blocchi.removeAll() } else { blocchi.remove(chiave) }
        // Dopo lo stop del Mac diamo 0,5s a CoreAudio per risvegliare il microfono
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [weak self] in
            self?.seConsentitoAvvia()
        }
    }

    func sbloccaTuttoEAvvia() {
        guard !blocchi.isEmpty || (consentito && engine == nil) else { return }
        blocchi.removeAll()
        seConsentitoAvvia()
    }

    func paginaCaricata(valida: Bool) {
        logVoce.notice("paginaCaricata valida=\(valida, privacy: .public) sospeso=\(self.sospesoManualmente, privacy: .public) blocchi=\(self.blocchi.count, privacy: .public)")
        paginaPronta = valida
        aggiornaFlagWeb()
        if !valida {
            fermaTutto(statoFinale: .pausa, titolo: "Collegamento…")
        } else if !sospesoManualmente && blocchi.isEmpty {
            seConsentitoAvvia()
        } else {
            onStatoUI("In pausa", false)
        }
    }

    func riprovaMicrofono() {
        blocchi.removeAll()
        aecDisabilitatoSessione = false
        erroriSR = 0
        fermaAudioEngine()
        seConsentitoAvvia()
    }

    func provaVoceLocale() {
        let frase = "Eccomi. Voce pronta con cancellazione eco attiva."
        let eraInPausa = (stato == .pausa && engine == nil)
        if engine == nil { avviaAudioEngine() }
        let chiudiSePausa: () -> Void = { [weak self] in
            guard let self else { return }
            if eraInPausa && self.stato == .pausa {
                self.fermaAudioEngine()
            }
        }
        if kokoro.disponibile {
            kokoro.sintetizzaAsync(frase) { [weak self] buf in
                guard let self, let buf else { chiudiSePausa(); return }
                self.riproduciBuffer(buf, testo: frase, onFine: chiudiSePausa)
            }
        } else {
            sistema.sintetizzaBufferAsync(frase) { [weak self] bufs in
                guard let self else { return }
                if !bufs.isEmpty {
                    self.riproduciListaBuffer(bufs, testo: frase, onFine: chiudiSePausa)
                } else {
                    self.sistema.parlaDiretto(frase, onFine: chiudiSePausa)
                }
            }
        }
    }

    func spegniTutto() {
        fermaTutto(statoFinale: .pausa, titolo: "In pausa")
        kokoro.chiudiSubito()
        sistema.annullaTutto()
    }

    // MARK: - Bridge Web -> Mac (un solo canale: voceV2)
    func userContentController(_ handler: WKUserContentController, didReceive msg: WKScriptMessage) {
        guard !CommandLine.arguments.contains("--verifica-finestra"),
              msg.frameInfo.isMainFrame,
              interno(msg.frameInfo.request.url),
              interno(msg.webView?.url),
              msg.webView?.url?.path == "/",
              let dati = msg.body as? [String: Any],
              let azione = dati["azione"] as? String else { return }

        switch azione {
        case "pronto":
            logVoce.notice("web pronto sospeso=\(self.sospesoManualmente, privacy: .public) blocchi=\(self.blocchi.count, privacy: .public)")
            paginaPronta = true
            aggiornaFlagWeb()
            seConsentitoAvvia()
            inviaWeb(["tipo": "stato", "stato": stato.rawValue])
        case "parla":
            guard let id = dati["turnoId"] as? String, id == turnoId,
                  let testo = dati["testo"] as? String, !testo.isEmpty else { return }
            accodaFraseDaParlare(turnoId: id, testo: testo)
        case "fine_risposta":
            guard let id = dati["turnoId"] as? String, id == turnoId else { return }
            rispostaFinita = true
            controllaFineParlato(turnoId: id)
        case "errore":
            guard let id = dati["turnoId"] as? String, id == turnoId else { return }
            fermaRiproduzione()
            passaA(.attesa)
        case "ferma":
            fermaRiproduzione()
            if stato == .pensa || stato == .parla || stato == .ascolta {
                passaA(.attesa)
            }
        case "pausa":
            let attiva = (dati["attiva"] as? Bool) ?? false
            impostaSospeso(attiva)
        case "riprova":
            riprovaMicrofono()
        case "prova":
            provaVoceLocale()
        case "schermo":
            onApriSchermo?()
        case "permessi":
            onApriPermessi?()
        case "miniHud":
            onToggleMiniHud?()
        case "ridimensionaHud":
            if let h = dati["altezza"] as? Double {
                onRidimensionaMiniHud?(CGFloat(h))
            } else if let h = dati["altezza"] as? Int {
                onRidimensionaMiniHud?(CGFloat(h))
            }
        default:
            break
        }
    }

    // MARK: - Macchina a 5 stati
    private var consentito: Bool {
        paginaPronta && !sospesoManualmente && blocchi.isEmpty
    }

    private func seConsentitoAvvia() {
        guard consentito else {
            passaA(.pausa, motivo: "In pausa")
            return
        }
        if engine == nil { avviaAudioEngine() }
        if engine != nil && stato == .pausa {
            passaA(.attesa)
        }
    }

    private func passaA(_ nuovo: StatoVoce, motivo: String? = nil) {
        timerScadenza?.invalidate()
        timerScadenza = nil
        timerSilenzio?.invalidate()
        timerSilenzio = nil
        ultimaParziale = ""
        ultimaInviata = ""
        attesaSoloNome = false

        stato = nuovo
        switch nuovo {
        case .pausa:
            fermaRiproduzione()
            turnoId = nil
            fermaAudioEngine()
            onStatoUI(motivo ?? "In pausa", false)
        case .attesa:
            fermaRiproduzione()
            turnoId = nil
            ecoCodaRecente = ""
            terminaTaskSR()
            let etichetta = aecAttivo ? "In ascolto sul Mac · Anti-eco attivo" : "In ascolto sul Mac"
            onStatoUI(motivo ?? etichetta, true)
        case .pensa:
            rispostaFinita = false
            pendentiSintesi = 0
            bufferInCoda = 0
            fraseInRiproduzione = ""
            ecoCodaRecente = ""
            terminaTaskSR()
            onStatoUI("Sto pensando…", true)
            armaScadenza(45) { [weak self] in
                guard let self, self.stato == .pensa else { return }
                self.inviaWeb(["tipo": "ferma", "turnoId": self.turnoId ?? ""])
                self.passaA(.attesa)
            }
        case .parla:
            if ultimaParziale.isEmpty { terminaTaskSR() }
            onStatoUI("Sto parlando…", true)
            armaScadenza(90) { [weak self] in
                guard let self, self.stato == .parla else { return }
                self.fermaRiproduzione()
                self.passaA(.attesa)
            }
        case .ascolta:
            if !fraseInRiproduzione.isEmpty {
                ecoCodaRecente = fraseInRiproduzione
                scadenzaEcoCoda = Date().addingTimeInterval(2.5)
                ignoraAudioFinoA = Date().addingTimeInterval(0.32)
                preBuffer.removeAll()
                preSecondi = 0
            }
            fraseInRiproduzione = ""
            terminaTaskSR()
            onStatoUI("Ti ascolto…", true)
            armaScadenza(15) { [weak self] in
                guard let self, self.stato == .ascolta else { return }
                self.passaA(.attesa)
            }
        }
        inviaWeb(["tipo": "stato", "stato": nuovo.rawValue])
    }

    // Interruzione istantanea mentre Jarvis parla: ferma l'audio in 0 ms e passa ad .ascolta
    // SENZA chiudere il task SR in corso, così non perde nemmeno una sillaba della frase utente.
    private func interrompiParlatoDaUtente() {
        ecoDaScartarePerTaskSR = fraseInRiproduzione
        fermaRiproduzione()
        if let id = turnoId { inviaWeb(["tipo": "ferma", "turnoId": id]) }
        stato = .ascolta
        onStatoUI("Ti ascolto…", true)
        armaScadenza(15) { [weak self] in
            guard let self, self.stato == .ascolta else { return }
            self.passaA(.attesa)
        }
        inviaWeb(["tipo": "stato", "stato": StatoVoce.ascolta.rawValue])
    }

    private func armaScadenza(_ sec: TimeInterval, azione: @escaping () -> Void) {
        timerScadenza?.invalidate()
        timerScadenza = Timer.scheduledTimer(withTimeInterval: sec, repeats: false) { _ in azione() }
    }

    private func fermaTutto(statoFinale: StatoVoce, titolo: String) {
        fermaRiproduzione()
        turnoId = nil
        fermaAudioEngine()
        stato = statoFinale
        onStatoUI(titolo, false)
    }

    // MARK: - Audio Engine + Hardware AEC + Player diretto (protetto da eseguiAudioSicuro contro NSException)
    private func installaTap(su input: AVAudioInputNode, giro n: Int) -> Bool {
        var installato = false
        let semaforo = DispatchSemaphore(value: 12)
        let eccezione = eseguiAudioSicuro {
            // Su Apple Silicon con VoiceProcessingIO inputFormat(forBus: 0) è 0ch/0Hz prima di start(),
            // mentre outputFormat(forBus: 0) è 5ch/48000Hz valido: verifichiamo solo outputFormat!
            let out = input.outputFormat(forBus: 0)
            guard out.channelCount > 0, out.sampleRate > 0 else { return }
            input.installTap(onBus: 0, bufferSize: 2048, format: nil) { [weak self] buffer, _ in
                guard semaforo.wait(timeout: .now()) == .success else { return }
                guard let copia = copiaAudio(buffer) else { semaforo.signal(); return }
                DispatchQueue.main.async {
                    defer { semaforo.signal() }
                    guard let self, self.giroEngine == n else { return }
                    self.elaboraAudio(copia)
                }
            }
            installato = true
        }
        if eccezione != nil || !installato {
            _ = eseguiAudioSicuro { input.removeTap(onBus: 0) }
            return false
        }
        return true
    }

    private func costruisciEAvviaEngine(usaAEC: Bool, giro n: Int) -> (AVAudioEngine, AVAudioPlayerNode, AVAudioFormat)? {
        let eng = AVAudioEngine()
        let input = eng.inputNode
        let output = eng.outputNode
        if usaAEC {
            var okAEC = false
            var errAEC: String?
            let excAEC = eseguiAudioSicuro {
                do {
                    try input.setVoiceProcessingEnabled(true)
                    // Disattiva AGC aggressivo: mantiene l'anti-eco hardware (0,34x) ma senza alzare il rumore di fondo
                    input.isVoiceProcessingAGCEnabled = false
                    okAEC = input.isVoiceProcessingEnabled
                } catch {
                    errAEC = error.localizedDescription
                }
            }
            if excAEC != nil || !okAEC {
                logVoce.notice("AEC fallito step=enable exc=\(excAEC ?? "-", privacy: .public) err=\(errAEC ?? "-", privacy: .public)")
                return nil
            }
        }
        let pl = AVAudioPlayerNode()
        guard let fmt24k = AVAudioFormat(standardFormatWithSampleRate: 24000, channels: 1) else { return nil }
        let excGraph = eseguiAudioSicuro {
            eng.attach(pl)
            eng.connect(pl, to: eng.mainMixerNode, format: fmt24k)
            if usaAEC {
                // Essenziale su Apple Silicon: AUVoiceProcessor richiede la STESSA frequenza client-side su input e output!
                let inFmt = input.outputFormat(forBus: 0)
                let sr = inFmt.sampleRate > 0 ? inFmt.sampleRate : 48000
                let outCh = output.inputFormat(forBus: 0).channelCount
                let ch: AVAudioChannelCount = outCh > 0 ? outCh : 2
                if let vpioOutFmt = AVAudioFormat(standardFormatWithSampleRate: sr, channels: ch) {
                    eng.connect(eng.mainMixerNode, to: output, format: vpioOutFmt)
                }
            }
            eng.mainMixerNode.outputVolume = 1.0
        }
        if let excGraph {
            logVoce.notice("Engine(aec=\(usaAEC, privacy: .public)) fallito step=graph exc=\(excGraph, privacy: .public)")
            return nil
        }
        guard installaTap(su: input, giro: n) else {
            logVoce.notice("Engine(aec=\(usaAEC, privacy: .public)) fallito step=tap")
            return nil
        }

        var avviato = false
        var errStart: String?
        let excStart = eseguiAudioSicuro {
            eng.prepare()
            do {
                try eng.start()
                avviato = true
            } catch {
                errStart = error.localizedDescription
            }
        }
        if excStart != nil || !avviato {
            logVoce.notice("Engine(aec=\(usaAEC, privacy: .public)) fallito step=start exc=\(excStart ?? "-", privacy: .public) err=\(errStart ?? "-", privacy: .public)")
            _ = eseguiAudioSicuro {
                input.removeTap(onBus: 0)
                eng.stop()
            }
            return nil
        }
        return (eng, pl, fmt24k)
    }

    private func avviaAudioEngine() {
        guard engine == nil, !permessiInCorso else { return }
        let permAudio = AVCaptureDevice.authorizationStatus(for: .audio)
        let permVoce = SFSpeechRecognizer.authorizationStatus()
        if permAudio == .notDetermined || (permAudio == .authorized && permVoce == .notDetermined) {
            permessiInCorso = true
            onStatoUI("Autorizza microfono e riconoscimento vocale", false)
            let riprendi: () -> Void = {
                DispatchQueue.main.async {
                    self.permessiInCorso = false
                    self.seConsentitoAvvia()
                }
            }
            if permAudio == .notDetermined {
                AVCaptureDevice.requestAccess(for: .audio) { _ in riprendi() }
            } else {
                SFSpeechRecognizer.requestAuthorization { _ in riprendi() }
            }
            return
        }
        guard permAudio == .authorized, permVoce == .authorized else {
            onStatoUI("Controlla i permessi in Privacy e sicurezza", false)
            return
        }
        guard let italiano, italiano.supportsOnDeviceRecognition else {
            onStatoUI("Riconoscimento locale italiano non disponibile", false)
            return
        }

        giroEngine += 1
        let n = giroEngine
        var risultato: (AVAudioEngine, AVAudioPlayerNode, AVAudioFormat)?
        var tentatoAEC = false
        if !aecDisabilitatoSessione {
            tentatoAEC = true
            risultato = costruisciEAvviaEngine(usaAEC: true, giro: n)
            if risultato != nil {
                aecAttivo = true
            }
        }
        if risultato == nil && tentatoAEC {
            // Se AEC ha fallito, lascia 0,6s a CoreAudio per smontare l'AggregateDevice prima di ripiegare sullo standard
            aecAttivo = false
            aecDisabilitatoSessione = true
            onStatoUI("Microfono in preparazione…", false)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in
                guard let self, self.giroEngine == n, self.consentito else { return }
                self.avviaAudioEngine()
                if self.engine != nil && self.stato == .pausa { self.passaA(.attesa) }
            }
            return
        }
        if risultato == nil {
            aecAttivo = false
            risultato = costruisciEAvviaEngine(usaAEC: false, giro: n)
        }
        logVoce.notice("avviaAudioEngine esito=\(risultato != nil, privacy: .public) aec=\(self.aecAttivo, privacy: .public)")
        guard let (eng, pl, fmt24k) = risultato else {
            onStatoUI("Microfono in preparazione…", false)
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in
                guard let self, self.giroEngine == n, self.consentito else { return }
                self.avviaAudioEngine()
                if self.engine != nil && self.stato == .pausa { self.passaA(.attesa) }
            }
            return
        }

        engine = eng
        player = pl
        formatoPlayer = fmt24k
        cambioAudioObs = NotificationCenter.default.addObserver(
            forName: .AVAudioEngineConfigurationChange,
            object: eng,
            queue: .main
        ) { [weak self] _ in
            guard let self, self.giroEngine == n else { return }
            // Se CoreAudio notifica il completamento dell'AggregateDevice ma il motore gira già, non distruggerlo!
            if eng.isRunning { return }
            let adesso = Date()
            self.riavviiAudioRecenti = self.riavviiAudioRecenti.filter { adesso.timeIntervalSince($0) < 6.0 }
            self.riavviiAudioRecenti.append(adesso)
            // Se VoiceProcessingIO causa instabilità sul dispositivo audio corrente, passa subito alla modalità standard stabile
            if self.aecAttivo && self.riavviiAudioRecenti.count >= 2 {
                self.aecDisabilitatoSessione = true
            }
            let statoPrecedente = self.stato
            self.fermaRiproduzione()
            self.fermaAudioEngine()
            self.onStatoUI("Cambio microfono…", false)
            let giroPrima = self.giroEngine
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
                guard let self, self.giroEngine == giroPrima, self.consentito else { return }
                self.avviaAudioEngine()
                if self.engine != nil {
                    self.passaA(statoPrecedente == .pausa ? .pausa : .attesa)
                }
            }
        }
    }

    private func fermaAudioEngine() {
        terminaTaskSR()
        if let obs = cambioAudioObs {
            NotificationCenter.default.removeObserver(obs)
            cambioAudioObs = nil
        }
        giroEngine += 1
        _ = eseguiAudioSicuro {
            self.player?.stop()
            if let eng = self.engine {
                eng.inputNode.removeTap(onBus: 0)
                eng.stop()
            }
        }
        engine = nil
        player = nil
        formatoPlayer = nil
        preBuffer.removeAll()
        preSecondi = 0
        filtro = FiltroAudio()
    }

    // MARK: - Sintesi & Riproduzione diretta (0 ms barge-in)
    private func accodaFraseDaParlare(turnoId id: String, testo: String) {
        if stato == .pensa { passaA(.parla) }
        guard stato == .parla, turnoId == id else { return }
        pendentiSintesi += 1
        let gestisciFallbackSistema: () -> Void = { [weak self] in
            guard let self, self.stato == .parla, self.turnoId == id else { return }
            self.pendentiSintesi += 1
            self.sistema.sintetizzaBufferAsync(testo) { [weak self] bufs in
                guard let self else { return }
                self.pendentiSintesi = max(0, self.pendentiSintesi - 1)
                guard self.stato == .parla, self.turnoId == id else { return }
                if !bufs.isEmpty {
                    self.riproduciListaBuffer(bufs, testo: testo) {
                        guard self.stato == .parla, self.turnoId == id else { return }
                        self.controllaFineParlato(turnoId: id)
                    }
                } else {
                    self.fraseInRiproduzione = String((self.fraseInRiproduzione + " " + testo).suffix(800))
                    self.inviaWeb(["tipo": "parlato", "turnoId": id, "testo": testo])
                    self.bufferInCoda += 1
                    let miaEpoca = self.epocaAudio
                    self.sistema.parlaDiretto(testo) { [weak self] in
                        guard let self, self.epocaAudio == miaEpoca else { return }
                        self.bufferInCoda = max(0, self.bufferInCoda - 1)
                        guard self.stato == .parla, self.turnoId == id else { return }
                        self.controllaFineParlato(turnoId: id)
                    }
                }
            }
        }
        if kokoro.disponibile {
            kokoro.sintetizzaAsync(testo) { [weak self] buf in
                guard let self else { return }
                self.pendentiSintesi = max(0, self.pendentiSintesi - 1)
                guard self.stato == .parla, self.turnoId == id else { return }
                if let buf {
                    self.riproduciBuffer(buf, testo: testo) {
                        guard self.stato == .parla, self.turnoId == id else { return }
                        self.controllaFineParlato(turnoId: id)
                    }
                } else {
                    gestisciFallbackSistema()
                }
            }
        } else {
            pendentiSintesi = max(0, pendentiSintesi - 1)
            gestisciFallbackSistema()
        }
    }

    private func convertiPerPlayer(_ src: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        guard let dstFmt = formatoPlayer else { return src }
        if src.format.sampleRate == dstFmt.sampleRate &&
           src.format.channelCount == dstFmt.channelCount &&
           src.format.commonFormat == dstFmt.commonFormat &&
           src.format.isInterleaved == dstFmt.isInterleaved {
            return src
        }
        guard let conv = AVAudioConverter(from: src.format, to: dstFmt) else { return nil }
        let ratio = dstFmt.sampleRate / src.format.sampleRate
        let cap = AVAudioFrameCount(Double(src.frameLength) * ratio) + 256
        guard let out = AVAudioPCMBuffer(pcmFormat: dstFmt, frameCapacity: cap) else { return nil }
        var fornito = false
        var err: NSError?
        conv.convert(to: out, error: &err) { _, status in
            if fornito { status.pointee = .endOfStream; return nil }
            fornito = true
            status.pointee = .haveData
            return src
        }
        return err == nil && out.frameLength > 0 ? out : nil
    }

    private func riproduciListaBuffer(_ lista: [AVAudioPCMBuffer], testo: String, onFine: @escaping () -> Void) {
        let convertiti = lista.compactMap { convertiPerPlayer($0) }
        guard let eng = engine, let pl = player, !convertiti.isEmpty else {
            onFine()
            return
        }
        var avviato = eng.isRunning
        if !avviato {
            _ = eseguiAudioSicuro { avviato = (try? eng.start()) != nil }
        }
        guard avviato else { onFine(); return }
        let miaEpoca = epocaAudio
        let idCorrente = turnoId
        fraseInRiproduzione = String((fraseInRiproduzione + " " + testo).suffix(800))
        if let idCorrente {
            inviaWeb(["tipo": "parlato", "turnoId": idCorrente, "testo": testo])
        }
        let exc = eseguiAudioSicuro {
            for (idx, buf) in convertiti.enumerated() {
                let ultimo = (idx == convertiti.count - 1)
                if ultimo { self.bufferInCoda += 1 }
                pl.scheduleBuffer(buf, completionCallbackType: .dataPlayedBack) { [weak self] _ in
                    guard ultimo else { return }
                    DispatchQueue.main.async {
                        guard let self, self.epocaAudio == miaEpoca else { return }
                        self.bufferInCoda = max(0, self.bufferInCoda - 1)
                        onFine()
                    }
                }
            }
            if !pl.isPlaying { pl.play() }
        }
        if exc != nil {
            bufferInCoda = 0
            onFine()
        }
    }

    private func riproduciBuffer(_ rawBuf: AVAudioPCMBuffer, testo: String, onFine: @escaping () -> Void) {
        riproduciListaBuffer([rawBuf], testo: testo, onFine: onFine)
    }

    private func controllaFineParlato(turnoId id: String) {
        guard stato == .parla, turnoId == id else { return }
        if rispostaFinita && pendentiSintesi == 0 && bufferInCoda == 0 {
            if pausaDopoRisposta {
                pausaDopoRisposta = false
                mettiInPausaConConferma()
            } else {
                passaA(.ascolta)
            }
        }
    }

    private func fermaRiproduzione() {
        epocaAudio += 1
        kokoro.annullaTutto()
        sistema.annullaTutto()
        _ = eseguiAudioSicuro { self.player?.stop() }
        bufferInCoda = 0
        pendentiSintesi = 0
        fraseInRiproduzione = ""
    }

    // MARK: - VAD & Riconoscimento Vocale On-Device
    private func monoPerSR(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer {
        if buffer.format.channelCount == 1 && buffer.format.commonFormat == .pcmFormatFloat32 && !buffer.format.isInterleaved {
            return buffer
        }
        guard let monoFmt = AVAudioFormat(standardFormatWithSampleRate: buffer.format.sampleRate, channels: 1) else {
            return buffer
        }
        if buffer.format.commonFormat == .pcmFormatFloat32 && !buffer.format.isInterleaved,
           let out = AVAudioPCMBuffer(pcmFormat: monoFmt, frameCapacity: buffer.frameLength),
           let src = buffer.floatChannelData,
           let dst = out.floatChannelData {
            out.frameLength = buffer.frameLength
            memcpy(dst[0], src[0], Int(buffer.frameLength) * MemoryLayout<Float>.size)
            return out
        }
        guard let conv = AVAudioConverter(from: buffer.format, to: monoFmt),
              let out = AVAudioPCMBuffer(pcmFormat: monoFmt, frameCapacity: buffer.frameLength + 16) else {
            return buffer
        }
        var fornito = false
        var err: NSError?
        conv.convert(to: out, error: &err) { _, status in
            if fornito { status.pointee = .endOfStream; return nil }
            fornito = true
            status.pointee = .haveData
            return buffer
        }
        return (err == nil && out.frameLength > 0) ? out : buffer
    }

    private func elaboraAudio(_ buffer: AVAudioPCMBuffer) {
        guard stato != .pausa else { return }
        if Date() < ignoraAudioFinoA {
            preBuffer.removeAll()
            preSecondi = 0
            return
        }
        let pronto = monoPerSR(buffer)
        let durata = Double(pronto.frameLength) / pronto.format.sampleRate
        var livello: Float = 0
        if let canali = pronto.floatChannelData {
            for i in 0..<Int(pronto.format.channelCount) {
                var rms: Float = 0
                vDSP_rmsqv(canali[i], vDSP_Stride(pronto.stride), &rms, vDSP_Length(pronto.frameLength))
                livello = max(livello, rms)
            }
        }
        let suono = filtro.rileva(livello, durata: durata)
        if let req = richiestaSR {
            req.append(pronto)
            if filtro.quiete >= 2.8 {
                consegnaCorrente()
                terminaTaskSR()
            }
            return
        }
        // Conserva 0.55s di pre-buffer per non tagliare la prima sillaba
        preBuffer.append(pronto)
        preSecondi += durata
        while preSecondi > 0.55 && preBuffer.count > 1 {
            preSecondi -= Double(preBuffer.removeFirst().frameLength) / buffer.format.sampleRate
        }
        // Mentre Jarvis parla, ignora il residuo minimo dell'anti-eco (~0,00023 RMS) ma lascia passare subito voce normale
        let sogliaAvvioOK: Bool
        if stato == .parla {
            let minParla: Float = aecAttivo ? max(0.004, filtro.fondo * 3.0) : max(0.025, filtro.fondo * 3.5)
            sogliaAvvioOK = suono && livello >= minParla
        } else {
            sogliaAvvioOK = suono
        }
        guard sogliaAvvioOK, let italiano, consentito else { return }
        avviaTaskSR(con: italiano)
    }

    private func avviaTaskSR(con italiano: SFSpeechRecognizer) {
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.requiresOnDeviceRecognition = true
        req.shouldReportPartialResults = true
        req.contextualStrings = [nome, "Ehi \(nome)", "Svegliati \(nome)", "fermati", "basta", "stop", "aspetta", "ambientala", "continua", "smetti di ascoltare", "spegni il microfono", "vai in pausa"]
        richiestaSR = req
        ecoDaScartarePerTaskSR = ""
        let giroCorrente = giroEngine
        lavoroSR = italiano.recognitionTask(with: req) { [weak self] risultato, errore in
            DispatchQueue.main.async {
                guard let self, self.giroEngine == giroCorrente, self.richiestaSR === req else { return }
                if let risultato {
                    self.erroriSR = 0
                    self.gestisciTrascrizione(risultato.bestTranscription)
                }
                if errore != nil || risultato?.isFinal == true {
                    self.gestisciChiusuraTaskSR(conErrore: errore != nil)
                }
            }
        }
        for b in preBuffer { req.append(b) }
        preBuffer.removeAll()
        preSecondi = 0
        rinnovoSR?.invalidate()
        rinnovoSR = Timer.scheduledTimer(withTimeInterval: 50, repeats: false) { [weak self] _ in
            guard let self, self.richiestaSR === req else { return }
            self.consegnaCorrente()
            self.terminaTaskSR()
        }
    }

    private func gestisciChiusuraTaskSR(conErrore: Bool) {
        if !conErrore || (ultimaParziale.isEmpty && filtro.quiete >= 1.2) {
            consegnaCorrente()
            terminaTaskSR()
            return
        }
        // Errore transitorio Apple Speech: ricicla SOLO il task SR, senza mai uccidere AVAudioEngine o la conversazione!
        erroriSR += 1
        consegnaCorrente()
        terminaTaskSR()
        if erroriSR >= 5 {
            erroriSR = 0
            fermaAudioEngine()
            onStatoUI("Ripristino microfono…", false)
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { [weak self] in
                self?.seConsentitoAvvia()
            }
        }
    }

    private func terminaTaskSR() {
        richiestaSR?.endAudio()
        richiestaSR = nil
        lavoroSR?.cancel()
        lavoroSR = nil
        rinnovoSR?.invalidate()
        rinnovoSR = nil
        timerSilenzio?.invalidate()
        timerSilenzio = nil
        ultimaParziale = ""
        ultimaInviata = ""
        ecoDaScartarePerTaskSR = ""
    }

    private func gestisciTrascrizione(_ t: SFTranscription) {
        var indice = 0
        for i in t.segments.indices where i > 0 {
            let p = t.segments[i - 1]
            if t.segments[i].timestamp - p.timestamp - p.duration > 1.2 { indice = i }
        }
        let testo = t.segments.dropFirst(indice).map(\.substring).joined(separator: " ")
        guard !testo.isEmpty else { return }

        if stato == .attesa {
            guard let trovato = richiamo(testo) else { return }
            guard trovato != ultimaParziale else { return }
            ultimaParziale = trovato
            timerSilenzio?.invalidate()
            let soloNome = trovato.range(of: #"(?i)^(?:(?:ehi|ei|hey|ok|ciao|svegliati|sveglia|ascolta)[, ]+)?jarvis[,.!?…: ]*$"#, options: .regularExpression) != nil
            attesaSoloNome = soloNome
            timerSilenzio = Timer.scheduledTimer(withTimeInterval: soloNome ? 0.65 : 0.55, repeats: false) { [weak self] _ in
                self?.consegnaCorrente()
            }
            return
        }

        // Stati attivi: .pensa, .parla, .ascolta
        let filtrato: String
        if stato == .parla {
            guard let ok = filtraEcoParlato(testo, fraseInCorso: fraseInRiproduzione, aecAttivo: aecAttivo) else { return }
            filtrato = ok
            // BARGE-IN ISTANTANEO (0 ms): ferma altoparlanti + passa ad .ascolta mantenendo il task SR!
            interrompiParlatoDaUtente()
        } else if !ecoDaScartarePerTaskSR.isEmpty {
            guard let ok = filtraEcoParlato(testo, fraseInCorso: ecoDaScartarePerTaskSR, aecAttivo: aecAttivo) else { return }
            filtrato = ok
        } else if stato == .ascolta && Date() < scadenzaEcoCoda && !ecoCodaRecente.isEmpty {
            guard let ok = filtraEcoParlato(testo, fraseInCorso: ecoCodaRecente, aecAttivo: aecAttivo) else { return }
            filtrato = ok
        } else {
            filtrato = testo
        }

        guard filtrato != ultimaParziale else { return }
        ultimaParziale = filtrato
        let comando = classificaFraseMac(filtrato)

        // Barge-in ha già zittito gli altoparlanti in 0 ms: diamo 0,65s su "fermati" così "fermati e spegni il microfono" non viene tagliato a metà!
        let pausaSec: TimeInterval
        switch comando {
        case .pausa: pausaSec = 0.35
        case .fine: pausaSec = 0.65
        case .attendi: pausaSec = 1.4
        case .domanda(let q), .domandaEPausa(let q):
            let troncata = q.range(of: #"(?i)\b(?:che|per|con|se|di|vorrei|stavo|una|un|e|ma|perché|come|quindi|secondo|mi|il|la)$"#, options: .regularExpression) != nil
            pausaSec = troncata ? 1.2 : 0.55
        }

        timerSilenzio?.invalidate()
        let snapshot = filtrato
        timerSilenzio = Timer.scheduledTimer(withTimeInterval: pausaSec, repeats: false) { [weak self] _ in
            guard let self, self.ultimaParziale == snapshot else { return }
            self.consegnaCorrente()
        }
    }

    private func consegnaCorrente() {
        guard consentito, !ultimaParziale.isEmpty, ultimaParziale != ultimaInviata else { return }
        let testo = ultimaParziale
        ultimaInviata = testo
        timerSilenzio?.invalidate()
        timerSilenzio = nil

        if stato == .attesa {
            if attesaSoloNome {
                kokoro.prepara()
                terminaTaskSR()
                passaA(.ascolta)
                return
            }
            let cmd = classificaFraseMac(testo)
            terminaTaskSR()
            eseguiComando(cmd, continua: false)
            return
        }

        let cmd = classificaFraseMac(testo)
        terminaTaskSR()
        eseguiComando(cmd, continua: true)
    }

    private func mettiInPausaConConferma() {
        if let id = turnoId { inviaWeb(["tipo": "ferma", "turnoId": id]) }
        fermaRiproduzione()
        guard engine != nil, kokoro.disponibile else {
            impostaSospeso(true)
            return
        }
        var chiuso = false
        let completa: () -> Void = { [weak self] in
            guard let self, !chiuso else { return }
            chiuso = true
            self.impostaSospeso(true)
        }
        // Sicurezza: entra sempre in pausa anche se la sintesi dovesse tardare
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.8) { completa() }
        kokoro.sintetizzaAsync("Microfono spento.") { [weak self] buf in
            guard let self, !chiuso else { return }
            guard let buf else { completa(); return }
            self.riproduciBuffer(buf, testo: "Microfono spento.", onFine: completa)
        }
    }

    private func eseguiComando(_ cmd: ComandoUtente, continua: Bool) {
        switch cmd {
        case .pausa:
            pausaDopoRisposta = false
            mettiInPausaConConferma()
        case .fine:
            pausaDopoRisposta = false
            if let id = turnoId { inviaWeb(["tipo": "ferma", "turnoId": id]) }
            passaA(.attesa)
        case .attendi:
            pausaDopoRisposta = false
            passaA(.ascolta)
        case .domanda(let domanda):
            pausaDopoRisposta = false
            if let vecchio = turnoId { inviaWeb(["tipo": "ferma", "turnoId": vecchio]) }
            let nuovoId = UUID().uuidString
            turnoId = nuovoId
            kokoro.prepara()
            passaA(.pensa)
            inviaWeb([
                "tipo": "domanda",
                "turnoId": nuovoId,
                "testo": domanda,
                "continua": continua,
            ])
        case .domandaEPausa(let domanda):
            pausaDopoRisposta = true
            if let vecchio = turnoId { inviaWeb(["tipo": "ferma", "turnoId": vecchio]) }
            let nuovoId = UUID().uuidString
            turnoId = nuovoId
            kokoro.prepara()
            passaA(.pensa)
            inviaWeb([
                "tipo": "domanda",
                "turnoId": nuovoId,
                "testo": domanda,
                "continua": continua,
            ])
        }
    }

    // MARK: - Invio sicuro verso WKWebView
    private func aggiornaFlagWeb() {
        web?.evaluateJavaScript("window.jarvisVoceV2 = 1; window.jarvisVoceInPausa = \(sospesoManualmente ? "true" : "false")")
    }

    private func inviaWeb(_ payload: [String: Any]) {
        guard let web,
              let jsonData = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: jsonData, encoding: .utf8) else { return }
        web.callAsyncJavaScript(
            "window.dispatchEvent(new CustomEvent('jarvis:voce-v2', { detail: JSON.parse(raw) }))",
            arguments: ["raw": json],
            in: nil,
            in: .page,
            completionHandler: nil
        )
    }

    // MARK: - Self-test nativo (--test-voce e --verifica)
    static func eseguiProve() {
        precondition(classificaFraseMac("fermati!") == .fine)
        precondition(classificaFraseMac("Jarvis, basta.") == .fine)
        precondition(classificaFraseMac("Jarvis smetti di ascoltare") == .pausa)
        precondition(classificaFraseMac("Jarvis puoi smettere di ascoltare?") == .pausa)
        precondition(classificaFraseMac("Per favore spegni il microfono") == .pausa)
        precondition(classificaFraseMac("vai in pausa") == .pausa)
        precondition(classificaFraseMac("non ascoltare più") == .pausa)
        precondition(classificaFraseMac("fermati e spegni il microfono") == .pausa)
        precondition(classificaFraseMac("fermati e spegni anche il microfono per favore") == .pausa)
        precondition(classificaFraseMac("puoi spegnere il tuo microfono grazie") == .pausa)
        precondition(classificaFraseMac("stop, smetti di ascoltare") == .pausa)
        precondition(classificaFraseMac("basta e vai in pausa") == .pausa)
        precondition(classificaFraseMac("fermati e dimmi che impegni ho domani") == .domanda("dimmi che impegni ho domani"))
        precondition(classificaFraseMac("che ore sono e poi spegni il microfono") == .domandaEPausa("che ore sono"))
        precondition(classificaFraseMac("che ore sono e spegni anche il microfono grazie") == .domandaEPausa("che ore sono"))
        precondition(classificaFraseMac("aspetta") == .attendi)
        precondition(classificaFraseMac("Aspetta, che ore sono?") == .domanda("che ore sono"))
        precondition(classificaFraseMac("Ehi Jarvis, dimmi il meteo") == .domanda("dimmi il meteo"))

        // Filtro eco: blocca l'eco di Jarvis (anche storpiato da riverbero!), passa subito "fermati" e una vera interruzione
        precondition(filtraEcoParlato("una storia in montagna", fraseInCorso: "Ti racconto una storia in montagna molto bella.", aecAttivo: true) == nil)
        precondition(filtraEcoParlato("sera una svolta piccolo gorgo colline toscana", fraseInCorso: "Certo, c'era una volta un piccolo borgo tra le colline toscane.", aecAttivo: true) == nil)
        precondition(filtraEcoParlato("fermati", fraseInCorso: "Ti racconto una storia in montagna.", aecAttivo: true) == "fermati")
        precondition(filtraEcoParlato("storia aspetta ambientala al mare", fraseInCorso: "Ti racconto una storia in montagna.", aecAttivo: true) == "aspetta ambientala al mare")
        precondition(filtraEcoParlato("montagna che ore sono", fraseInCorso: "Ti racconto una storia in montagna.", aecAttivo: true) == "che ore sono")
        precondition(filtraEcoParlato("e il Milan", fraseInCorso: "Ti racconto una storia e basta.", aecAttivo: true) == nil) // "e", "il" sono particelle, 1 sola parola nuova "Milan" non interrompe per sbaglio
        precondition(filtraEcoParlato("dimmi del Milan", fraseInCorso: "Ti racconto una storia e basta.", aecAttivo: true) == "dimmi del Milan")

        // Verifica parser WAV PCM 16-bit 24kHz mono in memoria
        var wav = Data()
        func appendU32(_ v: UInt32) { var x = v.littleEndian; wav.append(Data(bytes: &x, count: 4)) }
        func appendU16(_ v: UInt16) { var x = v.littleEndian; wav.append(Data(bytes: &x, count: 2)) }
        let frames = 240
        let dataBytes = UInt32(frames * 2)
        wav.append("RIFF".data(using: .ascii)!); appendU32(36 + dataBytes)
        wav.append("WAVE".data(using: .ascii)!)
        wav.append("fmt ".data(using: .ascii)!); appendU32(16); appendU16(1); appendU16(1)
        appendU32(24000); appendU32(48000); appendU16(2); appendU16(16)
        wav.append("data".data(using: .ascii)!); appendU32(dataBytes)
        for i in 0..<frames {
            var s = Int16(sin(Double(i) * 0.1) * 10000).littleEndian
            wav.append(Data(bytes: &s, count: 2))
        }
        let buf = leggiWavPCM(wav)
        precondition(buf != nil && buf!.frameLength == AVAudioFrameCount(frames) && buf!.format.sampleRate == 24000)
        precondition(leggiWavPCM(Data("rotto".utf8)) == nil)

        // Stress test 200 cicli macchina a stati + interruzioni rapide (nessuno stato bloccato)
        var statiVisti = [String]()
        let motore = VoceMotore(nome: "Jarvis", sospesoIniziale: true) { titolo, _ in statiVisti.append(titolo) }
        precondition(motore.stato == .pausa)
        for i in 0..<200 {
            motore.eseguiComando(.domanda("domanda \(i)"), continua: i > 0)
            precondition(motore.stato == .pensa && motore.turnoId != nil)
            motore.passaA(.parla)
            motore.fraseInRiproduzione = "Ti racconto una storia lunga."
            motore.interrompiParlatoDaUtente()
            precondition(motore.stato == .ascolta && motore.fraseInRiproduzione.isEmpty && motore.ecoDaScartarePerTaskSR == "Ti racconto una storia lunga.")
            if i % 3 == 0 {
                motore.eseguiComando(.fine, continua: true)
                precondition(motore.stato == .attesa && motore.turnoId == nil)
            }
        }
        motore.passaA(.pausa)
        precondition(motore.stato == .pausa && !statiVisti.isEmpty)

        // Verifica scudo anti-crash Objective-C NSException (es. format mismatch AVAudioEngine)
        let catturata = eseguiAudioSicuro {
            NSException(name: .invalidArgumentException, reason: "Tap format mismatch simulato", userInfo: nil).raise()
        }
        precondition(catturata?.contains("mismatch") == true)
        precondition(eseguiAudioSicuro {} == nil)
        print("VoceMotore v2 verificato: comandi, eco, WAV PCM 24kHz, 200 interruzioni, scudo NSException")
    }
}

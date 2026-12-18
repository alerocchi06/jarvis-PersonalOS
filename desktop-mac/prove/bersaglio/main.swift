import AppKit
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let w = NSWindow(contentRect:NSMakeRect(0,0,500,180),styleMask:[.titled],backing:.buffered,defer:false)
w.title = "Collaudo Jarvis 7834"
let t = NSTextField(frame:NSMakeRect(25,60,220,32))
t.placeholderString = "Prova"
let b = NSButton(title:"Conferma prova",target:nil,action:nil)
b.frame = NSMakeRect(260,60,180,32)
let s = NSSecureTextField(frame:NSMakeRect(25,105,220,32))
class Evento:NSObject {
    @objc func premuto() { print("Pulsante premuto, testo corretto",t.stringValue == "Jarvis 7834"); DispatchQueue.main.asyncAfter(deadline:.now()+0.4) { exit(t.stringValue == "Jarvis 7834" ? 0 : 1) } }
}
let ev = Evento()
b.target = ev
b.action = #selector(Evento.premuto)
for e in [t,b,s] { w.contentView!.addSubview(e) }
w.center()
w.makeKeyAndOrderFront(nil)
w.makeFirstResponder(t)
app.activate(ignoringOtherApps:true)
DispatchQueue.main.asyncAfter(deadline:.now()+12){exit(4)}
app.run()

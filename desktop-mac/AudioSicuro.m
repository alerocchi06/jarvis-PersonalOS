#import "AudioSicuro.h"

// Cattura le NSException Objective-C lanciate internamente da AVAudioEngine / CoreAudio
// durante i cambi rapidi di dispositivo o VoiceProcessingIO, evitando qualsiasi crash SIGABRT.
NSString * _Nullable eseguiAudioSicuro(NS_NOESCAPE void (^ _Nonnull blocco)(void)) {
    @try {
        blocco();
        return nil;
    } @catch (NSException *exception) {
        return exception.reason ?: exception.name ?: @"Eccezione AVAudioEngine";
    }
}

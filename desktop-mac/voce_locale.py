"""Voce italiana locale per Jarvis. Richieste JSON su stdin, WAV su stdout."""
import io
import json
import struct
import sys
import wave
import numpy as np
import onnxruntime as rt
from kokoro_onnx import Kokoro

opt = rt.SessionOptions()
opt.intra_op_num_threads = 2
opt.inter_op_num_threads = 1
opt.add_session_config_entry("session.intra_op.allow_spinning", "0")
opt.enable_cpu_mem_arena = False
opt.enable_mem_pattern = False
session = rt.InferenceSession("kokoro-v1.0.onnx", opt, providers=["CPUExecutionProvider"])
motore = Kokoro.from_session(session, "voices-v1.0.bin")
stile = motore.get_voice_style("im_nicola") * .6 + motore.get_voice_style("bm_george") * .4

def taglia_silenzi(x, hz):
    attivi = np.flatnonzero(np.abs(x) > 0.008)
    if len(attivi) == 0:
        return x
    inizio = max(0, int(attivi[0]) - int(hz * 0.03))
    fine = min(len(x), int(attivi[-1]) + int(hz * 0.075))
    return x[inizio:fine]

def sintetizza(testo):
    if not isinstance(testo, str) or not testo.strip() or len(testo) > 800:
        raise ValueError()
    x, hz = motore.create(testo, voice=stile, speed=1.1, lang="it")
    if len(x) == 0 or not np.isfinite(x).all():
        raise ValueError()
    x = taglia_silenzi(x, hz)
    audio = io.BytesIO()
    with wave.open(audio, "wb") as w:
        w.setparams((1, 2, hz, 0, "NONE", ""))
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    return audio.getvalue()

for riga in sys.stdin.buffer:
    try:
        dati = sintetizza(json.loads(riga))
    except Exception:
        dati = b""
    sys.stdout.buffer.write(struct.pack(">I", len(dati)) + dati)
    sys.stdout.buffer.flush()

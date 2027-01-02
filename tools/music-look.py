"""Listens to a song: are there voices in it, and what is each part like?
Used by tools/add-music.mjs. Needs: pip install ai-edge-litert librosa. Takes about 30 s a song.
  python3 -I tools/music-look.py yamnet.tflite song.mp3      prints JSON
voices: the share of half-second looks in which a voice scored over 0.2, in the whole mix and in its non-repeating part (a voice buried in a beat
only shows there). parts: what the numbers mean is in docs/MUSIC-UPLOADS.md."""
import json, sys
import librosa, numpy as np
from scipy.signal import find_peaks
from ai_edge_litert.interpreter import Interpreter

SR, N, HOP = 16000, 15600, 8000
net = Interpreter(sys.argv[1])
net.allocate_tensors()
i, o = net.get_input_details()[0]["index"], net.get_output_details()[0]["index"]
VOICE = [*range(0, 13), *range(24, 33)]  # YAMNet's classes of speech, shouting, singing, rapping, humming


def looks(y):
    out = []
    for a in range(0, max(1, len(y) - N + 1), HOP):
        w = np.pad(y[a : a + N], (0, max(0, N - len(y[a : a + N]))))
        w = w / max(0.05, np.abs(w).max()) * 0.9
        net.set_tensor(i, w.astype("float32"))
        net.invoke()
        out.append(float(net.get_tensor(o)[0][VOICE].max()))
    return np.array(out)


y, _ = librosa.load(sys.argv[2], sr=SR, mono=True)
S = librosa.stft(y, n_fft=1024, hop_length=256)
M = np.abs(S)
same = np.minimum(M, librosa.decompose.nn_filter(M, aggregate=np.median, metric="cosine", width=int(librosa.time_to_frames(2, sr=SR, hop_length=256))))
rest = librosa.istft(S * librosa.util.softmask(M - same, 2 * same, power=2), hop_length=256)
a, b = looks(y), looks(rest)
hit = np.flatnonzero((a[: len(b)] > 0.2) | (b[: len(a)] > 0.2)) * HOP / SR

# The parts: the song cut where its harmony, colour and loudness change, each measured against the whole song
hop = 512
long = len(y) / SR
mel = librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=SR, hop_length=hop, n_mels=40))
onset = librosa.onset.onset_strength(y=y, sr=SR, hop_length=hop)
tempo = librosa.feature.tempo(onset_envelope=onset, sr=SR, hop_length=hop)
step = int(2 * SR / hop)  # two seconds a column
cols = lambda X: np.stack([X[:, k : k + step].mean(1) for k in range(0, X.shape[1] - step + 1, step)], 1)
look = np.concatenate([cols(librosa.util.normalize(librosa.feature.chroma_stft(y=y, sr=SR, hop_length=hop), axis=0)) * 2, cols(mel) / 10])
k = int(np.clip(round(long / 25), 1, 14))
cuts = [0, *[int(c) * 2 for c in librosa.segment.agglomerative(look, k) if 6 < int(c) * 2 < long - 6], long] if look.shape[1] > k else [0, long]
rms = librosa.feature.rms(y=y, hop_length=hop)[0]
bright = librosa.feature.spectral_centroid(y=y, sr=SR, hop_length=hop)[0]
# (librosa's own onset_detect crashes Python on some songs)
hits = find_peaks(onset / (onset.max() + 1e-9), prominence=0.07, distance=3)[0] * hop / SR
power = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop)) ** 2
bass = power[: int(150 * 2048 / SR)].sum(0)
parts = []
for p, q in zip(cuts, cuts[1:]):
    s = slice(int(p * SR / hop), max(int(p * SR / hop) + 1, int(q * SR / hop)))
    parts.append(
        {
            "from": round(float(p), 1),
            "to": round(float(q), 1),
            "loud_db": round(float(20 * np.log10((np.sqrt((rms[s] ** 2).mean()) + 1e-9) / (np.sqrt((rms**2).mean()) + 1e-9))), 1),
            "hits_per_s": round(float(((hits >= p) & (hits < q)).sum() / max(0.1, q - p)), 1),
            "bright_hz": int(bright[s].mean()),
            "bass_share": round(float(bass[s].sum() / (power[:, s].sum() + 1e-9)), 2),
            "voice": bool(((hit >= p) & (hit < q)).any()),
        }
    )
print(
    json.dumps(
        {
            "seconds": round(long, 1),
            "bpm_rough": round(float(np.atleast_1d(tempo)[0])),
            "voices": {"mix": round(float((a > 0.2).mean()), 3), "rest": round(float((b > 0.2).mean()), 3), "at": [round(float(h), 1) for h in hit][:40]},
            "parts": parts,
        }
    )
)

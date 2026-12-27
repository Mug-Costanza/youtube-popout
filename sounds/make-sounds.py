"""Makes the pop-out's own sounds: a reverb room, rain and white noise. Nothing is downloaded. Run with a Python that has numpy."""
import numpy as np, os, wave
here = os.path.dirname(os.path.abspath(__file__)); sr = 48000; rng = np.random.default_rng(7)
def write(name, a):
    w = wave.open(os.path.join(here, name), "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(a, -1, 1) * 32767).astype("<i2").tobytes()); w.close()
def shaped(n, curve):
    """Noise with a chosen tone. Made on a circle, so its end runs into its start without a click."""
    f = np.fft.rfftfreq(n, 1 / sr); s = (rng.normal(size=len(f)) + 1j * rng.normal(size=len(f))) * curve(np.maximum(f, 1)); s[0] = 0; x = np.fft.irfft(s, n); return x / x.std()
band = lambda lo, hi: lambda f: 1 / np.sqrt((1 + (lo / f) ** 4) * (1 + (f / hi) ** 4))

# reverb: a soft hall, about 2 seconds, where high tones die away sooner
n = int(sr * 2.2); t = np.arange(n) / sr; room = np.zeros((n, 2))
for c in (0, 1):
    for lo, hi, length in ((150, 700, 2.0), (700, 2500, 1.6), (2500, 7000, .9)): room[:, c] += shaped(n, band(lo, hi)) * np.exp(-6.9 * t / length)
    room[:, c] *= np.minimum(1, np.maximum(0, t - .012) / .02) * np.minimum(1, (n - np.arange(n)) / 2400)
np.save(os.path.join(here, "room-gain.npy"), np.array([np.sqrt((room ** 2).sum(0)).mean() / np.abs(room).max() * .9])); write("reverb.wav", room / np.abs(room).max() * .9)

n = sr * 30
write("noise.wav", np.stack([shaped(n, band(20, 16000)) for _ in "lr"], 1) * .1)

# rain: a steady wash that swells a little, plus thousands of separate drops
wash = np.stack([shaped(n, lambda f: band(250, 9000)(f) * (f / 1000) ** -.35) for _ in "lr"], 1); a = 2 * np.pi * np.arange(n) / n
wash *= (1 + .10 * np.sin(3 * a) + .07 * np.sin(7 * a + 1))[:, None]; drops = np.zeros((n, 2))
for _ in range(30 * 130):
    k = int(rng.integers(300, 1500)); u = np.arange(k) / sr; f = rng.uniform(900, 5200); d = np.exp(-u * rng.uniform(250, 900)) * np.sin(2 * np.pi * f * u * (1 + u * 6)) * rng.pareto(2.6)
    at = (int(rng.integers(n)) + np.arange(k)) % n; p = rng.uniform(.1, .9); drops[at, 0] += d * np.sqrt(1 - p); drops[at, 1] += d * np.sqrt(p)
drops = np.tanh(drops / drops.std() / 9) * 9; x = wash + .75 * drops; write("rain.wav", x / x.std() * .1)

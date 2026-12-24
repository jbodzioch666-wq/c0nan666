"""Shared by the sound tools: reading a recording, cutting, evening out loudness, writing MP3, pictures.
Run with a Python that has PyAV, numpy and scipy (README.md), always with -I: the sources are downloads."""
import os
import numpy as np
import av
from scipy.signal import butter, sosfiltfilt, sosfilt, resample_poly
from fractions import Fraction

SR = 44100
_cache = {}


def load(path):
    """A recording as mono floats at 44.1 kHz."""
    if path in _cache:
        return _cache[path]
    c = av.open(path)
    st = c.streams.audio[0]
    rs = av.AudioResampler('fltp', 'mono', SR)
    out = []
    for f in c.decode(st):
        for g in rs.resample(f):
            out.append(g.to_ndarray()[0].copy())
    for g in rs.resample(None):
        out.append(g.to_ndarray()[0].copy())
    c.close()
    a = np.concatenate(out).astype(np.float64) if out else np.zeros(1)
    a -= a.mean()
    if len(_cache) > 40:
        _cache.pop(next(iter(_cache)))
    _cache[path] = a
    return a


def filt(a, hp=0, lp=0):
    if hp:
        a = sosfiltfilt(butter(2, hp, 'hp', fs=SR, output='sos'), a)
    if lp and lp < SR / 2 * 0.98:
        a = sosfiltfilt(butter(2, lp, 'lp', fs=SR, output='sos'), a)
    return a


def pitch(a, rate):
    """Played faster (rate > 1, higher) or slower, as a tape would."""
    if abs(rate - 1) < 1e-3:
        return a
    f = Fraction(1 / rate).limit_denominator(60)
    return resample_poly(a, f.numerator, f.denominator)


# K weighting (ITU-R BS.1770) at 44.1 kHz, so loudness is what an ear says and not what a meter says
_K = np.array([[1.5308412300498355, -2.6509799951536985, 1.1690790799210682, 1.0, -1.6636551132560204, 0.7125954280732254],
               [1.0, -2.0, 1.0, 1.0, -1.9891696736297957, 0.9891990357870394]])


def loud(a, win=0.1):
    """The loudest stretch of `win` seconds, in LUFS-like dB."""
    if len(a) < 8:
        return -120.0
    k = sosfilt(_K, a) ** 2
    n = max(1, int(win * SR))
    if len(k) < n:
        return -0.691 + 10 * np.log10(k.sum() / n + 1e-12)
    c = np.concatenate([[0], np.cumsum(k)])
    return -0.691 + 10 * np.log10(((c[n:] - c[:-n]) / n).max() + 1e-12)


def whole(a):
    """The loudness of a whole piece (LUFS: blocks of 0.4 s, the silent ones and those 10 below the rest left out)."""
    n = int(0.4 * SR)
    c = np.concatenate([[0], np.cumsum(sosfilt(_K, a) ** 2)])
    e = ((c[n:] - c[:-n]) / n)[::n // 4]
    e = e[-0.691 + 10 * np.log10(e + 1e-12) > -70]
    e = e[e > e.mean() / 10]
    return -0.691 + 10 * np.log10(e.mean() + 1e-12)


def fades(a, i, o):
    a = a.copy()
    n = min(len(a) // 2, int(i * SR))
    if n:
        a[:n] *= 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))
    n = min(len(a), int(o * SR))
    if n:
        a[-n:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, n))) ** 1.5
    return a


def limit(a, top=0.89):
    """A soft knee over 60% of `top`: a hit's spike is rounded, nothing clips."""
    k = top * 0.6
    x = np.abs(a)
    y = np.where(x > k, k + (top - k) * np.tanh((x - k) / (top - k)), x)
    return np.sign(a) * y


def envelope(a, win=0.006, hop=0.003):
    n, h = int(win * SR), int(hop * SR)
    if len(a) < n:
        a = np.pad(a, (0, n - len(a)))
    c = np.concatenate([[0], np.cumsum(a * a)])
    i = np.arange(0, len(a) - n + 1, h)
    return np.sqrt((c[i + n] - c[i]) / n), hop


def mp3(a, path, kbps, ch=1):
    c = av.open(path, 'w', format='mp3')
    s = c.add_stream('libmp3lame', rate=SR)
    s.bit_rate = kbps * 1000
    s.layout = 'mono' if ch == 1 else 'stereo'
    x = np.asarray(a, dtype=np.float32).reshape(1, -1)
    p = 0
    while p < x.shape[1]:
        f = av.AudioFrame.from_ndarray(np.ascontiguousarray(x[:, p:p + 1152]), format='fltp', layout='mono')
        f.sample_rate = SR
        f.pts = p
        for k in s.encode(f):
            c.mux(k)
        p += 1152
    for k in s.encode(None):
        c.mux(k)
    c.close()


def spectro(a, w=300, h=110, fmax=12000):
    """Waveform over a spectrogram (log frequency 60 Hz .. fmax, 70 dB deep) as an RGB array."""
    N = 1024
    a = np.asarray(a, dtype=np.float64)
    pk = np.abs(a).max() + 1e-9
    x = np.pad(a, (N // 2, N))
    pos = np.linspace(0, max(1, len(a) - 1), w).astype(int)
    fr = np.stack([x[p:p + N] for p in pos]) * np.hanning(N)
    S = 20 * np.log10(np.abs(np.fft.rfft(fr, axis=1)) + 1e-7)
    f = np.geomspace(60, fmax, h)[::-1]
    S = S[:, np.clip((f / SR * N).round().astype(int), 1, N // 2)].T
    S = np.clip((S - S.max()) / 70 + 1, 0, 1)
    im = np.stack([np.clip(S * 1.6, 0, 1), np.clip(S * 1.8 - 0.7, 0, 1), np.clip(0.35 * np.sin(S * np.pi) + np.clip(S * 3 - 2, 0, 1), 0, 1)], -1)
    wf = np.zeros((36, w, 3)) + 0.07
    ed = np.linspace(0, len(a), w + 1).astype(int)
    for i in range(w):
        s = a[ed[i]:max(ed[i] + 1, ed[i + 1])] / pk
        lo, hi = int(18 - 17 * s.max()), int(18 - 17 * s.min())
        wf[max(0, lo):hi + 1, i] = (0.55, 0.8, 0.95)
    return (np.concatenate([wf, im]) * 255).astype(np.uint8)

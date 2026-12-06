#!/usr/bin/env python3
"""Synthesizes the launcher UI sounds from scratch (no samples): CC0, see src/renderer/src/assets/sounds/LICENSE.

Usage: python3 tools/sounds/generate-ui-sounds.py <out dir>   (writes <name>.wav; tools/sounds/build.sh encodes them)
"""
import math
import random
import struct
import sys
import wave
from pathlib import Path

RATE = 44100


def silence(seconds):
    return [0.0] * int(RATE * seconds)


def mix(dst, src, at=0.0, gain=1.0):
    start = int(at * RATE)
    if len(dst) < start + len(src):
        dst.extend([0.0] * (start + len(src) - len(dst)))
    for i, v in enumerate(src):
        dst[start + i] += v * gain
    return dst


def mode(freq, decay, seconds, amp=1.0, phase=0.0):
    """A decaying sinusoid: one resonance of a struck object."""
    n = int(RATE * seconds)
    tail = max(1, n // 4)
    return [
        amp
        * math.exp(-t / RATE / decay)
        * math.sin(2 * math.pi * freq * t / RATE + phase)
        * min(1.0, (n - t) / tail)
        for t in range(n)
    ]


def noise(seconds, rng):
    return [rng.uniform(-1, 1) for _ in range(int(RATE * seconds))]


def bandpass(signal, freq, q):
    """RBJ biquad band-pass; freq may be a function of the sample index (sweeps)."""
    out, x1, x2, y1, y2 = [], 0.0, 0.0, 0.0, 0.0
    for i, x in enumerate(signal):
        f = freq(i) if callable(freq) else freq
        w = 2 * math.pi * f / RATE
        alpha = math.sin(w) / (2 * q)
        b0, b2 = alpha, -alpha
        a0, a1, a2 = 1 + alpha, -2 * math.cos(w), 1 - alpha
        y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0
        x2, x1, y2, y1 = x1, x, y1, y
        out.append(y)
    return out


def lowpass(signal, cutoff):
    a = math.exp(-2 * math.pi * cutoff / RATE)
    out, y = [], 0.0
    for x in signal:
        y = (1 - a) * x + a * y
        out.append(y)
    return out


def envelope(signal, attack, decay):
    n = len(signal)
    out = []
    for i, x in enumerate(signal):
        t = i / RATE
        e = min(1.0, t / attack) if attack > 0 else 1.0
        out.append(x * e * math.exp(-t / decay))
    return out


def fade(signal, fade_in=0.002, fade_out=0.01):
    n = len(signal)
    fi, fo = int(fade_in * RATE), int(fade_out * RATE)
    for i in range(min(fi, n)):
        signal[i] *= i / fi
    for i in range(min(fo, n)):
        signal[n - 1 - i] *= i / fo
    return signal


def normalize(signal, peak):
    m = max(abs(v) for v in signal) or 1.0
    return [v / m * peak for v in signal]


def wood_knock(rng, pitch=1.0, length=0.06):
    """Short knock on a wooden plank: a noise transient through two plank resonances."""
    s = envelope(bandpass(noise(length, rng), 1800 * pitch, 3.0), 0.0005, 0.006)
    mix(s, mode(620 * pitch, 0.012, length, 0.9))
    mix(s, mode(1340 * pitch, 0.007, length, 0.5, 0.7))
    mix(s, mode(2710 * pitch, 0.004, length, 0.25, 1.3))
    return s


def hover(rng):
    s = envelope(bandpass(noise(0.03, rng), 3200, 4.0), 0.0003, 0.0035)
    mix(s, mode(2100, 0.004, 0.03, 0.4))
    return fade(normalize(s, 0.35), 0.0005, 0.005)


def click(rng):
    s = wood_knock(rng, 1.0, 0.07)
    # The latch: a tiny stone tick a few ms after the knock.
    mix(s, envelope(bandpass(noise(0.02, rng), 4200, 5.0), 0.0002, 0.002), at=0.012, gain=0.5)
    return fade(normalize(s, 0.7), 0.0005, 0.01)


def play(rng):
    """A lever thrown on a machine: low wooden thump, metal latch, short ring."""
    s = silence(0.55)
    thump = mode(95, 0.05, 0.3, 1.0)
    mix(thump, mode(190, 0.03, 0.3, 0.5, 0.4))
    mix(s, envelope(thump, 0.002, 0.2))
    mix(s, wood_knock(rng, 0.7, 0.1), gain=0.8)
    latch = envelope(bandpass(noise(0.04, rng), 3600, 6.0), 0.0002, 0.003)
    mix(latch, mode(2380, 0.09, 0.44, 0.35))
    mix(latch, mode(3870, 0.05, 0.44, 0.18, 1.1))
    mix(latch, mode(5590, 0.03, 0.44, 0.08, 2.0))
    mix(s, latch, at=0.07, gain=0.7)
    return fade(normalize(lowpass(s, 9000), 0.8), 0.001, 0.05)


def whoosh(rng):
    n = 0.16
    total = int(n * RATE)
    sweep = lambda i: 500 + 1700 * math.sin(math.pi * i / total) ** 2
    s = bandpass(noise(n, rng), sweep, 1.2)
    s = [v * math.sin(math.pi * i / total) ** 1.5 for i, v in enumerate(s)]
    return fade(normalize(lowpass(lowpass(s, 3500), 5000), 0.4), 0.004, 0.03)


def bell(freq, seconds, amp=1.0):
    """A small struck metal plate: inharmonic partials, the high ones die first."""
    s = mode(freq, 0.35, seconds, amp)
    for ratio, decay, a in [(2.32, 0.18, 0.45), (4.25, 0.09, 0.22), (6.63, 0.05, 0.1)]:
        mix(s, mode(freq * ratio, decay, seconds, amp * a, ratio))
    return envelope(s, 0.0015, 10)


def chime(rng):
    s = silence(0.75)
    mix(s, bell(1318.5, 0.75), gain=0.8)
    mix(s, bell(1975.5, 0.66), at=0.085, gain=0.6)
    return fade(normalize(lowpass(s, 5000), 0.55), 0.001, 0.2)


def success(rng):
    s = silence(0.9)
    for i, f in enumerate([880.0, 1108.7, 1318.5]):
        mix(s, bell(f, 0.9 - i * 0.09), at=i * 0.09, gain=0.6 + 0.15 * i)
    mix(s, wood_knock(rng, 0.8, 0.08), gain=0.5)
    return fade(normalize(lowpass(s, 7000), 0.65), 0.001, 0.15)


def error(rng):
    """Two dull knocks on a stone block, the second lower."""
    s = silence(0.4)
    for at, p in [(0.0, 1.0), (0.13, 0.8)]:
        k = mode(230 * p, 0.06, 0.25, 1.0)
        mix(k, mode(460 * p * 1.07, 0.03, 0.25, 0.4, 0.5))
        mix(k, envelope(bandpass(noise(0.05, rng), 900 * p, 2.0), 0.0005, 0.01), gain=0.8)
        mix(s, envelope(k, 0.001, 0.12), at=at)
    return fade(normalize(lowpass(s, 4000), 0.7), 0.001, 0.05)


SOUNDS = {
    'hover': hover,
    'click': click,
    'play': play,
    'page': whoosh,
    'toast': chime,
    'success': success,
    'error': error,
}


def write(path, signal):
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, v)) * 32767)) for v in signal))


if __name__ == '__main__':
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, make in SOUNDS.items():
        write(out / f'{name}.wav', make(random.Random(name)))

"""
A soft, original orchestral score for a Post-tab video: no singing. String ensemble, cello, harp and a
flute melody in D minor, one gentle phrase per line of the poem, a quiet intro and a ringing last chord.
Everything is synthesised here, so there is no recording to license.

    ~/.local/tts-venv/bin/python admin/symphony.py <out.wav> <lines> [--seed N]
Prints JSON: {"seconds": total, "timings": [start of each line, seconds]}.
"""
import json
import sys
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
INTRO, OUTRO, MAX = 3.5, 5.0, 179.0
D3 = 146.83

# D natural minor, semitones from D. Chords as semitones from D (root first).
SCALE = [0, 2, 3, 5, 7, 8, 10]
PROG = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5], [0, 3, 7], [5, 8, 12], [-4, 0, 3], [-5, -1, 2]]
#        Dm          Bb          F           C           Dm          Gm          Bb          A


def hz(semi):
    return D3 * 2 ** (semi / 12)


def lowpass(x, f, order=2):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def highpass(x, f, order=2):
    return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x, axis=0)


def phase(f, vib):
    """Running phase of a tone whose frequency wobbles by the fraction vib (integrated, so no drift)."""
    return 2 * np.pi * np.cumsum(f * (1 + vib)) / SR


def strings(freqs, dur, rng):
    """Ensemble strings: three slightly detuned voices per note, soft saw-like partials, slow swell."""
    n = int((dur + 2.5) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for f in freqs:
        for det in (-0.004, 0.0, 0.0045):
            ff = f * (1 + det)
            ph = rng.uniform(0, 2 * np.pi)
            vib = 0.0025 * np.sin(2 * np.pi * rng.uniform(4.6, 5.4) * t + ph) * np.minimum(1, t / 2)
            phs = phase(ff, vib)
            for h in range(1, 10):
                if ff * h > 6000:
                    break
                out += np.sin(h * phs + ph * h) / h ** 1.25
    out = lowpass(out, 2400)
    env = np.minimum(1, t / 1.8) * np.clip(1 - (t - dur) / 2.5, 0, 1)
    swell = 0.85 + 0.15 * np.sin(np.pi * np.clip(t / max(dur, 1), 0, 1))
    return out * env * swell


def cello(f, dur):
    n = int((dur + 2) * SR)
    t = np.arange(n) / SR
    vib = 0.003 * np.sin(2 * np.pi * 5 * t) * np.minimum(1, t / 1.5)
    phs = phase(f, vib)
    x = sum(np.sin(h * phs) / h ** 1.6 for h in range(1, 7))
    return lowpass(x, 900) * np.minimum(1, t / 0.9) * np.clip(1 - (t - dur) / 2, 0, 1)


def harp(f, length=3.2):
    n = int(length * SR)
    t = np.arange(n) / SR
    x = sum(np.sin(2 * np.pi * f * h * t) * np.exp(-t * (1.1 + 0.9 * h)) / h ** 1.1 for h in range(1, 8))
    return x * np.minimum(1, t / 0.004)


def flute(f, length):
    n = int((length + 0.6) * SR)
    t = np.arange(n) / SR
    vib = 0.006 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.35) / 0.5, 0, 1)
    phs = phase(f, vib)
    x = np.sin(phs) + 0.12 * np.sin(2 * phs) + 0.04 * np.sin(3 * phs)
    breath = lowpass(np.random.default_rng(int(f)).normal(0, 1, n), 3000) * 0.015
    env = np.minimum(1, t / 0.18) * np.clip(1 - (t - length) / 0.6, 0, 1)
    return (x + breath) * env


def add(buf, sig, at):
    i = int(at * SR)
    j = min(len(buf), i + len(sig))
    if j > i:
        buf[i:j] += sig[: j - i]


def reverb(x, rng, seconds=3.6):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    outs = []
    for _ in range(2):
        ir = rng.normal(0, 1, n) * np.exp(-t * 6.9 / seconds)
        ir = highpass(lowpass(ir, 5000), 180)
        ir[: int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))
        ir /= np.sqrt(np.sum(ir ** 2))
        outs.append(fftconvolve(x, ir)[: len(x)])
    return np.stack(outs, 1)


def nearest_in_chord(semi, chord):
    tones = [c + 12 * o for c in chord for o in range(-1, 4)]
    return min(tones, key=lambda c: abs(c - semi))


def compose(lines, seed=7):
    rng = np.random.default_rng(seed)
    L = float(np.clip((MAX - INTRO - OUTRO) / lines, 4.0, 6.5))
    total = INTRO + lines * L + OUTRO
    n = int((total + 4) * SR)
    pad, low, plk, mel = (np.zeros(n) for _ in range(4))
    timings = [round(INTRO + i * L, 2) for i in range(lines)]

    # Chords: each lasts two lines; the intro holds the first chord, the outro rings the tonic.
    chord_len = 2 * L
    starts = [0.0] + [INTRO + k * chord_len for k in range(int(np.ceil(lines / 2)))]
    for k, at in enumerate(starts):
        chord = PROG[(k - 1) % len(PROG)] if k else PROG[0]
        dur = INTRO if k == 0 else min(chord_len, INTRO + lines * L - at)
        voicing = [chord[0] - 12, chord[1], chord[2], chord[0] + 12]
        add(pad, strings([hz(s) for s in voicing], dur, rng), at)
        add(low, cello(hz(chord[0] - 12), dur), at)
        # Harp: a slow rising arpeggio across the chord.
        arp = [chord[0], chord[2], chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[1] + 12]
        step = max(0.55, (dur if k else INTRO) / 8)
        for i in range(int(dur / step)):
            add(plk, harp(hz(arp[i % len(arp)])) * (0.9 if i % 6 == 0 else 0.6), at + i * step)

    # Last chord: D minor with an added ninth, left to ring.
    end_at = INTRO + lines * L
    add(pad, strings([hz(s) for s in [-12, 3, 7, 12, 14]], OUTRO - 1.5, rng), end_at)
    add(low, cello(hz(-12), OUTRO - 1.5), end_at)
    for i, s in enumerate([0, 7, 12, 15, 19, 24]):
        add(plk, harp(hz(s), 4.5) * 0.7, end_at + i * 0.32)

    # Melody: one phrase per line, chord tones on the strong beats, steps between, the last note held.
    cur = 12 + 7
    for i in range(lines):
        chord = PROG[(i // 2) % len(PROG)]
        at = INTRO + i * L
        k = int(rng.integers(3, 5))
        durs = rng.dirichlet(np.ones(k) * 3) * (L * 0.62)
        durs[-1] += L * 0.2
        t = at + 0.25
        for j in range(k):
            if j == 0 or j == k - 1:
                cur = nearest_in_chord(cur + int(rng.choice([-2, 0, 2])), [c + 12 for c in chord])
            else:
                deg = min(range(len(SCALE)), key=lambda d: abs(SCALE[d] + 12 * round((cur - SCALE[d]) / 12) - cur))
                octv = (cur - SCALE[deg]) // 12
                deg += int(rng.choice([-1, 1]))
                octv += deg // len(SCALE)
                cur = SCALE[deg % len(SCALE)] + 12 * octv
            cur = int(np.clip(cur, 10, 29))
            add(mel, flute(hz(cur), durs[j] * 0.95) * (0.8 if j else 1.0), t)
            t += durs[j]

    mono = 0.24 * pad / (np.max(np.abs(pad)) + 1e-9) + 0.22 * low / (np.max(np.abs(low)) + 1e-9) \
        + 0.20 * plk / (np.max(np.abs(plk)) + 1e-9) + 0.38 * mel / (np.max(np.abs(mel)) + 1e-9)
    dry = np.stack([mono * 0.98 + 0.06 * plk / (np.max(np.abs(plk)) + 1e-9), mono * 0.98 + 0.06 * mel / (np.max(np.abs(mel)) + 1e-9)], 1)
    wet = reverb(mono, rng)
    mix = 0.62 * dry + 0.55 * wet / (np.max(np.abs(wet)) + 1e-9) * np.max(np.abs(dry))
    mix = highpass(mix[: int(total * SR)], 50)
    fade = int(2.5 * SR)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 2
    mix *= 0.89 / np.max(np.abs(mix))
    return mix, total, timings


def main():
    out, lines = sys.argv[1], int(sys.argv[2])
    seed = int(sys.argv[sys.argv.index('--seed') + 1]) if '--seed' in sys.argv else 7
    if not 1 <= lines <= 60:
        sys.exit('lines must be 1-60')
    mix, total, timings = compose(lines, seed)
    pcm = (mix * 32767).astype('<i2')
    with wave.open(out, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(json.dumps({'seconds': round(total, 2), 'timings': timings}))


if __name__ == '__main__':
    main()

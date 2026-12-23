"""Joins chosen stretches of one recording so they sound sung straight through (owner, 2026-12-23).

  python -I splice.py in.wav out.wav plan.json      (in.wav: 16-bit stereo; plan: {"cuts": [[a, b], ...]})

Stretches that touch are kept as one. At every other join the leaving and entering points are nudged (±0.7 s) to
where the two sides of the accompaniment match best and the voice is quietest, levels are matched, and the two
are overlapped with an equal-power crossfade, so the sound never drops out. Prints where each stretch landed:
{"parts": [{"a": source start, "b": source end, "at": output time of a}], "joins": [...]}.
"""
import json, sys, wave
import numpy as np

FADE = 0.7      # seconds of overlap at a join
SEARCH = 0.7    # how far a join point may move
WIN = 0.9       # seconds compared either side of a join

src, dst, plan = sys.argv[1:4]
w = wave.open(src)
rate, ch = w.getframerate(), w.getnchannels()
x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32).reshape(-1, ch) / 32768
mono = x.mean(axis=1)

HOP, N = int(rate * 0.025), 2048
edges = np.unique(np.geomspace(3, 420, 33).astype(int))


def feats(t0, t1):
    """Log band energies, one row per 25 ms, between t0 and t1."""
    i0, i1 = int(t0 * rate), int(t1 * rate)
    rows = []
    for i in range(i0, i1, HOP):
        s = mono[max(0, i - N // 2): max(0, i - N // 2) + N]
        s = np.pad(s, (0, N - len(s)))
        m = np.abs(np.fft.rfft(s * np.hanning(N)))
        rows.append([np.log1p(m[a:b].sum()) for a, b in zip(edges[:-1], edges[1:])])
    return np.array(rows)


def rms(t0, t1):
    s = mono[int(t0 * rate):int(t1 * rate)]
    return float(np.sqrt(np.mean(s * s)) + 1e-6)


def join(out_at, in_at):
    """Best (leave, enter) pair near the asked points."""
    steps = np.arange(-SEARCH, SEARCH + 1e-9, 0.025)
    fa = {d: feats(out_at + d - WIN, out_at + d + WIN) for d in steps}
    fb = {d: feats(in_at + d - WIN, in_at + d + WIN) for d in steps}
    unit = lambda f: (f - f.mean(axis=0)).ravel() / (np.linalg.norm((f - f.mean(axis=0)).ravel()) + 1e-9)
    ua, ub = {d: unit(f) for d, f in fa.items()}, {d: unit(f) for d, f in fb.items()}
    typical = rms(out_at - 5, out_at + 5)
    best = None
    for da in steps:
        for db in steps:
            m = min(len(ua[da]), len(ub[db]))
            score = float(ua[da][:m] @ ub[db][:m])
            score -= 0.25 * (rms(out_at + da - 0.15, out_at + da + 0.15) + rms(in_at + db - 0.15, in_at + db + 0.15)) / typical
            score -= 0.12 * (abs(da) + abs(db))
            if best is None or score > best[0]:
                best = (score, out_at + float(da), in_at + float(db))
    return best


cuts = []
for a, b in json.load(open(plan))['cuts']:
    if cuts and abs(a - cuts[-1][1]) < 0.05:
        cuts[-1][1] = b
    else:
        cuts.append([float(a), float(b)])

joins = []
for k in range(len(cuts) - 1):
    score, cuts[k][1], cuts[k + 1][0] = join(cuts[k][1], cuts[k + 1][0])
    joins.append({'out': round(cuts[k][1], 3), 'in': round(cuts[k + 1][0], 3), 'match': round(score, 3)})

half = int(FADE / 2 * rate)
ramp = np.linspace(0, np.pi / 2, 2 * half, dtype=np.float32)[:, None]
first = int(cuts[0][0] * rate)
out = x[first:int(cuts[0][1] * rate) + half].copy()
parts = [{'a': cuts[0][0], 'b': cuts[0][1], 'at': 0.0}]
length = int(cuts[0][1] * rate) - first  # output samples up to the current join point
gain = 1.0
for k in range(1, len(cuts)):
    a, b = cuts[k]
    # match the level across the join, easing back to the recording's own level over the stretch
    g = float(np.clip(gain * rms(cuts[k - 1][1] - 1.5, cuts[k - 1][1]) / rms(a, a + 1.5), 0.7, 1.4))
    seg = x[int(a * rate) - half:int(b * rate) + (half if k < len(cuts) - 1 else 0)].copy()
    seg *= np.linspace(g, 1.0, len(seg), dtype=np.float32)[:, None]
    tail = out[length - half:length + half] * np.cos(ramp)
    head = seg[:2 * half] * np.sin(ramp)
    out = np.concatenate([out[:length - half], tail + head, seg[2 * half:]])
    parts.append({'a': a, 'b': b, 'at': length / rate})
    length += int(b * rate) - int(a * rate)
    gain = 1.0

n = int(0.05 * rate)
out[:n] *= np.linspace(0, 1, n, dtype=np.float32)[:, None]
o = wave.open(dst, 'wb')
o.setnchannels(ch); o.setsampwidth(2); o.setframerate(rate)
o.writeframes((np.clip(out, -1, 1) * 32767).astype(np.int16).tobytes())
o.close()
print(json.dumps({'parts': parts, 'joins': joins, 'seconds': len(out) / rate}))

"""
An AI-sung track for the Post tab: the poem's lines (straight from the archive) sung by the open ACE-Step model
on a free Hugging Face Space, then each line's start time found with a local Whisper transcription.
Writes <outdir>/song.flac and <outdir>/timings.json (one start time per poem line, seconds from the song's start).

    ~/.local/tts-venv/bin/python social/instagram/voicepost.py <poem-slug> <outdir> ["style"] [seed] [seconds]
The voice is generated and must be labelled as AI. It is a style, never a copy of a real singer.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sing  # noqa: E402
from song import match_line, transcribe  # noqa: E402

STYLE = ('Sufi kafi, Punjabi devotional folk, slow and soulful, expressive male vocal with long melismatic phrases, '
         'harmonium, tabla, dholak, tanpura drone, live mehfil feel')


def main():
    slug, out = sys.argv[1], Path(sys.argv[2])
    style = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] else STYLE
    seed = sys.argv[4] if len(sys.argv) > 4 else '7'
    secs = float(sys.argv[5]) if len(sys.argv) > 5 else 90
    out.mkdir(parents=True, exist_ok=True)
    poem = sing.front(sing.ROOT / 'src/content/poems' / f'{slug}.md')
    blocks, n = [], 0
    for v in poem['verses']:
        n += not v.get('refrain')
        blocks.append({'tag': '[Chorus]' if v.get('refrain') else f'[Verse {n}]', 'lines': [l.strip() for l in v['text'].split('\n') if l.strip()]})
    ours = [l for b in blocks for l in b['lines']]
    lyrics = '\n\n'.join(b['tag'] + '\n' + '\n'.join(sing.sing_text(l) for l in b['lines']) for b in blocks)
    if not (out / 'song.flac').exists():
        sing.generate({'voice': {'style': style, 'seed': seed, 'lang': 'ur', 'duration': secs}}, lyrics, out)
    length = sing.song_length(out / 'song.flac')
    units = transcribe(out / 'song.flac', length)
    sung = sing.parse_lrc((out / 'song.lrc').read_text())
    after, times, report = 0.0, [], []
    for i, l in enumerate(ours):
        words = [{'text': w} for w in l.split()]
        lrc = sung[i][0] if i < len(sung) else None
        ok = lrc is not None and lrc >= after - 0.5
        score, m = match_line({'words': words}, units, max(after, lrc - 6) if ok else after, False, lrc + 6 if ok else 1e9)
        if m and score >= 0.4:
            t0, t1 = m['start'], m['end']; how = 'whisper'
        elif ok:
            t0, t1 = lrc, lrc + len(words); how = 'stamp'
        else:
            t0, t1, how = None, after, 'missing'
        times.append(None if t0 is None else round(t0, 2))
        report.append(f'{score:.2f} {how:7s} {t0 if t0 is None else round(t0,1)} {l}')
        after = t1
    (out / 'timings.json').write_text(json.dumps({'length': length, 'times': times, 'report': report}, ensure_ascii=False, indent=1))
    print('\n'.join(report)); print('length', length)


if __name__ == '__main__':
    main()

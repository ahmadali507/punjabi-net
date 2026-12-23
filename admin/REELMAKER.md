# Reel maker: how to make one reel

The owner picked a contender on the dashboard's Post tab. Make that one reel and leave it **waiting for the
owner's approval**. Never publish, never schedule, never commit or push, never touch another post.
`brief.json` in your working folder (`WORK`) says which contender, which kind (`song` or `story`) and where the
tools are. Write everything to `WORK`. The runner deletes the folder afterwards. Recordings and videos are never
kept or committed.

When you are done, write `WORK/result.json`:
`{"post_id": 14, "summary": "2–3 plain sentences for the owner: what the reel shows and which recording", "source": "URL of the recording"}`
If it cannot be done well, write `{"error": "plain reason for the owner"}` instead. Write the error rather than ship
something poor.

## Rules that always hold

- **Recording**: the real recording by the named singer: a famous **Pakistani** singer (Abida Parveen, Nusrat Fateh
  Ali Khan, Pathanay Khan, Ghulam Ali, Alam/Arif Lohar, Noor Jehan, Reshma…). Never Indian or Sikh singers,
  never covers, remixes or AI voices.
  - Never download from YouTube: it is blocked here and the owner said not to.
  - Use SoundCloud through yt-dlp: `yt-dlp "scsearch8:<title> <singer>" --flat-playlist --print "%(duration)s | %(title)s | %(url)s"`,
    then `yt-dlp -f bestaudio -o WORK/dl/song.%(ext)s <url>`. Other public sites (archive.org…) are fine too.
  - Prefer full-length tracks over 30 s previews.
- **No line is sung more than twice** in any reel (owner, 2026-12-23). Trim the singer's repetitions out of the
  audio. Listing a line once while it is heard three or four times still breaks the rule: check by transcribing the
  finished video.
- **Text = what is sung.** Show the words the singer actually sings, in Shahmukhi, with Roman Punjabi and (for
  songs) a short English meaning. Don't skip lines because the wording differs from the archive; show the sung
  wording. The archive poem itself is never changed.
- **Timing**: find where lines are sung with faster-whisper (small model, language `ur`; `pa` gives garbage):
  ```
  ~/.local/tts-venv/bin/python -I -c "
  from faster_whisper import WhisperModel
  m = WhisperModel('small', device='cpu', compute_type='int8')
  segs, _ = m.transcribe('WORK/dl/song.m4a', language='ur', vad_filter=True)
  for s in segs: print(f'{s.start:7.1f} {s.end:7.1f} {s.text}')"
  ```
  Whisper's words are approximate. Use them to find the times, and take the text from the archive poem (in
  `src/content/poems/`) as it is actually sung. Check any doubtful spot by cutting it out with ffmpeg and
  transcribing just that part.
- **Tools**:
  - ffmpeg and ffprobe: `~/.local/tools/bin/ffmpeg` and `~/.local/tools/bin/ffprobe`;
  - Node: `node` (run scripts from the repo root);
  - environment: always set `FFMPEG=~/.local/tools/bin/ffmpeg`.

## Kind: song (a sung kalam with its meaning)

This is the simple reel format of 2026-12-21, carrying **the whole poem** (owner, 2026-12-23): every line of the
archive poem that the singer sings, each heard once or at most twice, spliced together from anywhere in the
recording. Skip other poets' couplets that the singer mixes in, and long alaap. About 45–150 s (never over 180).
It opens on a sung line; each line shows Shahmukhi (lit as a whole while sung), Roman and a short English meaning;
it ends on the follow card. Read `admin/makereel.mjs` and `admin/reelv2.mjs` first.

1. Download the recording and transcribe it.
2. List every sung line with its start time in the source recording: `[t, shahmukhi, verse, refrain, roman, english]`.
   - `verse`: the couplet number.
   - `refrain`: true for the refrain.
   - `english`: one short, plain line of meaning, not a word-for-word gloss.
3. Write `WORK/spec.json`:
   ```json
   {"slug": "<brief.slug>", "src": "WORK/dl/song.m4a", "singer": "<singer>", "schedule": false,
    "cuts": [[a, b], …], "card_cut": [a, b], "lines": [[t, "…", 1, false, "…", "…"], …]}
   ```
   - It must sound **sung straight through** (owner, 2026-12-23). Use as few, as long stretches as you can: keep
     continuous singing together and join only at the end of a sung phrase, into the start of one, ideally at the
     same point of the rhythm. `admin/splice.py` (run by makereel) blends the joins and may move them by 0.7 s.
   - `cuts`: the stretches to keep, in the poem's order; cut at breaths, one singing of each phrase (two at most).
   - `card_cut`: about 3.5 s of music with no singing (often the intro), played under the follow card.
   - Times are seconds in the source recording.
4. Run `FFMPEG=… node admin/makereel.mjs WORK/spec.json`. It prints `{id, …}` and leaves the post as a draft.
5. Check the result:
   - take frames from `~/.local/share/punjabii-admin/posts/<id>/video.mp4` at several times and look at them;
   - make sure the sung line on screen matches what is heard at that moment.
   If something is off, fix the spec and re-cut with `"post": <id>` in the spec.
6. Leave the caption empty: the dashboard fills in the house caption, with the poet, the singer and a question.

## Kind: story (a folk tale: narrator ↔ the real song, over drawn scenes)

This is the owner's model reel (@subcontinentdecoded): a narrator tells the tale in Urdu. At 2 key moments the
narration stops and the real song comes up at full volume on its famous line, shown in Shahmukhi with Roman. Under
the narration the same song plays low. Look at `admin/stories/example-tere-ishq-nachaya.json`: it is the
approved example (Bulleh Shah dancing to win back his murshid, with Abida Parveen). Copy its shape and its quality.
Read `admin/storyreel2.mjs`, `admin/storyart.mjs` and `admin/uplift.mjs`.

1. **Script** (`WORK/beats.json`: `[{id, ur, head}]`). Write 7–9 narration beats in Urdu, each 1–3 short
   sentences (6–10 s spoken), and pause with `...`.
   - The first beat is the hook: a paradox or a question that makes a listener stay ("She knew the pot was
     unbaked... and still she stepped into the river."). No "once upon a time".
   - Write like a qissa-khawan for adults: concrete details (places, names, objects), no moralising, no childish
     words. The owner rejected a childish script once.
   - Keep to the tale as Punjab tells it. Where versions differ, say "کہتے ہیں". Never invent historical facts.
   - The last beat lands the meaning in one line.
   - `head`: a short Roman Urdu headline (2–5 words) shown at the top while the beat plays.
2. **Voice**: `node admin/uplift.mjs WORK/beats.json WORK/beats` writes the WAVs and their lengths. Listen-check by
   transcribing one WAV with whisper if unsure.
3. **Song moments** (no line sung more than twice across the whole reel): pick 2 (at most 3) stretches of 7–15 s where the famous line is sung clearly. The first
   comes after beat 2 as the hook payoff, the last near the end. Give their source times
   `song: [from, to]` and `lines: [{at, sung, roman}]` (`at`: seconds into the moment).
4. **Scenes**: write `WORK/scenes.mjs`:
   ```js
   import { kit } from '/home/azureuser/.t3/projects/punjabi-net/admin/storyart.mjs';
   const { W, H, lg, rg, NIGHT, DUSK, skyline, lights, jali, rays, petals, floor, shadow, person, crowd } = kit;
   export const scenes = { '<tale>-<name>': (u) => `…svg…`, … };
   ```
   - Make one scene per beat or song moment (re-using a scene is fine), 1080×1920, in a flat illustrated style:
     deep purple and dusk skies, amber light, simple shapes.
   - Figures are faceless and seen from behind or in silhouette (`person()`): never draw faces or fingers.
   - Animation classes `.tw` (twinkle), `.ray`, `.petal`, `.sway`, `.bob`, `.shim`, `.drift`, `.wave` are
     available (see `storyscenes.mjs` and `storyart.mjs` for examples).
   - Name every scene with the tale's prefix.
5. **story.json**: like the example, with `"art": ["WORK/scenes.mjs"]` (absolute path), `"song"` (absolute path),
   `title`, `label` (the song's Roman title), `credit` ("Kalam: <poet> · Voice: <singer>"), `speed` 1.1, `tail`
   about 4.5, `beats`.
6. **Check before the full render**:
   - `FFMPEG=… node admin/storyreel2.mjs WORK/story.json WORK/out.mp4 WORK/stills` writes stills (not a video);
   - look at the stills: text readable, figures right, nothing broken; fix and repeat;
   - then render without the stills folder (takes ~6 min).
7. **Check the video**:
   - frames at each song moment and at the end card;
   - `ffmpeg -ss <t> -t <d> -i out.mp4 -af ebur128 -f null -` for narration and song stretches: the narration
     should be about −15 LUFS and the song moments 1–3 dB louder.
8. **Queue it for approval**:
   ```
   node admin/storypost.mjs WORK/out.mp4 '{"title":"<hook line> | <Tale>","caption":"…","link":"https://punjabii.net<brief.link>","tags":[…],"teller":"<poet>"}' --draft
   ```
   It prints `post <id>`.
   - Caption: line 1 `<Tale> | <Shahmukhi>`; line 2 the hook in one human sentence; then
     `Kalam of Sufi poet: <poet>` and `Sung in the melodious voice of legendary artist: <singer>`;
   - end with a question to the viewer, then 2–3 hashtags.

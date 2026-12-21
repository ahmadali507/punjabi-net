/** The Post tab: candidates, then one post at a time through audio, timing, preview and approval. */
import { esc, num, head, panel, callout, dateTime, status } from './ui.mjs';
import { ZONE_LABEL } from './ui.mjs';
import { sectionHead } from './searchpage.mjs';
import { seed, all, get, poem, step, json, suggestCaption, cleanTimings, waitHours, MAX_SECONDS, youtubeTitle, reelLines, hasYtCut, reelKind } from './posts.mjs';
import { connection } from './db.mjs';
import { seedPicks, picks } from './picks.mjs';
import { upcoming } from './postschedule.mjs';

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const STEP = {
  audio: ['off', 'needs audio'], timing: ['off', 'needs line timing'], render: ['off', 'ready to render'], rendering: ['warn', 'rendering…'],
  approve: ['warn', 'waiting for your approval'], scheduled: ['ok', 'approved, posts this evening'], publishing: ['warn', 'posting…'], posted: ['ok', 'posted'], failed: ['error', 'something failed'],
};
const form = (action, id, label, { cls = 'btn', extra = '' } = {}) => `<form method="post" action="/post/act" class="inline"><input type="hidden" name="action" value="${action}"><input type="hidden" name="id" value="${id}">${extra}<button class="${cls}" type="submit">${esc(label)}</button></form>`;


const KIND = { song: 'Sung kalam', story: 'Folk tale' };
const PKT_DAY = (ms) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' });
const PKT_TIME = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' });

function schedulePanel() {
  const rows = upcoming(4).map((u) => `<tr><td>${esc(PKT_DAY(u.at))}</td><td>${esc(PKT_TIME(u.at))}${u.pinned ? ' <small>(your time)</small>' : ''}</td><td>${esc(KIND[u.kind])}</td>
<td>${u.post ? `<a href="/post?id=${u.post.id}" dir="auto">${esc(u.post.title)}</a>` : `${status('warn')} <span>nothing approved yet — <a href="#picks">pick one</a> or approve a made one</span>`}</td></tr>`).join('');
  return panel('Coming up', `<div class="scroll"><table class="sched"><thead><tr><th>Day</th><th>Time (PKT)</th><th>Kind</th><th>Reel</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="quiet">If a turn has no approved reel of its kind, nothing is posted that day.</p>`);
}

const PICK_STATE = { open: '', chosen: ['warn', 'picked: waiting for the reel maker'], making: ['warn', 'being made now (30–90 min)'], made: ['ok', 'made: watch and approve it below'], failed: ['error', 'could not be made'] };
function pickCard(k) {
  const st = PICK_STATE[k.status];
  const act = (action, label, cls = 'btn') => `<form method="post" action="/post/pick" class="inline"><input type="hidden" name="id" value="${k.id}"><input type="hidden" name="action" value="${action}"><button class="${cls}" type="submit">${esc(label)}</button></form>`;
  const buttons = k.status === 'open' || k.status === 'failed'
    ? `<form method="post" action="/post/pick" class="pick-form"><input type="hidden" name="id" value="${k.id}"><input type="hidden" name="action" value="choose"><input type="text" name="note" placeholder="Note for the maker (optional)" aria-label="Note for the maker"><button class="btn primary" type="submit">${k.status === 'failed' ? 'Try again' : 'Make this reel'}</button></form>${act('drop', 'Not this one')}`
    : k.status === 'chosen' ? act('cancel', 'Cancel') : k.status === 'made' && k.post_id ? `<a class="btn primary" href="/post?id=${k.post_id}">Watch and approve</a>` : '';
  return `<li class="pickcard"><div class="pc-title">${esc(k.title)} <span dir="rtl" lang="pnb">${esc(k.title_pa)}</span></div>
<div class="pc-meta">${esc(k.poet)} · ${esc(k.singer)}</div><p>${esc(k.pitch)}</p>
${st ? `<p>${status(st[0])} <span>${esc(st[1])}</span></p>` : ''}${k.note && k.status !== 'open' ? `<p class="quiet">${esc(k.note)}</p>` : ''}
<div class="row">${buttons}</div></li>`;
}

function picksPanel() {
  seedPicks();
  const col = (kind, blurb) => { const list = picks(kind).filter((k) => k.status !== 'made' || !all().some((p) => p.id === k.post_id && p.status === 'posted')); return `<div><h3>${esc(KIND[kind])}s</h3><p class="quiet">${blurb}</p><ul class="picklist">${list.map(pickCard).join('')}</ul></div>`; };
  return `<section class="panel" id="picks"><div class="panel-head"><h2>Pick the next reels</h2><span class="note">You choose; I make it and put it here for you to approve</span></div>
<div class="pickcols">${col('song', 'A famous kalam in the singer’s own recording, about a minute, with Roman and English under each line.')}${col('story', 'The narrator tells the tale; the real song comes up on its key lines; drawn scenes.')}</div></section>`;
}

function list() {
  const rows = all();
  const wait = waitHours();
  const cards = rows.map((p) => {
    if (reelKind(p) === 'story') {
      const [st, word] = STEP[step(p)] ?? ['off', p.status];
      return `<li class="postcard"><div class="pc-main"><div class="pc-title" dir="auto">${esc(p.title)}</div>
<div class="pc-meta">Folk tale · narrated, with the song${p.post_at ? ` · set for ${esc(dateTime(p.post_at))} ${ZONE_LABEL}` : ''}</div></div>
<div class="pc-side">${status(st)} <span>${esc(word)}</span>${p.posted_at ? `<small>${esc(dateTime(p.posted_at))} ${ZONE_LABEL}</small>` : ''}<a class="btn${step(p) === 'posted' ? '' : ' primary'}" href="/post?id=${p.id}">${step(p) === 'posted' ? 'View' : 'Open'}</a></div></li>`;
    }
    let src; try { src = poem(p.poem); } catch { return ''; }
    const [st, word] = STEP[step(p)] ?? ['off', p.status];
    const first = src.lines.slice(0, 2).map((l) => l.text).join(' ، ');
    return `<li class="postcard"><div class="pc-main"><div class="pc-title" dir="auto">${esc(p.title)}</div>
<div class="pc-meta">${esc(p.poet_en)} · ${esc(src.formEn)} · ${num(src.lines.length)} lines</div>
<div class="pc-first" dir="auto">${esc(first)}</div></div>
<div class="pc-side">${status(st)} <span>${esc(word)}</span>${p.posted_at ? `<small>${esc(dateTime(p.posted_at))} ${ZONE_LABEL}</small>` : ''}<a class="btn${step(p) === 'posted' ? '' : ' primary'}" href="/post?id=${p.id}">${step(p) === 'posted' ? 'View' : 'Open'}</a></div></li>`;
  }).join('');
  return [
    head('Post to YouTube and Instagram', 'One reel every two days, taking turns: a sung kalam with its meaning, then a Punjabi folk tale told with the song.'),
    schedulePanel(),
    picksPanel(),
    sectionHead('Reels', 'Approved reels go out in the evening window: 6–7 pm (PKT) for four days, then 8–9 pm, then 10–11 pm, then back to 6 pm. YouTube and Instagram get the same reel. Open one to watch it, change the caption, approve it, or hold it back.'),
    `<ul class="postlist">${cards}</ul>`,
  ].join('\n');
}

function storyDetail(p) {
  const st = step(p);
  const results = json(p.results, {});
  const parts = [`<p><a href="/post">← All posts</a></p>`, head(p.title, 'Folk tale · narrated, with the song')];
  if (p.error) parts.push(callout('Something went wrong', `<p>${esc(p.error)}</p>`, 'warn'));
  if (st === 'posted') {
    parts.push(panel('Posted', `<ul class="cons">${Object.entries(results).map(([k, v]) => `<li>${status('ok')}<span class="name">${k === 'youtube' ? 'YouTube' : 'Instagram'}</span><small>${v.url ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.url)}</a>` : esc(v.id)}</small></li>`).join('')}</ul><p class="quiet">${esc(dateTime(p.posted_at))} ${ZONE_LABEL}. The video has been deleted from the server.</p>`));
    return parts.join('\n');
  }
  if (p.video) parts.push(panel('Watch', `<video controls playsinline preload="metadata" class="preview" src="/post/${p.id}/video"></video>`));
  if (st === 'scheduled') {
    parts.push(panel('Approved', `<p class="lede">${p.post_at ? `Set to go out ${esc(dateTime(p.post_at))} ${ZONE_LABEL}.` : 'It goes out on the next folk-tale turn.'}</p>${form('unschedule', p.id, 'Take it back out of the queue')}`));
  } else if (p.video) {
    parts.push(panel('Caption and approval', `<form method="post" action="/post/act" class="stack-form"><input type="hidden" name="id" value="${p.id}">
<label for="caption">Caption (Instagram) and the top of the YouTube description</label>
<textarea id="caption" name="caption" rows="7" dir="auto">${esc(p.caption ?? '')}</textarea>
<p class="quiet">YouTube title: <bdi><b>${esc(`${p.title} #Shorts`.slice(0, 100))}</b></bdi></p>
<input type="hidden" name="pf" value="youtube"><input type="hidden" name="pf" value="instagram">
<label class="chk strong"><input type="checkbox" name="approve" value="1" required> I have watched the video and approve posting it.</label>
<div class="row"><button class="btn" type="submit" name="action" value="caption">Save caption only</button><button class="btn primary" type="submit" name="action" value="schedule">Approve for its turn</button></div></form>`));
  }
  return parts.join('\n');
}

function detail(p) {
  if (reelKind(p) === 'story') return storyDetail(p);
  const src = poem(p.poem);
  const st = step(p);
  const times = json(p.timings, []);
  const secs = p.audio_secs ? Math.min(MAX_SECONDS, (p.a_to ?? p.audio_secs) - (p.a_from ?? 0)) : null;
  const busy = st === 'rendering' || st === 'publishing';
  const results = json(p.results, {});
  const platforms = json(p.platforms, []);
  const ready = ['approve', 'failed'].includes(st) && p.video;
  const yt = connection('youtube')?.status === 'ok', igc = connection('instagram')?.status === 'ok';
  const wait = waitHours();

  const shown = reelLines(p, src);
  const lines = src.lines.map((l, i) => `<li class="tl" data-i="${i}"><span class="tl-t"><input type="text" inputmode="decimal" aria-label="Line ${i + 1} starts at (seconds)" value="${times[i] == null ? '' : times[i]}" placeholder="–"></span><input class="tl-x${shown[i].sungEdit ? ' edited' : ''}" type="text" dir="rtl" lang="pnb" aria-label="Line ${i + 1} as sung" data-orig="${esc(l.text)}" value="${esc(shown[i].text)}"><button type="button" class="btn small" data-skip="${i}" title="Leave this line out">✕</button></li>`).join('');

  const parts = [];
  parts.push(`<p><a href="/post">← All posts</a></p>`);
  parts.push(head(p.title, `${p.poet_en} · ${src.formEn}`));
  if (p.error) parts.push(callout('Something went wrong', `<p>${esc(p.error)}</p>`, 'warn'));
  if (st === 'posted') {
    parts.push(panel('Posted', `<ul class="cons">${Object.entries(results).map(([k, v]) => `<li>${status('ok')}<span class="name">${k === 'youtube' ? 'YouTube' : k === 'manual' ? 'Posted by hand' : 'Instagram'}</span><small>${v.url ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.url)}</a>` : esc(v.id)}${v.privacy && v.privacy !== 'public' ? ` · <b>${esc(v.privacy)}</b>: open YouTube Studio and set it to Public` : ''}</small></li>`).join('')}</ul><p class="quiet">${esc(dateTime(p.posted_at))} ${ZONE_LABEL}. The video and audio files have been deleted from the server.</p>`));
    return parts.join('\n');
  }

  // 1 audio (a finished reel keeps only its video: the source recording is deleted once the reel is made)
  if (!p.audio && p.video) parts.push(panel('1 · Audio', `<p class="lede">Made from ${p.singer ? `${esc(p.singer)}'s recording` : 'the recording you sent'}. The recording was deleted from the server once the reel was rendered; only the video is kept, until it is posted.</p>
<div class="field"><label for="singer">Sung by (shown in the caption)</label><div class="row"><input id="singer" type="text" value="${esc(p.singer)}" data-post="${p.id}" data-field="singer"><button type="button" class="btn" id="save-singer">Save</button></div></div>`));
  else parts.push(panel('1 · Audio', `
<p class="lede">Upload the audio you picked (mp3, m4a, wav). Use a recording you may publish; recordings by commercial labels can get the video muted or blocked.</p>
<div class="field"><label for="singer">Sung by (shown in the caption; leave empty if not a singer)</label><div class="row"><input id="singer" type="text" value="${esc(p.singer)}" data-post="${p.id}" data-field="singer"><button type="button" class="btn" id="save-singer">Save</button></div></div>
${p.tap ? `<p class="quiet">Tap-along mode: the video is silent and ${esc(mmss(p.a_to))} long. You add the song in Instagram or YouTube when you post.</p>` : ''}
${p.audio && !p.tap ? `<audio id="player" controls preload="auto" src="/post/${p.id}/audio"></audio>
<p class="quiet">${esc(mmss(p.audio_secs))} long. The video will use from <b>${esc(mmss(p.a_from ?? 0))}</b> to <b>${esc(mmss(p.a_to ?? p.audio_secs))}</b> (${esc(mmss(secs))}, at most 3:00).</p>
<div class="row"><label>Start at (seconds)<input id="a-from" type="text" inputmode="decimal" value="${p.a_from ?? 0}"></label><label>End at (seconds)<input id="a-to" type="text" inputmode="decimal" value="${Math.round(p.a_to ?? p.audio_secs)}"></label><button type="button" class="btn" id="save-range">Save range</button></div>`
  : p.tap ? '' : '<p class="quiet">No audio yet.</p>'}
<div class="row"><input id="audio-file" type="file" accept="audio/*,video/mp4"><button type="button" class="btn ${p.audio ? '' : 'primary'}" id="upload-audio">${p.audio && !p.tap ? 'Replace audio' : 'Upload audio'}</button><span id="upload-state" class="quiet"></span></div>
<hr><p class="lede"><b>Or: a soft symphony, no singing.</b> I compose an original instrumental piece (strings, cello, harp, flute) for this poem, time every line to it and render the video in one go. Nothing to license. Each press makes a new piece.</p>
${p.note === 'symphony' ? '<p class="quiet">The audio now is a symphony made for this poem.</p>' : ''}
<div class="row">${form('symphony', p.id, p.note === 'symphony' ? 'Make a different symphony' : 'Make a symphony and render', { cls: `btn${p.audio ? '' : ' primary'}` })}</div>
<hr><p class="lede"><b>Or: tap along, no audio file.</b> Play the song on your phone or computer and tap each line as it starts. The video comes out silent and timed to that song. You then add the same song from Instagram's or YouTube's own music library when you post by hand, and the app credits the singer.</p>
<div class="row"><label>Length of the part you will use (seconds)<input id="tap-length" type="text" inputmode="numeric" value="${p.tap ? Math.round(p.a_to) : 60}"></label><button type="button" class="btn ${p.tap ? '' : 'primary'}" id="use-tap">${p.tap ? 'Change length' : 'Use tap-along'}</button></div>`, { cls: 'postpanel' }));

  // 2 timing
  if (p.audio || json(p.script, []).length) {
    const script = json(p.script, []);
    if (script.length) parts.push(panel('2 · Lines as sung', `<p class="lede">This reel follows the singer's own order, refrains and repeats included. Each line shows from the moment it is sung, in the words that are sung.</p>
<ol class="timeline-edit">${[...script].sort((a, b) => a.t - b.t).map((l) => `<li class="tl"><span class="tl-t">${esc(mmss(l.t))}</span><span class="tl-x" dir="rtl">${esc(l.text)}</span></li>`).join('')}</ol>`));
    else parts.push(panel('2 · When each line starts', `
<p class="lede">${p.tap ? 'Press <b>Start the clock</b> at the same moment you press play on the song, then press <b>Next line</b> (or the space bar) as each line starts being sung.' : 'Press play, then press <b>Next line</b> (or the space bar) at the moment each line starts being sung.'} Edit any time by hand, or press ✕ to leave out a line the singer does not sing. If the singer's words differ from the poem, change the line's words to what is sung: the video shows them as sung, and the poem in the archive stays as it is.</p>
<div class="row">${p.tap ? '<button type="button" class="btn" id="clock-start">Start the clock</button><button type="button" class="btn" id="clock-stop">Stop</button>' : ''}<button type="button" class="btn primary" id="tap">Next line starts now</button><button type="button" class="btn" id="undo">Undo last</button><button type="button" class="btn" id="clear">Clear all</button><span id="clock" class="quiet">0:00</span></div>
<ol class="timeline-edit" id="lines" data-post="${p.id}" data-start="${p.a_from ?? 0}">${lines}</ol>
<div class="row"><button type="button" class="btn primary" id="save-times">Save timing</button><span id="times-state" class="quiet"></span></div>`));
  }

  // 3 preview
  const hasYt = hasYtCut(p.id);
  if ((p.audio || p.video) && st !== 'timing') {
    parts.push(panel('3 · Preview', `${busy && st === 'rendering' ? `<p>Rendering the video… this takes a couple of minutes. This page refreshes by itself.</p><meta http-equiv="refresh" content="8">`
      : p.video ? `${hasYt ? '<p><b>Instagram</b>: with the singing</p>' : ''}<video controls playsinline preload="metadata" class="preview" src="/post/${p.id}/video"></video><p class="quiet">${esc(mmss(p.video_secs))} · 1080×1920</p>${hasYt ? `<p><b>YouTube</b>: the same lines over our own symphony, no singing</p><video controls playsinline preload="metadata" class="preview" src="/post/${p.id}/ytvideo"></video>` : ''}` : '<p class="quiet">Not rendered yet.</p>'}
${busy && st === 'rendering' || !p.audio ? '' : form('render', p.id, p.video ? 'Render again (after changing timing or audio)' : 'Render the video', { cls: `btn${p.video ? '' : ' primary'}` })}`));
  }

  // 4 caption + approve
  if (ready && p.tap) {
    const cap = p.caption || suggestCaption(p);
    parts.push(panel('4 · Post by hand', `
<p class="lede">The video is silent. Download it, open Instagram or YouTube on your phone, add the <b>same song from the app's music library</b> (start it at the same point you tapped from), paste this caption, and post.</p>
<p><a class="btn primary" href="/post/${p.id}/video?dl=1">Download the video</a></p>
<form method="post" action="/post/act" class="stack-form"><input type="hidden" name="id" value="${p.id}">
<label for="caption">Caption (copy it, it names the poet and the singer)</label>
<textarea id="caption" name="caption" rows="5" dir="auto">${esc(cap)}</textarea>
<p class="quiet">YouTube title: <bdi><b>${esc(youtubeTitle(p))}</b></bdi></p>
<div class="row"><button class="btn" type="submit" name="action" value="caption">Save caption</button><button class="btn primary" type="submit" name="action" value="handposted">I posted it. Delete the video from the server.</button></div></form>`));
  } else if (st === 'scheduled') {
    parts.push(panel('4 · Approved', `<p class="lede">Approved. It goes out in the next evening window (Pakistan time) to ${esc(platforms.join(' + '))}.</p>${form('unschedule', p.id, 'Take it back out of the queue')}`));
  } else if (ready || st === 'publishing') {
    const cap = p.caption || suggestCaption(p);
    parts.push(panel('4 · Caption and approval', `
<form method="post" action="/post/act" class="stack-form">
<input type="hidden" name="id" value="${p.id}">
<label for="caption">Caption (Instagram) and the top of the YouTube description</label>
<textarea id="caption" name="caption" rows="5" dir="auto">${esc(cap)}</textarea>
<p class="quiet">YouTube title: <bdi><b>${esc(youtubeTitle(p))}</b></bdi></p>
<fieldset><legend>Post to</legend>
<label class="chk"><input type="checkbox" name="pf" value="youtube" ${platforms.includes('youtube') && yt ? 'checked' : ''} ${yt ? '' : 'disabled'}> YouTube Short${yt ? '' : ' (not linked)'}</label>
<label class="chk"><input type="checkbox" name="pf" value="instagram" ${platforms.includes('instagram') && igc ? 'checked' : ''} ${igc ? '' : 'disabled'}> Instagram Reel${igc ? '' : ' (not linked)'}</label></fieldset>
<p class="quiet">YouTube: videos uploaded by a new, unverified app start as <b>Private</b>. If that happens, I will say so here, and you set it to Public once in YouTube Studio.</p>
${wait > 0 ? `<label class="chk"><input type="checkbox" name="force" value="1"> Post anyway (the last post was less than a day ago)</label>` : ''}
<label class="chk strong"><input type="checkbox" name="approve" value="1" required> I have watched the video and approve posting it.</label>
<div class="row"><button class="btn" type="submit" name="action" value="caption">Save caption only</button><button class="btn primary" type="submit" name="action" value="schedule" ${busy ? 'disabled' : ''}>Approve for this evening</button><button class="btn" type="submit" name="action" value="publish" ${busy ? 'disabled' : ''}>Approve and post now</button></div>
<p class="quiet">“Approve for this evening” queues it: one approved video goes out each evening, oldest first, at a different minute inside the window (6–7, 8–9 or 10–11 pm PKT, moving every four days).</p>
</form>${st === 'publishing' ? '<p>Posting… this page refreshes by itself.</p><meta http-equiv="refresh" content="8">' : ''}`));
  }
  parts.push(`<script src="/static/post.js" defer></script>`);
  return parts.join('\n');
}

export function postPage(params) {
  seed();
  const id = params.get('id');
  const p = id ? get(id) : null;
  return p ? detail(p) : list();
}

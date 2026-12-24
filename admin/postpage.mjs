/**
 * The Post tab. The list answers, in this order: what waits for the owner, what goes out when, what to make
 * next, how the posted ones did. One reel's page is a review screen: the video beside the decision.
 */
import { esc, num, head, panel, callout, dateTime, status, turnAt, turnDay, turnTime, ZONE_LABEL } from './ui.mjs';
import { seed, all, get, poem, step, json, suggestCaption, waitHours, MAX_SECONDS, youtubeTitle, reelLines, hasYtCut, reelKind } from './posts.mjs';
import { connection, fact } from './db.mjs';
import { seedPicks, picks, setAside } from './picks.mjs';
import { upcoming } from './postschedule.mjs';

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const STEP = {
  audio: ['off', 'needs audio'], timing: ['off', 'needs line timing'], render: ['off', 'ready to render'], rendering: ['warn', 'rendering…'],
  approve: ['warn', 'waiting for your approval'], scheduled: ['ok', 'approved'], publishing: ['warn', 'posting…'], posted: ['ok', 'posted'], failed: ['error', 'something failed'],
};
const KIND = { song: 'Sung kalam', story: 'Folk tale' };
const form = (action, id, label, { cls = 'btn' } = {}) => `<form method="post" action="/post/act" class="inline"><input type="hidden" name="action" value="${action}"><input type="hidden" name="id" value="${id}"><button class="${cls}" type="submit">${esc(label)}</button></form>`;
const isRtl = (s) => /^[^A-Za-z]*[؀-ۿ]/.test(s);
const reelTitle = (t) => `<span class="${isRtl(t) ? 'pa' : ''}" dir="auto">${esc(t)}</span>`;
const thumb = (p) => (p.video ? `<img class="thumb" src="/post/${p.id}/poster" alt="" width="360" height="640" loading="lazy">` : '<span class="thumb none" aria-hidden="true"></span>');
const byline = (p) => (reelKind(p) === 'story' ? 'Folk tale, narrated with the song' : `${esc(p.poet_en)}${p.singer ? ` · sung by ${esc(p.singer)}` : ''}`);

/** Reels that cannot move until the owner looks at them. */
export const waiting = () => all().filter((p) => ['approve', 'failed'].includes(step(p)));
const soonest = (list) => list.map((p) => ({ p, at: turnOf(p) ?? Infinity })).sort((a, b) => a.at - b.at);
/** When this reel goes out (or would, if approved now), in UTC milliseconds. */
function turnOf(p) { return upcoming(12, Date.now(), p.id).find((u) => u.post?.id === p.id)?.at ?? null; }

export function waitingCards(list) {
  return `<ul class="todo">${soonest(list).map(({ p, at }) => {
    const failed = step(p) === 'failed';
    return `<li><a href="/post?id=${p.id}">${thumb(p)}<span class="todo-main"><span class="kind">${KIND[reelKind(p)]}</span><strong>${reelTitle(p.title)}</strong><span class="quiet">${byline(p)}</span>
<span class="when">${failed ? `${status('error')} Something went wrong` : Number.isFinite(at) ? `Approve before <b>${esc(turnAt(at))}</b>` : 'Ready to approve'}</span><span class="btn primary">${failed ? 'See what happened' : 'Watch and approve'}</span></span></a></li>`;
  }).join('')}</ul>`;
}

/** The next posting turns, each saying what fills it or what is missing. */
export function turnsList(n) {
  const drafts = { song: [], story: [] }, making = { song: 0, story: 0 };
  for (const p of waiting()) if (!p.post_at) drafts[reelKind(p)].push(p);
  for (const k of ['song', 'story']) making[k] = picks(k).filter((x) => ['chosen', 'making'].includes(x.status)).length;
  return `<ol class="turns">${upcoming(n).map((u) => {
    let state, cls = '';
    const d = u.post ? null : drafts[u.kind].shift();
    if (u.post) { cls = 'ok'; state = `${status('ok')} <a href="/post?id=${u.post.id}">${reelTitle(u.post.title)}</a>`; }
    else if (d) { cls = 'warn'; state = `${status('warn')} <span><a href="/post?id=${d.id}">${reelTitle(d.title)}</a> <small>needs your approval</small></span>`; }
    else if (making[u.kind] > 0) { making[u.kind]--; state = `${status('off')} <span>being made</span>`; }
    else state = `${status('off')} <span>empty: <a href="/post?kind=${u.kind}#picks">pick a ${u.kind === 'song' ? 'kalam' : 'tale'}</a></span>`;
    return `<li class="${cls}"><time datetime="${new Date(u.at).toISOString()}"><b>${esc(turnDay(u.at))}</b><span>${esc(turnTime(u.at))}</span></time><div><span class="kind">${KIND[u.kind]}${u.pinned ? ' · time set by you' : ''}</span><span class="fill">${state}</span></div></li>`;
  }).join('')}</ol>`;
}

const pickAct = (k, action, label, cls = 'btn quiet-btn') => `<form method="post" action="/post/pick" class="inline"><input type="hidden" name="id" value="${k.id}"><input type="hidden" name="action" value="${action}"><button class="${cls}" type="submit" aria-label="${esc(`${label}: ${k.title}`)}">${esc(label)}</button></form>`;
const pickText = (k) => `<h4>${esc(k.title)}</h4><p class="pa" dir="rtl" lang="pnb">${esc(k.title_pa)}</p><p class="pc-meta">${esc(k.poet)} · ${esc(k.singer)}</p>`;

function pickCard(k) {
  return `<li class="pickcard">${pickText(k)}<p class="pitch">${esc(k.pitch)}</p>${k.status === 'failed' ? `<p class="fail">${status('error')} <span>Could not be made${k.note ? `: ${esc(k.note)}` : ''}</span></p>` : ''}
<form method="post" action="/post/pick" class="pick-form" id="pick${k.id}"><input type="hidden" name="id" value="${k.id}"><input type="hidden" name="action" value="choose">
<details><summary>Add a note for the maker</summary><input type="text" name="note" maxlength="400" placeholder="For example: start with the refrain" aria-label="Note for the maker about ${esc(k.title)}"></details></form>
<div class="row"><button class="btn primary" type="submit" form="pick${k.id}" aria-label="${esc(`${k.status === 'failed' ? 'Try again' : 'Make this reel'}: ${k.title}`)}">${k.status === 'failed' ? 'Try again' : 'Make this reel'}</button>${pickAct(k, 'drop', 'Not this one')}</div></li>`;
}

function picksPanel(want) {
  seedPicks();
  const lists = { song: picks('song'), story: picks('story') };
  const busy = [...lists.song, ...lists.story].filter((k) => ['chosen', 'making'].includes(k.status));
  const kinds = [['song', 'Sung kalams', 'A famous kalam in the singer’s own recording, about a minute, with Roman and English under each line.'],
    ['story', 'Folk tales', 'The narrator tells the tale; the real song comes up on its key lines, over drawn scenes.']];
  const open = (k) => lists[k].filter((x) => ['open', 'failed'].includes(x.status));
  return `${busy.length ? panel('Being made', `<ul class="making">${busy.map((k) => `<li><div>${pickText(k)}</div><p>${status('warn')} <span>${k.status === 'chosen' ? 'Picked, starts within two minutes' : 'Being made now, takes 30–90 minutes'}</span></p>${k.status === 'chosen' ? pickAct(k, 'cancel', 'Cancel', 'btn') : ''}</li>`).join('')}</ul>`) : ''}
<section class="panel" id="picks" data-tabs><div class="panel-head"><h2>Pick the next reels</h2><span class="note">You choose, I make it, you approve it</span></div>
<div class="seg" role="tablist" aria-label="Kind of reel">${kinds.map(([k, label]) => `<button type="button" role="tab" id="pt-${k}" aria-controls="pp-${k}" aria-selected="${k === want}"${k === want ? '' : ' tabindex="-1"'}>${label} <small>${open(k).length}</small></button>`).join('')}</div>
${kinds.map(([k, , blurb]) => {
    const aside = setAside(k);
    return `<div role="tabpanel" id="pp-${k}" aria-labelledby="pt-${k}"${k === want ? '' : ' hidden'}><p class="lede">${blurb}</p>${open(k).length ? `<ul class="picklist">${open(k).map(pickCard).join('')}</ul>` : '<p class="quiet empty">Every contender has been used. Ask me in the chat for more.</p>'}
${aside.length ? `<details class="aside"><summary>${aside.length} set aside</summary><ul class="cons plainrows">${aside.map((x) => `<li><span class="name">${esc(x.title)}</span>${pickAct(x, 'restore', 'Put back', 'btn small')}</li>`).join('')}</ul></details>` : ''}</div>`;
  }).join('')}</section>`;
}

function postedPanel(rows) {
  const views = { youtube: new Map((fact('yt.videos') ?? []).map((v) => [v.id, v.views])), instagram: new Map((fact('ig.media') ?? []).map((m) => [m.id, m.views])) };
  const cell = (p, k, name) => {
    const x = json(p.results, {})[k];
    if (!x) return `<td data-label="${name}">–</td>`;
    const n = views[k].get(x.id), text = n == null ? 'open' : `${num(n)} views`;
    return `<td data-label="${name}">${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${text}</a>` : text}</td>`;
  };
  return panel('Posted', `<div class="scroll"><table class="rank many posted"><thead><tr><th scope="col">Reel</th><th scope="col">Kind</th><th scope="col">Posted</th><th scope="col">YouTube</th><th scope="col">Instagram</th></tr></thead><tbody>${rows.map((p, i) =>
    `<tr${i >= 6 ? ' class="extra" hidden' : ''}><th scope="row" class="wrap"><a href="/post?id=${p.id}">${reelTitle(p.title)}</a></th><td data-label="Kind">${KIND[reelKind(p)]}</td><td data-label="Posted">${esc(dateTime(p.posted_at))}</td>${cell(p, 'youtube', 'YouTube')}${cell(p, 'instagram', 'Instagram')}</tr>`).join('')}</tbody></table></div>${rows.length > 6 ? `<p class="more"><button type="button" class="btn" data-more>Show ${rows.length - 6} more</button></p>` : ''}`, { note: `${rows.length} so far` });
}

function list(params) {
  const rows = all(), wait = waiting();
  const posted = rows.filter((p) => p.status === 'posted').sort((a, b) => String(b.posted_at).localeCompare(String(a.posted_at)));
  const other = rows.filter((p) => p.status !== 'posted' && p.status !== 'scheduled' && !wait.some((w) => w.id === p.id));
  const empty = upcoming(6).filter((u) => !u.post).map((u) => u.kind);
  for (const p of wait) { const i = empty.indexOf(reelKind(p)); if (i >= 0) empty.splice(i, 1); }
  const want = ['song', 'story'].includes(params.get('kind')) ? params.get('kind') : empty[0] ?? 'song';
  return [
    head('Post to YouTube and Instagram', 'One reel every two days, taking turns: a sung kalam, then a Punjabi folk tale.'),
    wait.length ? `<section class="block"><h2>${wait.length === 1 ? 'One reel is' : `${wait.length} reels are`} waiting for your approval</h2>${waitingCards(wait)}</section>` : '',
    panel('Coming up', `${turnsList(4)}<p class="foot">A turn with no approved reel of its kind posts nothing. The hour moves every four days: 6–7, 8–9, then 10–11 pm.</p>`, { note: 'Pakistan time' }),
    other.length ? panel('In progress', `<ul class="cons">${other.map((p) => { const [st, word] = STEP[step(p)] ?? ['off', p.status]; return `<li>${status(st)}<a class="name" href="/post?id=${p.id}">${reelTitle(p.title)}</a><small>${esc(word)}</small></li>`; }).join('')}</ul>`) : '',
    picksPanel(want),
    posted.length ? postedPanel(posted) : '',
  ].join('\n');
}

function detail(p) {
  const story = reelKind(p) === 'story';
  const src = story ? null : poem(p.poem);
  const st = step(p);
  const times = story ? [] : json(p.timings, []);
  const script = story ? [] : json(p.script, []);
  const secs = p.audio_secs ? Math.min(MAX_SECONDS, (p.a_to ?? p.audio_secs) - (p.a_from ?? 0)) : null;
  const results = json(p.results, {}), platforms = json(p.platforms, []);
  const ready = ['approve', 'failed'].includes(st) && p.video;
  const linked = { youtube: connection('youtube')?.status === 'ok', instagram: connection('instagram')?.status === 'ok' };
  const wait = waitHours(), at = st === 'posted' ? null : turnOf(p);
  const [mark, word] = STEP[st] ?? ['off', p.status];

  const top = `<div class="head"><a class="back" href="/post">← All reels</a><h1>${reelTitle(p.title)}</h1><p>${story ? byline(p) : `${byline(p)} · ${esc(src.formEn)}`}</p><p class="state">${status(mark)} <span>${esc(word)}${st === 'scheduled' && at ? `, goes out ${esc(turnAt(at))}` : ''}</span></p></div>`;
  const parts = [];
  if (p.error) parts.push(callout('Something went wrong', `<p>${esc(p.error)}</p>`, 'warn'));
  if (st === 'posted') {
    parts.push(panel('Where it is', `<ul class="cons">${Object.entries(results).map(([k, v]) => `<li>${status('ok')}<span class="name">${k === 'youtube' ? 'YouTube' : k === 'manual' ? 'Posted by hand' : 'Instagram'}</span><small>${v.url ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.url)}</a>` : esc(v.id)}${v.privacy && v.privacy !== 'public' ? ` · <b>${esc(v.privacy)}</b>: open YouTube Studio and set it to Public` : ''}</small></li>`).join('')}</ul>`, { note: `${dateTime(p.posted_at)} ${ZONE_LABEL}` }));
    if (p.caption) parts.push(panel('Caption', `<p class="caption" dir="auto">${esc(p.caption)}</p>`));
    parts.push('<p class="foot">The video and audio files were deleted from the server once it was posted.</p>');
    return [top, ...parts].join('\n');
  }

  const caption = p.caption || (story ? '' : suggestCaption(p));
  const captionField = `<div class="field"><div class="label-row"><label for="caption">Caption</label><span class="quiet" data-count="caption"></span></div>
<textarea id="caption" name="caption" rows="9" maxlength="2000" dir="auto">${esc(caption)}</textarea>
<p class="hint">On Instagram, and at the top of the YouTube description. YouTube title: <bdi><b>${esc(story ? `${p.title} #Shorts`.slice(0, 100) : youtubeTitle(p))}</b></bdi></p></div>`;
  const box = (k, label) => `<label class="chk"><input type="checkbox" name="pf" value="${k}" ${platforms.includes(k) && linked[k] ? 'checked' : ''} ${linked[k] ? '' : 'disabled'}><span>${label}${linked[k] ? '' : ' (not linked)'}</span></label>`;

  if (ready && p.tap) {
    const cap = caption;
    parts.push(panel('Post by hand', `
<p class="lede">The video is silent. Download it, open Instagram or YouTube on your phone, add the <b>same song from the app's music library</b> (start it at the same point you tapped from), paste this caption, and post.</p>
<p><a class="btn primary" href="/post/${p.id}/video?dl=1">Download the video</a></p>
<form method="post" action="/post/act" class="stack-form"><input type="hidden" name="id" value="${p.id}">
<label for="caption">Caption (copy it, it names the poet and the singer)</label>
<textarea id="caption" name="caption" rows="5" dir="auto">${esc(cap)}</textarea>
<p class="quiet">YouTube title: <bdi><b>${esc(youtubeTitle(p))}</b></bdi></p>
<div class="row"><button class="btn" type="submit" name="action" value="caption">Save caption</button><button class="btn primary" type="submit" name="action" value="handposted">I posted it. Delete the video from the server.</button></div></form>`));
  } else if (ready) {
    parts.push(panel('Your decision', `<form method="post" action="/post/act" class="stack-form" data-guard><input type="hidden" name="id" value="${p.id}">
${captionField}
<fieldset><legend>Post to</legend>${box('youtube', 'YouTube Short')}${box('instagram', 'Instagram Reel')}</fieldset>
<div class="approve"><label class="chk strong"><input type="checkbox" name="approve" value="1" required><span>I have watched the video and approve posting it</span></label>
${wait > 0 ? '<label class="chk"><input type="checkbox" name="force" value="1"><span>If I post now: go ahead even though the last reel went out less than a day ago</span></label>' : ''}
<button class="btn primary big" type="submit" name="action" value="schedule">${at ? `Approve for ${esc(turnAt(at))}` : 'Approve for its turn'}</button>
<div class="row"><button class="btn" type="submit" name="action" value="publish" data-confirm="Post this reel to the public right now? It cannot be taken back from here.">Approve and post now</button><button class="btn quiet-btn" type="submit" name="action" value="caption" formnovalidate>Save caption only</button></div></div></form>`));
  } else if (st === 'scheduled') {
    parts.push(panel('Approved', `<p>It goes out to ${esc(platforms.map((x) => (x === 'youtube' ? 'YouTube' : 'Instagram')).join(' and '))}${at ? ` on <b>${esc(turnAt(at))}</b>` : ' on its next turn'}.</p>
<form method="post" action="/post/act" class="stack-form" data-guard><input type="hidden" name="id" value="${p.id}">${captionField}<div class="row"><button class="btn" type="submit" name="action" value="caption">Save caption</button></div></form><hr>${form('unschedule', p.id, 'Take it back out of the queue')}`));
  } else if (st === 'rendering' || st === 'publishing') {
    parts.push(panel(st === 'rendering' ? 'Rendering the video' : 'Posting', `<div class="progress" role="progressbar" aria-label="Working"><i></i></div><p class="quiet">${st === 'rendering' ? 'This takes a couple of minutes.' : 'Uploading to each channel.'} The page refreshes by itself.</p><meta http-equiv="refresh" content="8">`));
  }

  if (script.length) {
    parts.push(panel('Lines as sung', `<ol class="lines">${[...script].sort((a, b) => a.t - b.t).map((l) => {
      const inner = `<span class="t">${esc(mmss(l.t))}</span><span class="l"><span class="pa" dir="rtl" lang="pnb">${esc(l.text)}</span>${l.roman ? `<span>${esc(l.roman)}</span>` : ''}${l.en ? `<small>${esc(l.en)}</small>` : ''}</span>`;
      return `<li>${p.video ? `<button type="button" data-seek="${Number(l.t) || 0}">${inner}</button>` : `<div>${inner}</div>`}</li>`;
    }).join('')}</ol>`, { note: p.video ? 'press a line to hear it' : '' }));
  }
  if (story) {
    const s = json(p.script, {});
    if (s.link || s.tags?.length) parts.push(panel('Goes with it on YouTube', `<ul class="cons plainrows">${s.link ? `<li><span class="name">Link</span><small><a href="${esc(s.link)}" target="_blank" rel="noopener">${esc(s.link)}</a></small></li>` : ''}${s.tags?.length ? `<li><span class="name">Tags</span><small>${esc(s.tags.join(', '))}</small></li>` : ''}</ul>`));
    return [top, `<div class="review">${player(p)}<div class="col">${parts.join('\n')}</div></div>`, '<script src="/static/post.js" defer></script>'].join('\n');
  }

  const shown = reelLines(p, src);
  const lines = src.lines.map((l, i) => `<li class="tl" data-i="${i}"><span class="tl-t"><input type="text" inputmode="decimal" aria-label="Line ${i + 1} starts at (seconds)" value="${times[i] == null ? '' : times[i]}" placeholder="–"></span><input class="tl-x${shown[i].sungEdit ? ' edited' : ''}" type="text" dir="rtl" lang="pnb" aria-label="Line ${i + 1} as sung" data-orig="${esc(l.text)}" value="${esc(shown[i].text)}"><button type="button" class="btn small" data-skip="${i}" title="Leave this line out">✕</button></li>`).join('');

  const audioPanel = () => panel('Audio', `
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
<div class="row"><label>Length of the part you will use (seconds)<input id="tap-length" type="text" inputmode="numeric" value="${p.tap ? Math.round(p.a_to) : 60}"></label><button type="button" class="btn ${p.tap ? '' : 'primary'}" id="use-tap">${p.tap ? 'Change length' : 'Use tap-along'}</button></div>`, { cls: 'postpanel' });
  const timingPanel = () => panel('When each line starts', `
<p class="lede">${p.tap ? 'Press <b>Start the clock</b> at the same moment you press play on the song, then press <b>Next line</b> (or the space bar) as each line starts being sung.' : 'Press play, then press <b>Next line</b> (or the space bar) at the moment each line starts being sung.'} Edit any time by hand, or press ✕ to leave out a line the singer does not sing. If the singer's words differ from the poem, change the line's words to what is sung: the video shows them as sung, and the poem in the archive stays as it is.</p>
<div class="row">${p.tap ? '<button type="button" class="btn" id="clock-start">Start the clock</button><button type="button" class="btn" id="clock-stop">Stop</button>' : ''}<button type="button" class="btn primary" id="tap">Next line starts now</button><button type="button" class="btn" id="undo">Undo last</button><button type="button" class="btn" id="clear">Clear all</button><span id="clock" class="quiet">0:00</span></div>
<ol class="timeline-edit" id="lines" data-post="${p.id}" data-start="${p.a_from ?? 0}">${lines}</ol>
<div class="row"><button type="button" class="btn primary" id="save-times">Save timing</button><span id="times-state" class="quiet"></span></div>`);

  // A finished reel keeps only its video: the recording is deleted once the reel is made.
  if (!p.audio && p.video) {
    parts.push(panel('Singer', `<div class="field"><label for="singer">Sung by (named in the suggested caption)</label><div class="row"><input id="singer" type="text" value="${esc(p.singer)}" data-post="${p.id}" data-field="singer"><button type="button" class="btn" id="save-singer">Save</button></div></div><p class="hint">The recording was deleted from the server once the reel was made. Only the video is kept, until it is posted.</p>`));
  } else if (st !== 'rendering' && st !== 'publishing' && st !== 'scheduled') {
    const render = p.audio && st !== 'timing' ? form('render', p.id, p.video ? 'Render again' : 'Render the video', { cls: `btn${p.video ? '' : ' primary'}` }) : '';
    const setup = `${audioPanel()}${p.audio && !script.length ? timingPanel() : ''}`;
    parts.push(p.video ? `<details class="rework"><summary>Change the audio or the timing</summary><div class="col">${setup}<div>${render}</div></div></details>`
      : `${setup}${render ? panel('Video', `<p class="lede">Audio and timing are ready.</p>${render}`) : ''}`);
  }
  const body = p.video ? `<div class="review">${player(p)}<div class="col">${parts.join('\n')}</div></div>` : parts.join('\n');
  return [top, body, '<script src="/static/post.js" defer></script>'].join('\n');
}

function player(p) {
  const video = (name, id = '') => `<video controls playsinline preload="metadata" class="preview"${id ? ` id="${id}"` : ''} poster="/post/${p.id}/poster" src="/post/${p.id}/${name}"></video>`;
  return `<aside class="watch">${video('video', 'reel')}<p class="quiet">${p.video_secs ? `${esc(mmss(p.video_secs))} · ` : ''}<a href="/post/${p.id}/video?dl=1">Download</a></p>${hasYtCut(p.id) ? `<p><b>YouTube version</b>: the same lines over our own symphony</p>${video('ytvideo')}` : ''}</aside>`;
}

export function postPage(params) {
  seed();
  const id = params.get('id');
  const p = id ? get(id) : null;
  return p ? detail(p) : list(params);
}

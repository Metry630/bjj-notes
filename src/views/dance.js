// Dance (salsa, bachata): talk through the class; the routine files his words per move or technique,
// so the repertoire builds itself. Before class shows the last class; before a social, the moves to
// have ready, in big text for a dark room. Class videos add the teacher's words (kept apart from his)
// and stills, on each move and on a page per class.
import { h, fill, row, header, backBar, sec, iconButton, seg, picker, fold, sheet } from '../ui.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { captureCard, recentCaptures } from '../capture.js';
import { tipsFor, topicsFor, groupTopics, sessionsOf, socialPicks, legacyDanceTips, levelTarget, LEVELS, STYLES, topicKey, isVideoTip } from '../journal.js';
import { framesFor, frameSrc } from '../frames.js';
import { markKey } from '../marks.js';
import { todayISO } from '../dates.js';
import { dayLabel } from '../training.js';
import { slotsFor, weekTotals, mondayOf } from '../week.js';
import { plural } from '../util.js';
import { notesSearch } from './shared.js';

const tips = (ctx) => [...legacyDanceTips(ctx.state.dance), ...tipsFor(ctx.state.journal, 'dance')];
const groups = (ctx) => groupTopics(tips(ctx), topicsFor(ctx.state.topics, 'dance'));
const levelOf = (ctx) => {
  const marks = ctx.marks();
  return (key) => marks.get(markKey(levelTarget(key), 'level')) || 'new';
};
const LEVEL_LABEL = Object.fromEntries(LEVELS);
const levelDot = (lv) => h('span', { class: `lvl lvl-${lv}`, 'aria-hidden': 'true' });

// One still, large, with Claude's caption; Previous and Next walk the strip it came from.
function viewer(list, start) {
  let i = start;
  const img = h('img', { alt: '' });
  const caption = h('p', { class: 'lead' });
  const meta = h('p', { class: 'meta' });
  const prev = h('button', { type: 'button', class: 'secondary', onclick: () => go(-1) }, 'Previous');
  const next = h('button', { type: 'button', class: 'secondary', onclick: () => go(1) }, 'Next');
  const go = (d) => {
    i = Math.min(list.length - 1, Math.max(0, i + d));
    const f = list[i];
    img.src = frameSrc(f);
    img.alt = f.caption || 'Still from a class video';
    caption.textContent = f.caption || 'Still from a class video';
    meta.textContent = [`Caption by Claude`, dayLabel(f.session_date), f.topic].filter(Boolean).join(' · ');
    prev.disabled = i === 0;
    next.disabled = i === list.length - 1;
  };
  go(0);
  sheet([h('div', { class: 'viewer' }, img, caption, meta, list.length > 1 ? h('div', { class: 'viewnav' }, prev, h('span', { class: 'meta' }, `${list.length} stills`), next) : null)], { label: 'Still from a class video' });
}

// A row of stills from class videos; tap one to see it large.
const strip = (list) =>
  list.length
    ? h('div', { class: 'frames' }, list.map((f, i) => h('button', { type: 'button', class: 'frame', 'aria-label': `Still: ${f.caption || 'from a class video'}`, onclick: () => viewer(list, i) }, h('img', { src: frameSrc(f), alt: '', loading: 'lazy', decoding: 'async' }))))
    : null;

const videoNote = () => h('p', { class: 'meta' }, "Your teacher's words from the class video, and stills from it. Tap a still for Claude's caption.");

// A small still at the start of a row (a class, a move), or the activity icon when there is none.
const thumb = (f) => (f ? h('img', { class: 'rowthumb', src: frameSrc(f), alt: '', loading: 'lazy', decoding: 'async' }) : h('span', { class: 'rowthumb none', 'aria-hidden': 'true' }, icon('music', { size: 18 })));

// The latest class on top: its stills, the first tips (his before the teacher's), and a way into the rest.
function lastClassCard(ctx, last) {
  const stills = framesFor(ctx.state.frames, { date: last.date });
  return h('section', { class: 'card tint' },
    h('div', { class: 'labelrow' }, h('span', { class: 'label' }, 'Last class'), h('span', { class: 'meta' }, `${dayLabel(last.date)}${last.styles.length ? ` · ${last.styles.join(' + ')}` : ''}`)),
    stills.length ? h('div', { class: 'frames small' }, stills.slice(0, 8).map((f, i) => h('button', { type: 'button', class: 'frame', 'aria-label': `Still: ${f.caption || 'from the class video'}`, onclick: () => viewer(stills, i) }, h('img', { src: frameSrc(f), alt: '', loading: 'lazy', decoding: 'async' })))) : null,
    last.tips.slice(0, 4).map((x) => h('p', { class: 'tip clip', onclick: (e) => e.currentTarget.classList.toggle('full') }, x.topic ? h('strong', null, `${x.topic}: `) : null, x.text)),
    h('button', { type: 'button', class: 'linkbtn', onclick: () => ctx.show('dance/class', { param: last.date }) }, last.tips.length > 4 ? `All ${last.tips.length} tips from this class` : 'Open this class'));
}

// An earlier class: a still, the day and styles, and what came up.
function classRow(ctx, d) {
  const stills = framesFor(ctx.state.frames, { date: d.date });
  const topics = [...new Set(d.tips.map((t) => String(t.topic || '').trim()).filter(Boolean))];
  return row({
    lead: thumb(stills[0]),
    label: `${dayLabel(d.date)}${d.styles.length ? ` · ${d.styles.join(' + ')}` : ''}`,
    sub: [plural(d.tips.length, 'tip'), topics.slice(0, 3).join(', ')].filter(Boolean).join(' · '),
    cls: 'thumbrow',
    onclick: () => ctx.show('dance/class', { param: d.date }),
  });
}

// A move: a still if a class video showed it, the tip count and when it last came up. The level shows
// once he has set one; every move starting as "New" said nothing.
function moveRow(ctx, g, level) {
  const stills = framesFor(ctx.state.frames, { topic: g.key });
  return row({
    lead: thumb(stills[0]),
    label: g.name,
    sub: [g.styles.join(' + '), plural(g.tips.length, 'tip'), g.last ? dayLabel(g.last) : ''].filter(Boolean).join(' · '),
    right: level !== 'new' ? h('span', { class: `lvlname lvlname-${level}` }, levelDot(level), LEVEL_LABEL[level]) : null,
    cls: 'thumbrow',
    onclick: () => ctx.show('dance/move', { param: g.key }),
  });
}

export function dance(root, ctx) {
  const sub = h('p', { class: 'headsub' });
  const context = h('div');
  const past = h('div');
  const moves = h('div');
  const recent = h('div');
  const cap = captureCard(ctx, 'dance');
  root.append(h('header', { class: 'head' }, h('div', null, h('h1', null, 'Dance'), sub), h('div', { class: 'headacts' }, iconButton('search', 'Search your dance notes', () => ctx.show('dance/search')))), context, cap, recent, past, moves);
  return () => {
    cap.syncDefaults();
    const today = todayISO();
    const t = weekTotals(ctx.state, mondayOf(today));
    const days = sessionsOf(tips(ctx)).filter((d) => d.date <= today);
    const all = groups(ctx);
    const moveCount = all.filter((g) => g.kind === 'move').length;
    sub.textContent = [t.danceHours ? `This week ${t.danceHours} h` : '', moveCount ? `${plural(moveCount, 'move')} in your notes` : 'Salsa and bachata'].filter(Boolean).join(' · ');
    const socialToday = slotsFor(ctx.week(), [], today).some((s) => s.activity === 'dance' && s.tags.includes('social'));
    const last = days[0] || null;
    fill(context,
      socialToday ? h('button', { type: 'button', class: 'card cta', onclick: () => ctx.show('dance/social') }, icon('music', { size: 22 }), h('span', null, h('strong', null, 'Before the social'), h('span', { class: 'meta' }, 'The moves to have ready tonight'))) : null,
      last ? lastClassCard(ctx, last) : null);
    const earlier = days.slice(1);
    fill(past,
      earlier.length ? [sec('Earlier classes'), h('div', { class: 'list' }, earlier.slice(0, 6).map((d) => classRow(ctx, d)))] : null,
      earlier.length > 6 ? fold('dance:classes', `Older classes (${earlier.length - 6})`, h('div', { class: 'list' }, earlier.slice(6).map((d) => classRow(ctx, d)))) : null);
    const style = store.get('danceStyle', 'all');
    const lv = levelOf(ctx);
    const shown = all.filter((g) => g.kind === 'move' && (style === 'all' || g.styles.includes(style)));
    const tech = all.filter((g) => g.kind === 'technique');
    fill(moves,
      all.length ? h('div', { class: 'secrow' }, sec('Moves'), seg([['all', 'All'], ...STYLES], style, (v) => { store.set('danceStyle', v); ctx.update(); })) : null,
      shown.length ? h('div', { class: 'list' }, shown.slice(0, 8).map((g) => moveRow(ctx, g, lv(g.key)))) : all.length ? h('p', { class: 'meta' }, 'No moves in this style yet.') : null,
      shown.length > 8 ? fold('dance:moremoves', `${shown.length - 8} more ${shown.length - 8 === 1 ? 'move' : 'moves'}`, h('div', { class: 'list' }, shown.slice(8).map((g) => moveRow(ctx, g, lv(g.key))))) : null,
      tech.length ? fold('dance:tech', `Technique (${plural(tech.reduce((n, g) => n + g.tips.length, 0), 'tip')})`, h('div', { class: 'list' }, tech.map((g) => row({ label: g.name, sub: plural(g.tips.length, 'tip'), onclick: () => ctx.show('dance/move', { param: g.key }) })))) : null,
      all.length && !socialToday ? h('div', { class: 'list' }, row({ label: 'Before the social', sub: 'Moves to have ready, big text', onclick: () => ctx.show('dance/social') })) : null);
    fill(recent, recentCaptures(ctx, 'dance'));
  };
}

// One class: its stills, then every tip grouped by move in the order they came up.
export function danceClass(root, ctx) {
  const out = h('div');
  root.append(backBar('Dance', () => ctx.show('dance')), out);
  return () => {
    const date = ctx.state.param;
    const day = sessionsOf(tips(ctx)).find((d) => d.date === date);
    if (!day) return fill(out, header('Not found'), h('p', { class: 'meta' }, 'No notes for this class (any more).'));
    const byTopic = new Map();
    for (const t of day.tips) {
      const key = topicKey(t.topic);
      if (!byTopic.has(key)) byTopic.set(key, { key, name: String(t.topic || '').trim() || 'General', mine: [], video: [] });
      byTopic.get(key)[isVideoTip(t) ? 'video' : 'mine'].push(t);
    }
    const stills = framesFor(ctx.state.frames, { date });
    const hasVideo = day.tips.some(isVideoTip) || stills.length;
    fill(out,
      header(dayLabel(date), [day.styles.join(' + '), plural(day.tips.length, 'tip')].filter(Boolean).join(' · ')),
      hasVideo ? videoNote() : null,
      strip(stills),
      [...byTopic.values()].map((g) => h('section', { class: 'card' },
        h('button', { type: 'button', class: 'linkbtn strong', onclick: () => ctx.show('dance/move', { param: g.key }) }, g.name),
        g.mine.map((t) => h('p', { class: 'tip' }, t.text)),
        g.video.length ? h('div', { class: 'fromvideo' }, g.mine.length ? h('div', { class: 'label' }, 'From the class video') : null, g.video.map((t) => h('p', { class: 'tip' }, t.text))) : null)));
  };
}

export function danceMove(root, ctx) {
  const out = h('div');
  root.append(backBar('Dance', () => ctx.show('dance')), out);
  return () => {
    const g = groups(ctx).find((x) => x.key === ctx.state.param);
    if (!g) return fill(out, header('Not found'), h('p', { class: 'meta' }, 'This move is not in your notes (any more).'));
    const current = levelOf(ctx)(g.key);
    const levels = picker(LEVELS, { initial: current, onchange: (v) => ctx.mark(levelTarget(g.key), 'level', v || 'new') });
    const mine = g.tips.filter((t) => !isVideoTip(t));
    const video = g.tips.filter(isVideoTip);
    const stills = framesFor(ctx.state.frames, { topic: g.key });
    const dated = (t) => h('p', { class: 'tip' }, t.text, h('button', { type: 'button', class: 'datebtn', onclick: () => ctx.show('dance/class', { param: t.session_date }) }, ` ${dayLabel(t.session_date)}`));
    // Newest class first, each class in the order it was said (sort is stable).
    const newestFirst = (xs) => [...xs].sort((a, b) => String(b.session_date).localeCompare(String(a.session_date)));
    fill(out,
      header(g.name, [g.styles.join(' + '), g.last ? `last ${dayLabel(g.last)}` : ''].filter(Boolean).join(' · ')),
      g.kind === 'move' ? h('section', { class: 'card' }, h('div', { class: 'label' }, 'Where you are with it'), levels.el) : null,
      g.row?.summary ? h('section', { class: 'card tint' }, h('div', { class: 'labelrow' }, h('span', { class: 'label' }, 'Summary'), h('span', { class: 'meta' }, video.length || stills.length ? 'From your notes and class videos' : 'From your cues')), h('p', { class: 'lead' }, g.row.summary)) : null,
      mine.length ? [sec(g.kind === 'move' ? 'Your cues' : 'Your tips'), h('div', { class: 'card' }, newestFirst(mine).map(dated))] : null,
      video.length || stills.length ? [sec('From class videos'), videoNote(), strip(stills), video.length ? h('div', { class: 'card' }, newestFirst(video).map(dated)) : null] : null);
  };
}

export function danceSocial(root, ctx) {
  const out = h('div', { class: 'social' });
  let seed = Math.random();
  const shuffle = h('button', { type: 'button', class: 'primary wide', onclick: () => { seed = Math.random(); ctx.update(); } }, icon('shuffle', { size: 20 }), ' Shuffle');
  root.append(backBar('Dance', () => ctx.show('dance')), header('Before the social', 'Moves you can lead tonight'), out, shuffle);
  return () => {
    let s = seed;
    const rng = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    const picks = socialPicks(groups(ctx), levelOf(ctx), rng);
    if (!picks.length) return fill(out, h('p', { class: 'meta' }, 'No moves yet. Record after your next class and they show up here.'));
    fill(out, picks.map((p) => h('section', { class: 'socialsec' },
      h('div', { class: 'label' }, p.label),
      p.got.map((m) => h('div', { class: 'move' }, h('div', { class: 'movename' }, m.name), m.cue ? h('div', { class: 'movecue' }, m.cue) : null)),
      p.learning.length ? h('div', { class: 'try' }, h('div', { class: 'label' }, 'Try tonight'), p.learning.map((m) => h('div', { class: 'move' }, h('div', { class: 'movename' }, m.name), m.cue ? h('div', { class: 'movecue' }, m.cue) : null))) : null)));
  };
}

export const danceSearch = (root, ctx) => notesSearch(root, ctx, { activity: 'dance', title: 'Search dance notes', placeholder: 'cross body lead, frame, turn…', parent: { label: 'Dance', view: 'dance' }, tips: () => tips(ctx), onTopic: (t) => ctx.show('dance/move', { param: topicKey(t) }) });

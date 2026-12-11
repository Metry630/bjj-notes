// BJJ: record or type after class, Before class on class days, your notes as a notebook, your mat
// time, search with topic chips, ask your notes, stats. Notes still go to Sheet1, untouched.
import { h, fill, row, header, backBar, sec } from '../ui.js';
import { icon } from '../icons.js';
import { store } from '../store.js';
import { captureCard, recentCaptures } from '../capture.js';
import { search, toCells, norm, topicCells, topicCounts } from '../search.js';
import { byGym, funFacts, monthStats, monthSeries, matTime, notebook, monthName } from '../analysis.js';
import { barChart } from '../charts.js';
import { dayLabel } from '../training.js';
import { plural } from '../util.js';
import { lastSessions, reviewTopic, toTry } from '../beforeclass.js';
import { topicsFor } from '../journal.js';
import { todayISO } from '../dates.js';
import { slotsFor } from '../week.js';
import { askView, highlighted, questionsFor } from './shared.js';

const bjjTopics = (ctx) => topicsFor(ctx.state.topics, 'bjj');

const hoursText = (x) => String(x >= 100 ? Math.floor(x) : Math.round(x * 10) / 10);

function monthLine(ctx) {
  if (!ctx.state.notes?.rows?.length) return '';
  const [now] = monthStats(ctx.state.notes, todayISO());
  return `${hoursText(matTime(ctx.state.notes).hours)} h on the mats · ${now.label} ${now.hours} h so far`;
}

// A tip shows three lines; tap it for the rest.
const clipTip = (text, extra) => h('p', { class: 'tip clip', onclick: (e) => e.currentTarget.classList.toggle('full') }, extra || null, text);

// One session from the sheet: date, gym, hours and its tips (the first few, then the rest on a tap).
function sessionCard(s, { first = 3 } = {}) {
  const rest = h('div', { hidden: true }, s.tips.slice(first).map((t) => clipTip(t)));
  const more = s.tips.length > first ? h('button', { type: 'button', class: 'linkbtn', onclick: () => { rest.hidden = false; more.remove(); } }, plural(s.tips.length - first, 'more tip')) : null;
  return h('section', { class: 'card notecard' },
    h('div', { class: 'dayhead' }, h('strong', null, dayLabel(s.iso)), h('span', { class: 'meta' }, [s.location, s.hours ? `${s.hours} h` : ''].filter(Boolean).map((x) => ` · ${x}`).join(''))),
    s.tips.length ? s.tips.slice(0, first).map((t) => clipTip(t)) : h('p', { class: 'meta' }, 'No tips written for this one.'),
    rest,
    more);
}

// Total hours, the next round number, and hours per month for the last six months.
function matCard(ctx) {
  const notes = ctx.state.notes;
  if (!notes?.rows?.length) return null;
  const mt = matTime(notes);
  const months = monthSeries(notes, todayISO(), 6);
  return [sec('Mat time'), h('section', { class: 'card' },
    h('div', { class: 'hero' }, h('span', { class: 'num heronum' }, hoursText(mt.hours)), h('span', { class: 'herounit' }, 'hours on the mats')),
    h('p', { class: 'meta' }, `${plural(mt.sessions, 'session')} since ${monthName(mt.since)}. ${mt.toGo} h to ${mt.next}.`),
    h('div', { class: 'label' }, 'Hours per month'),
    barChart(months.map((m) => ({ label: m.label, value: m.hours, sub: `${monthName(m.key)}, ${plural(m.sessions, 'session')}` })), { unit: 'h', label: 'BJJ hours per month', key: 'bjj-months' }))];
}

// Recall, not re-reading: the topic first, his notes after he has tried to remember.
function recallCard(review) {
  const body = h('div', { class: 'reveal', hidden: true },
    review.summary ? h('p', null, review.summary) : null,
    review.tips.map((c) => h('p', { class: 'tip' }, h('span', { class: 'meta' }, `${c.date} `), c.text)));
  const btn = h('button', { type: 'button', class: 'chipbtn', onclick: () => { body.hidden = !body.hidden; btn.textContent = body.hidden ? 'Reveal' : 'Hide'; } }, 'Reveal');
  return h('div', { class: 'recall' },
    h('div', { class: 'recallhead' }, h('div', null, h('strong', null, `Recall: ${review.topic}`), h('div', { class: 'meta' }, `Last in your notes ${review.last}. What do you remember? Say it, then check.`)), btn),
    body);
}

function beforeCard(ctx, { open }) {
  const cells = toCells(ctx.state.notes);
  const today = todayISO();
  const sessions = lastSessions(cells, 3);
  if (!sessions.length) return null;
  const tries = toTry(cells, today, 14, 3);
  const review = reviewTopic(cells, bjjTopics(ctx), sessions, today);
  const last = sessions[0];
  return h('details', { class: 'card before', open: open ? true : null, ontoggle: (e) => store.set('beforeOpen', { day: today, open: e.target.open }) },
    h('summary', null, h('span', null, 'Before class'), h('span', { class: 'meta' }, ` · last time ${dayLabel(last.iso)}`)),
    tries.length ? [h('div', { class: 'label' }, 'To try'), tries.slice(0, 2).map((c) => clipTip(c.text))] : null,
    h('div', { class: 'label' }, `Last time · ${dayLabel(last.iso)}`),
    last.tips.slice(0, 3).map((t) => clipTip(t)),
    review ? recallCard(review) : null,
    h('button', { type: 'button', class: 'link', onclick: () => ctx.show('bjj/before') }, 'Last 3 sessions'));
}

export function bjj(root, ctx) {
  const sub = h('p', { class: 'headsub' });
  const top = h('header', { class: 'head' }, h('div', null, h('h1', null, 'BJJ'), sub));
  const searchBtn = h('button', { type: 'button', class: 'searchbar', onclick: () => ctx.show('bjj/search') }, icon('search', { size: 18 }), 'Search your BJJ notes');
  const before = h('div');
  const recent = h('div');
  const notesEl = h('div');
  const mat = h('div');
  const rows = h('div', { class: 'list' });
  const cap = captureCard(ctx, 'bjj');
  root.append(top, searchBtn, before, cap, recent, notesEl, mat, rows);
  return () => {
    cap.syncDefaults();
    sub.textContent = monthLine(ctx);
    const today = todayISO();
    const classDay = slotsFor(ctx.week(), [], today).some((s) => s.activity === 'bjj');
    const saved = store.get('beforeOpen', null);
    const open = saved && saved.day === today ? saved.open : classDay && new Date().getHours() < 20;
    fill(before, beforeCard(ctx, { open }));
    fill(recent, recentCaptures(ctx, 'bjj'));
    const book = notebook(ctx.state.notes);
    fill(notesEl, book.length ? [sec('Your notes'), book.slice(0, 3).map((x) => sessionCard(x)), h('div', { class: 'list' }, row({ label: 'All your notes', sub: `${plural(book.length, 'session')} · ${plural(book.reduce((n, x) => n + x.tips.length, 0), 'tip')}`, onclick: () => ctx.show('bjj/notes') }))] : null);
    fill(mat, matCard(ctx));
    const seen = new Set(store.get('seenAnswers', []));
    const fresh = questionsFor(ctx.state.questions, 'bjj').filter((q) => q.status === 'answered' && !seen.has(q.id)).length;
    fill(rows, row({ label: 'Ask your notes', badge: fresh ? `${fresh} new` : '', onclick: () => ctx.show('bjj/ask') }), row({ label: 'Stats and fun facts', onclick: () => ctx.show('bjj/stats') }));
  };
}

export function bjjSearch(root, ctx) {
  const input = h('input', { type: 'search', placeholder: 'deep half, spider, mount escape…', value: ctx.state.query?.bjj || '', autocomplete: 'off', 'aria-label': 'Search your BJJ notes' });
  const chips = h('div', { class: 'chips' });
  const out = h('div');
  root.append(backBar('BJJ', () => ctx.show('bjj')), header('Search'), input, chips, out);
  if (!input.value) setTimeout(() => input.focus(), 0);
  const draw = () => {
    ctx.state.query = { ...(ctx.state.query || {}), bjj: input.value };
    const q = input.value.trim();
    const cells = toCells(ctx.state.notes);
    const topics = bjjTopics(ctx);
    const counts = topicCounts(topics, cells).filter((c) => c.count > 0);
    fill(chips, counts.length ? [h('div', { class: 'meta' }, ctx.state.topic ? 'Topic filter (tap again to clear)' : 'Topics, most tips first'),
      counts.map((c) => h('button', { type: 'button', class: ctx.state.topic === c.topic ? 'pick on' : 'pick', onclick: () => { ctx.state.topic = ctx.state.topic === c.topic ? '' : c.topic; draw(); } }, `${c.topic} (${c.count})`))] : null);
    const picked = ctx.state.topic ? topics.find((t) => t.topic === ctx.state.topic) : null;
    if (picked) {
      let tips = topicCells(cells, picked);
      if (q) {
        const keep = new Set(search(tips, q).map((c) => `${c.row}:${c.col}`));
        tips = tips.filter((c) => keep.has(`${c.row}:${c.col}`));
      }
      tips = tips.slice().sort((a, b) => b.row - a.row || a.col - b.col);
      return fill(out,
        h('div', { class: 'card topic' }, h('div', { class: 'meta' }, 'Topic summary'), h('h3', null, picked.topic), h('p', { class: 'pre' }, picked.summary)),
        h('div', { class: 'meta' }, `${tips.length} tips, newest first`),
        tips.map((c) => h('div', { class: 'card' }, h('div', { class: 'meta' }, `${c.date} · ${c.location}`), h('p', null, q ? highlighted(c.text, q) : c.text))));
    }
    if (!q) {
      const recentRows = (ctx.state.notes?.rows ?? []).slice(-5).reverse();
      return fill(out, sec('Recent sessions'), recentRows.map((r) =>
        h('div', { class: 'card' }, h('div', { class: 'meta' }, `${r.cells[0]} · ${r.cells[1] || ''} · ${r.cells[2] || '?'} h`), h('ul', null, r.cells.slice(3).filter((c) => c.trim()).map((c) => h('li', null, c))))));
    }
    const nq = norm(q);
    const named = topics.filter((t) => [t.topic, ...String(t.aliases || '').split(',')].map(norm).filter(Boolean).some((n) => n.includes(nq) || nq.includes(n)));
    const hits = search(cells, q);
    fill(out,
      named.map((t) => h('div', { class: 'card topic' }, h('div', { class: 'meta' }, 'Topic summary'), h('h3', null, t.topic), h('p', { class: 'pre' }, t.summary), t.sources ? h('div', { class: 'meta' }, `From: ${t.sources}`) : '')),
      h('div', { class: 'meta' }, hits.length ? `${hits.length}${hits.length === 60 ? '+' : ''} tips${hits[0]?.partial ? ' (partial matches)' : ''}` : 'Nothing in your notes matches that.'),
      hits.map((c) => h('div', { class: 'card' }, h('div', { class: 'meta' }, `${c.date} · ${c.location}`), h('p', null, highlighted(c.text, q)))),
      h('button', { class: 'secondary', type: 'button', onclick: () => { ctx.state.askPrefill = `What did my notes say about ${q}?`; ctx.show('bjj/ask'); } }, `Ask Claude about “${q}”`));
  };
  input.addEventListener('input', draw);
  return draw;
}

// Every session, newest first, under month headings with that month's hours. Twenty at a time.
export function bjjNotes(root, ctx) {
  const out = h('div');
  let shown = 20;
  root.append(backBar('BJJ', () => ctx.show('bjj')), out);
  const draw = () => {
    const book = notebook(ctx.state.notes);
    if (!book.length) return fill(out, header('Your notes'), h('p', { class: 'meta' }, 'No notes loaded yet.'));
    const hours = new Map();
    for (const x of book) hours.set(x.iso.slice(0, 7), (hours.get(x.iso.slice(0, 7)) || 0) + x.hours);
    const parts = [];
    let month = '';
    for (const x of book.slice(0, shown)) {
      const key = x.iso.slice(0, 7);
      if (key !== month) {
        month = key;
        parts.push(sec(monthName(key), h('span', { class: 'secmeta' }, ` · ${Math.round(hours.get(key) * 100) / 100} h`)));
      }
      parts.push(sessionCard(x, { first: 4 }));
    }
    fill(out,
      header('Your notes', `${plural(book.length, 'session')} · ${plural(book.reduce((n, x) => n + x.tips.length, 0), 'tip')}`),
      h('button', { type: 'button', class: 'searchbar', onclick: () => ctx.show('bjj/search') }, icon('search', { size: 18 }), 'Search your BJJ notes'),
      parts,
      book.length > shown ? h('button', { type: 'button', class: 'secondary wide', onclick: () => { shown += 20; draw(); } }, `Show ${Math.min(20, book.length - shown)} older`) : null);
  };
  return draw;
}

export const bjjAsk = (root, ctx) => askView(root, ctx, { activity: 'bjj', title: 'Ask your notes', placeholder: 'What did my notes say about deep half?', parent: { label: 'BJJ', view: 'bjj' } });

export function bjjBefore(root, ctx) {
  const out = h('div');
  root.append(backBar('BJJ', () => ctx.show('bjj')), header('Before class'), out);
  return () => {
    const cells = toCells(ctx.state.notes);
    const sessions = lastSessions(cells, 3);
    if (!sessions.length) return fill(out, h('p', { class: 'meta' }, 'No notes loaded yet.'));
    const review = reviewTopic(cells, bjjTopics(ctx), sessions, todayISO());
    const tries = toTry(cells, todayISO());
    fill(out,
      tries.length ? [sec('To try'), h('div', { class: 'card' }, tries.map((c) => h('p', { class: 'tip' }, h('span', { class: 'meta' }, `${c.date} `), c.text)))] : null,
      sec('Last sessions'),
      sessions.map((s) => h('div', { class: 'card' }, h('strong', null, `${s.date}${s.location ? ` · ${s.location}` : ''}`), s.tips.map((t) => h('p', { class: 'tip' }, t)))),
      sec('Worth a look'),
      review ? h('div', { class: 'card' }, recallCard(review)) : h('p', { class: 'meta' }, 'No older topic to suggest yet.'));
  };
}

export function bjjStats(root, ctx) {
  const out = h('div');
  root.append(backBar('BJJ', () => ctx.show('bjj')), header('Stats'), out);
  return () => {
    const gyms = byGym(ctx.state.notes);
    if (!gyms.length) return fill(out, h('p', { class: 'meta' }, 'No notes loaded yet.'));
    const [now, prev] = monthStats(ctx.state.notes, todayISO());
    fill(out,
      h('div', { class: 'card' }, h('strong', null, 'This month'), h('p', null, `${now.label}: ${now.hours} h over ${now.sessions} sessions. ${prev.label}: ${prev.hours} h over ${prev.sessions}.`)),
      h('div', { class: 'card' }, h('strong', null, 'Fun facts'), funFacts(ctx.state.notes).map((f) => h('p', null, `${f.label}: ${f.value}`))),
      h('p', { class: 'meta' }, 'Hours and most covered topics per gym. Sessions since 1 October count as GB SG here; your sheet is unchanged.'),
      gyms.map((g) => h('div', { class: 'card' }, h('strong', null, g.name), h('div', { class: 'meta' }, `${g.hours} hours · ${g.sessions} sessions · ${g.tipCount} tips`),
        g.topics.length ? h('p', null, g.topics.map((k) => `${k.word} (${k.count})`).join(', ')) : h('p', { class: 'meta' }, 'No topics found in these notes yet.'))));
  };
}

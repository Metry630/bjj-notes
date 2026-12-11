// Lift: a tracker on any day. On a lifting day, today's lifts come first as cards: every set is one
// tap (Log set), prefilled from the last one, so three triples and then a heavy single are four taps with
// different numbers. Every day: your lifts with the best and the last session of each (tap one for its
// progress), and recent sessions with their numbers. Sets go through the outbox, so a gym basement with
// no signal loses nothing.
import { h, fill, row, header, backBar, sec, stepper, picker, toast, fold } from '../ui.js';
import { info, setsOf, sessions, line, bestE1rm, suggestNext, prFor, exerciseNames, groupByDate, EFFORTS, validEntry, bests, series, liftKey, liftName, uniqueLifts, liftOverview, weekLifting } from '../lifting.js';
import { todayISO } from '../dates.js';
import { addDays, dayLabel } from '../training.js';
import { slotsFor, mondayOf } from '../week.js';
import { uid, clock, plural } from '../util.js';
import { lineChart } from '../charts.js';

const kg = (w) => String(Math.round(w * 100) / 100);

// Server rows plus sets still waiting on the phone, as lift rows.
export function allLifts(ctx) {
  const queued = ctx.state.queue.filter((q) => q.tab === ctx.TABS.lifting && q.op !== 'update').map((q) => ({ ...q.rows[0], created_at: q.rows[0].created_at || q.at, queued: true }));
  const ids = new Set(ctx.state.lifting.map((r) => r.id));
  return [...ctx.state.lifting, ...queued.filter((r) => !ids.has(r.id))];
}

const liftSlots = (ctx, iso) => slotsFor(ctx.week(), [], iso).filter((s) => s.activity === 'lift');

// Today's cards: what his week plans, what he has logged today, and anything he added.
function plannedToday(ctx) {
  const today = todayISO();
  const planned = liftSlots(ctx, today).flatMap((s) => s.lifts);
  const logged = setsOf(allLifts(ctx)).filter((s) => s.date === today).map((s) => s.exercise);
  return uniqueLifts([...planned, ...logged, ...(ctx.state.liftExtra || [])]);
}

// The next day in his week with lifting on it, within a week.
function nextLiftDay(ctx, today) {
  for (let i = 1; i <= 7; i++) {
    const iso = addDays(today, i);
    const slots = liftSlots(ctx, iso);
    if (slots.length) return { iso, lifts: uniqueLifts(slots.flatMap((s) => s.lifts || [])) };
  }
  return null;
}

function exerciseCard(ctx, name, rerender) {
  const ex = info(name);
  const today = todayISO();
  const rows = allLifts(ctx);
  const all = setsOf(rows, name);
  const todays = all.filter((s) => s.date === today);
  const past = sessions(rows, name).filter((s) => s.date < today);
  const last = past[0];
  const sugg = suggestNext(rows.filter((r) => r.date < today), name);
  const lastSet = todays[todays.length - 1];
  const start = lastSet || (sugg ? { w: sugg.weight_kg, r: sugg.reps } : last ? { w: last.sets[last.sets.length - 1].w, r: last.sets[last.sets.length - 1].r } : { w: ex.bodyweight ? 0 : 20, r: 5 });
  const weight = stepper({ label: ex.bodyweight ? 'Added kg' : 'Weight, kg', value: start.w, step: ex.step, min: 0, max: 500, decimals: 2 });
  const reps = stepper({ label: 'Reps', value: start.r, step: 1, min: 1, max: 100 });
  const best = bestE1rm(todays.length ? todays : last?.sets || []);

  const logSet = async () => {
    const w = weight.get();
    const r = reps.get();
    const bad = validEntry({ exercise: name, weight_kg: w, reps: r });
    if (bad) return toast(bad);
    const earlier = setsOf(allLifts(ctx), name);
    const id = uid();
    const at = new Date().toISOString();
    ctx.state.lastSetAt = Date.now();
    await ctx.submit([{ tab: ctx.TABS.lifting, rows: [{ id, date: today, exercise: name, weight_kg: w, sets: 1, reps: r, created_at: at }], at }], () => {}, '');
    const pr = prFor({ w, r }, earlier);
    if (pr.length) toast(`★ New best: ${kg(w)} × ${r}, ${pr[0]}`, { ms: 4000 });
    rerender();
  };

  const effort = todays.length
    ? h('div', { class: 'effortrow' }, h('span', { class: 'meta' }, 'That set felt'),
        picker(EFFORTS, { initial: lastSet?.effort || '', onchange: (v) => ctx.patch(ctx.TABS.lifting, lastSet.id, { effort: v || '' }) }).el)
    : null;

  const chips = todays.map((s, i) =>
    h('button', {
      type: 'button',
      class: `setchip num${i === todays.length - 1 ? ' last' : ''}${s.row.queued ? ' queued' : ''}`,
      'aria-label': `${kg(s.w)} kilograms, ${s.r} reps. Tap for options`,
      onclick: () => {
        const box = h('div', { class: 'setmenu' },
          h('button', { type: 'button', class: 'chipbtn', onclick: () => { weight.set(s.w, true); reps.set(s.r, true); box.remove(); logSet(); } }, 'Same again'),
          h('button', { type: 'button', class: 'chipbtn warn', onclick: () => { box.remove(); ctx.cancel(ctx.TABS.lifting, s.id, `Removed ${kg(s.w)} × ${s.r}.`); } }, 'Remove'));
        chipRow.after(box);
      },
    }, s.w ? `${ex.bodyweight ? '+' : ''}${kg(s.w)} × ${s.r}` : `${s.r} reps`));
  const chipRow = h('div', { class: 'setchips' }, chips.length ? chips : h('span', { class: 'meta' }, 'No sets yet today.'));
  const rest = h('span', { class: 'rest num' });
  if (lastSet) {
    const since = () => Math.max(0, Math.round((Date.now() - Date.parse(lastSet.at || lastSet.row.created_at || new Date().toISOString())) / 1000));
    const tick = () => {
      const sec = since();
      rest.textContent = sec < 3600 ? `Rest ${clock(sec)}` : '';
    };
    tick();
    // The card is on screen by the first tick; once a redraw replaces it, this timer stops.
    const t = setInterval(() => (rest.isConnected ? tick() : clearInterval(t)), 1000);
  }

  return h('section', { class: 'card liftcard', 'aria-label': name },
    h('div', { class: 'lifthead' }, h('h3', null, name), best ? h('span', { class: 'meta' }, todays.length ? 'today, est. 1RM ' : 'est. 1RM ', h('strong', { class: 'num big' }, kg(best))) : null),
    last ? h('p', { class: 'meta' }, `Last time, ${dayLabel(last.date)}: `, h('span', { class: 'num ink' }, line(last.sets, ex.bodyweight))) : h('p', { class: 'meta' }, 'First time logging this one here.'),
    sugg && !todays.length ? h('div', { class: 'suggest' }, h('div', null, h('strong', { class: 'num' }, `Next: ${sugg.sets} × ${sugg.reps}${sugg.weight_kg ? ` @ ${ex.bodyweight ? '+' : ''}${kg(sugg.weight_kg)}` : ''}`), h('div', { class: 'meta' }, sugg.why)),
      h('button', { type: 'button', class: 'chipbtn solid', onclick: () => { weight.set(sugg.weight_kg, true); reps.set(sugg.reps, true); } }, 'Use')) : null,
    h('div', { class: 'labelrow' }, h('span', { class: 'label' }, 'Today'), rest),
    chipRow,
    h('div', { class: 'steppers' }, weight.el, reps.el),
    h('button', { type: 'button', class: 'primary wide logset', onclick: logSet }, 'Log set'),
    effort);
}

// One of his lifts in the list: the last session on the left, the best so far on the right.
function liftRow(ctx, x) {
  return row({
    label: [x.name, x.freshPr ? h('span', { class: 'prstar', 'aria-label': 'new best this week' }, ' ★') : null],
    sub: h('span', { class: 'num' }, `${dayLabel(x.last.date)} · ${line(x.last.sets, x.bodyweight)}`),
    right: h('span', { class: 'best' }, h('span', { class: 'num bestval' }, x.bodyweight ? String(x.best.r) : kg(x.best.w)), h('span', { class: 'bestunit' }, x.bodyweight ? 'best reps' : 'best kg')),
    cls: 'liftrow',
    onclick: () => ctx.show('lift/progress', { param: x.key }),
  });
}

// One day of lifting: each lift with its sets.
function dayBlock(g) {
  const names = uniqueLifts(g.items.map((r) => r.exercise));
  return h('div', { class: 'liftday' },
    h('div', { class: 'liftdate' }, dayLabel(g.date)),
    names.map((n) => h('div', { class: 'liftline' }, h('span', { class: 'liftname' }, n), h('span', { class: 'num' }, line(setsOf(g.items, n), info(n).bodyweight)))));
}

export function lift(root, ctx) {
  const sub = h('p', { class: 'headsub' });
  const cards = h('div');
  const add = h('div');
  const mine = h('div');
  const more = h('div');
  root.append(h('header', { class: 'head' }, h('div', null, h('h1', null, 'Lift'), sub)), cards, add, mine, more);
  const draw = () => {
    const today = todayISO();
    const rows = allLifts(ctx);
    const names = plannedToday(ctx);
    const week = weekLifting(rows, mondayOf(today));
    const next = names.length ? null : nextLiftDay(ctx, today);
    sub.textContent = [
      week.sets ? `This week ${plural(week.days, 'day')}, ${plural(week.sets, 'set')}` : '',
      next ? `next ${dayLabel(next.iso).split(' ')[0]}${next.lifts.length ? `: ${next.lifts.join(', ').toLowerCase()}` : ''}` : '',
    ].filter(Boolean).join(' · ') || (names.length ? 'Log each set as you go' : 'Your lifts and sessions');
    fill(cards, names.map((n) => exerciseCard(ctx, n, draw)));
    const keys = new Set(names.map(liftKey));
    const others = exerciseNames(rows).filter((n) => !keys.has(liftKey(n))).slice(0, 6);
    const other = h('input', { type: 'text', placeholder: 'Other lift', maxlength: '40', 'aria-label': 'Other lift' });
    const addLift = (n) => {
      ctx.state.liftExtra = [...(ctx.state.liftExtra || []), n];
      draw();
    };
    fill(add, h('div', { class: 'addrow' }, h('span', { class: 'label' }, names.length ? 'Add' : 'Log a lift'),
      others.map((n) => h('button', { type: 'button', class: 'pick', onclick: () => addLift(n) }, n)),
      h('form', { class: 'otherlift', onsubmit: (e) => { e.preventDefault(); const v = other.value.trim(); if (v) addLift(liftName(v)); } }, other, h('button', { type: 'submit', class: 'chipbtn' }, 'Add'))));
    const overview = liftOverview(rows, today);
    fill(mine, overview.length ? [sec('Your lifts'), h('div', { class: 'list' }, overview.map((x) => liftRow(ctx, x)))] : null);
    const days = groupByDate(rows).filter((g) => g.date !== today);
    fill(more,
      days.length ? [sec('Recent sessions'), h('div', { class: 'list' }, days.slice(0, 5).map(dayBlock))] : null,
      days.length > 5 ? fold('lift:older', `Older sessions (${days.length - 5})`, h('div', { class: 'list' }, days.slice(5, 60).map(dayBlock))) : null,
      h('div', { class: 'list' }, row({ label: 'Ask the coach', sub: 'Running and lifting, one body', onclick: () => ctx.show('run', { ask: true }) })));
  };
  return draw;
}

// One lift: personal bests, the trend per session and every session. Opened from Your lifts.
export function liftProgress(root, ctx) {
  const out = h('div');
  root.append(backBar('Lift', () => ctx.show('lift')), out);
  return () => {
    const rows = allLifts(ctx);
    const overview = liftOverview(rows, todayISO());
    if (!overview.length) return fill(out, header('Progress'), h('p', { class: 'meta' }, 'Log a few sessions and your progress shows up here.'));
    const x = overview.find((o) => o.key === ctx.state.param) || overview[0];
    const pts = series(rows, x.name);
    const all = sessions(rows, x.name);
    const sets = setsOf(rows, x.name);
    const b = bests(sets);
    const mostReps = sets.reduce((m, s) => (!m || s.r > m.r ? s : m), null);
    fill(out,
      header(x.name, `${plural(x.count, 'session')} since ${dayLabel(all[all.length - 1].date)}`),
      overview.length > 1 ? h('div', { class: 'picks' }, overview.map((o) => h('button', { type: 'button', class: o.key === x.key ? 'pick on' : 'pick', onclick: () => ctx.show('lift/progress', { param: o.key }) }, o.name))) : null,
      h('section', { class: 'card' }, h('div', { class: 'label' }, 'Personal bests'),
        h('div', { class: 'pbgrid' },
          x.bodyweight
            ? [pb('Most reps', `${mostReps.r}${mostReps.w ? ` @ +${kg(mostReps.w)}` : ''}`, dayLabel(mostReps.date)), b.heaviest[1] ? pb('Most added weight', `+${kg(b.heaviest[1].w)} kg`, `${plural(b.heaviest[1].r, 'rep')}, ${dayLabel(b.heaviest[1].date)}`) : null]
            : [b.e1rm ? pb('Est. 1RM', `${kg(b.e1rm.value)} kg`, `${kg(b.e1rm.w)} × ${b.e1rm.r}, ${dayLabel(b.e1rm.date)}`) : null,
              [1, 3, 5].map((n) => (b.heaviest[n] ? pb(`Heaviest ${n}+`, `${kg(b.heaviest[n].w)} kg`, `${plural(b.heaviest[n].r, 'rep')}, ${dayLabel(b.heaviest[n].date)}`) : null))])),
      h('section', { class: 'card' },
        h('div', { class: 'label' }, x.bodyweight ? 'Most reps in a set, per session' : 'Estimated 1RM per session (best set)'),
        pts.length >= 2 ? lineChart(pts.map((p) => ({ x: p.date, y: p.value })), { unit: x.bodyweight ? 'reps' : 'kg', label: `${x.name} progress`, key: `lift-${x.key}` }) : h('p', { class: 'meta' }, 'Two sessions and the line appears.')),
      sec('Every session'),
      h('div', { class: 'list' }, all.map((s) => h('div', { class: 'liftday' }, h('div', { class: 'liftdate' }, dayLabel(s.date)), h('div', { class: 'num' }, line(s.sets, x.bodyweight))))),
      h('button', { type: 'button', class: 'secondary wide', onclick: () => { ctx.state.liftExtra = [...(ctx.state.liftExtra || []), x.name]; ctx.show('lift'); } }, `Log ${x.name.toLowerCase()} today`));
  };
}

const pb = (label, value, sub) => h('div', { class: 'pb' }, h('div', { class: 'meta' }, label), h('div', { class: 'num big' }, value), h('div', { class: 'meta' }, sub));

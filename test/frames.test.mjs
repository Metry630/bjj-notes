// Stills from class videos: which months to fetch, filtering, and the IndexedDB copy. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dueMonths, cleanFrames, framesFor, frameSrc, frameStore, frameTab, isVideoTip } from '../src/frames.js';
import { tipsFor, socialPicks, groupTopics } from '../src/journal.js';

const tip = (id, date, created, extra = {}) => ({ id, activity: 'dance', session_date: date, topic: 'turn', text: 'cue', tags: 'salsa,class,breakdown', created_at: created, ...extra });
const NOW = Date.parse('2026-12-10T00:00:00Z');

test('a class-video tip is a dance tip tagged breakdown', () => {
  assert.equal(isVideoTip(tip('a', '2026-11-23', '')), true);
  assert.equal(isVideoTip({ activity: 'dance', tags: 'salsa,class' }), false);
  assert.equal(isVideoTip({ activity: 'philosophy', tags: 'breakdown' }), false);
});

test('months are due when new, when a newer tip lands, or briefly while stills may be on their way', () => {
  const journal = [
    tip('a', '2026-11-23', '2026-12-09T16:00:00Z'),
    tip('b', '2026-11-30', '2026-12-09T16:01:00Z'),
    tip('c', '2026-12-07', '2026-12-09T16:02:00Z'),
    { ...tip('d', '2026-10-01', '2026-12-09T16:03:00Z'), tags: 'salsa,class' }, // his own note: no stills
    { ...tip('e', '2026-09-01', '2026-12-09T16:04:00Z'), hidden: 'yes' },
  ];
  assert.deepEqual(dueMonths(journal, {}, NOW), [{ month: '2026-11', tip: '2026-12-09T16:01:00Z' }, { month: '2026-12', tip: '2026-12-09T16:02:00Z' }]);
  const fresh = { '2026-11': { tip: '2026-12-09T16:01:00Z', at: NOW - 3600e3 }, '2026-12': { tip: '2026-12-09T16:02:00Z', at: NOW - 3600e3 } };
  assert.deepEqual(dueMonths(journal, fresh, NOW), []);
  // a copy older than 6 hours of a month whose newest tip is under 2 days old: check again
  const stale = { ...fresh, '2026-12': { tip: '2026-12-09T16:02:00Z', at: NOW - 7 * 3600e3 } };
  assert.deepEqual(dueMonths(journal, stale, NOW).map((d) => d.month), ['2026-12']);
  // a week later the same copy is settled
  assert.deepEqual(dueMonths(journal, stale, NOW + 7 * 864e5), []);
  // a newer class video in November
  assert.deepEqual(dueMonths([...journal, tip('f', '2026-11-28', '2026-12-10T09:00:00Z')], fresh, NOW).map((d) => d.month), ['2026-11']);
});

test('only rows with an id and clean base64 are kept', () => {
  const rows = [{ id: 'f1', data: 'QUJD' }, { id: 'f2', data: '' }, { id: '', data: 'QUJD' }, { id: 'f3', data: 'QU<JD' }, { id: 'f4', data: 'QUJD', hidden: 'yes' }];
  assert.deepEqual(cleanFrames(rows).map((r) => r.id), ['f1']);
  assert.deepEqual(cleanFrames(null), []);
});

test('stills per move and per class, in the order they happened', () => {
  const frames = [
    { id: 'b', session_date: '2026-11-30', source_id: 'video-2', topic: 'Copa', t: '40' },
    { id: 'a', session_date: '2026-11-30', source_id: 'video-2', topic: 'copa', t: '5.5' },
    { id: 'c', session_date: '2026-11-23', source_id: 'video-1', topic: 'side basic', t: '298' },
    { id: 'd', session_date: '2026-11-30', source_id: 'video-1', topic: '', t: '1' },
  ];
  assert.deepEqual(framesFor(frames, { topic: 'copa' }).map((f) => f.id), ['a', 'b']);
  assert.deepEqual(framesFor(frames, { date: '2026-11-30' }).map((f) => f.id), ['d', 'a', 'b']);
  assert.deepEqual(framesFor(frames).map((f) => f.id), ['c', 'd', 'a', 'b']);
});

test('image data only ever becomes a data: URL of an image type', () => {
  assert.equal(frameSrc({ mime: 'image/png', data: 'QUJD' }), 'data:image/png;base64,QUJD');
  assert.equal(frameSrc({ mime: 'text/html', data: 'QUJD' }), 'data:image/jpeg;base64,QUJD');
});

test('the phone keeps a copy per month and fetches only what is due', async () => {
  const kv = new Map();
  const idb = { get: async (_s, k) => kv.get(k), put: async (_s, v, k) => void kv.set(k, v) };
  const calls = [];
  const api = { batch: async (cs) => { calls.push(cs.map((c) => c.tab)); return cs.map((c) => ({ ok: true, rows: c.tab === frameTab('2026-11') ? [{ id: 'f1', topic: 'turn', session_date: '2026-11-23', t: '1', data: 'QUJD' }] : [] })); } };
  let now = NOW;
  const journal = [tip('a', '2026-11-23', '2026-12-09T16:00:00Z')];
  const store = frameStore({ idb, api, now: () => now });
  assert.deepEqual(await store.load(), []);
  assert.equal(await store.sync(journal), true);
  assert.deepEqual(calls, [['App · Frames 2026-11']]);
  assert.deepEqual(store.all().map((f) => f.id), ['f1']);
  assert.equal(await store.sync(journal), false); // nothing new: no request
  assert.equal(calls.length, 1);
  // a fresh start reads the copy back without the network
  const again = frameStore({ idb, api, now: () => now });
  assert.deepEqual((await again.load()).map((f) => f.id), ['f1']);
  assert.equal(await again.sync(journal), false);
  assert.equal(calls.length, 1);
});

test('a failed or broken storage never loses the stills already in memory', async () => {
  const idb = { get: async () => { throw new Error('no_idb'); }, put: async () => { throw new Error('no_idb'); } };
  const api = { batch: async (cs) => cs.map(() => ({ ok: true, rows: [{ id: 'f1', data: 'QUJD' }] })) };
  const store = frameStore({ idb, api, now: () => NOW });
  assert.deepEqual(await store.load(), []);
  assert.equal(await store.sync([tip('a', '2026-11-23', '2026-12-09T16:00:00Z')]), true);
  assert.equal(store.all().length, 1);
});

test('on a day with both, his own notes come first and each source keeps its order', () => {
  const journal = [
    tip('video-1-1', '2026-12-07', 'x', { source_id: 'video-1', seq: 1, text: 'teacher one' }),
    { id: 'n-1', activity: 'dance', session_date: '2026-12-07', topic: 'turns', text: 'mine one', tags: 'salsa,class', source_id: 'n', seq: 1 },
    tip('video-1-2', '2026-12-07', 'x', { source_id: 'video-1', seq: 2, text: 'teacher two' }),
    { id: 'n-2', activity: 'dance', session_date: '2026-12-07', topic: 'turns', text: 'mine two', tags: 'salsa,class', source_id: 'n', seq: 2 },
  ];
  assert.deepEqual(tipsFor(journal, 'dance').map((t) => t.text), ['mine one', 'mine two', 'teacher one', 'teacher two']);
});

test('before a social, moves only seen in class videos are still being learned', () => {
  const journal = [
    { id: 'n-1', activity: 'dance', session_date: '2026-12-07', topic: 'copa', text: 'my cue', tags: 'bachata,class', seq: 1 },
    tip('v-1', '2026-11-30', 'x', { topic: 'copa', tags: 'bachata,class,breakdown', text: 'teacher cue' }),
    tip('v-2', '2026-11-30', 'x', { topic: 'dile que no', tags: 'bachata,class,breakdown', text: 'turn yourself' }),
  ];
  const picks = socialPicks(groupTopics(tipsFor(journal, 'dance'), []), () => 'new', () => 0.5);
  const bachata = picks.find((p) => p.style === 'bachata');
  assert.deepEqual(bachata.got.map((m) => [m.name, m.cue]), [['copa', 'my cue']]);
  assert.deepEqual(bachata.learning.map((m) => [m.name, m.cue]), [['dile que no', 'turn yourself']]);
});

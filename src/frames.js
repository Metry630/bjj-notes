// Stills from class videos. A laptop session (or the routine, for videos added in the app) writes
// them to one tab per month, "App · Frames YYYY-MM": {id, source_id, session_date, style, topic, t,
// caption, mime, data}, each `data` one base64 JPEG small enough for a cell (40,000 characters).
// Captions are Claude's and the app says so. The phone fetches a month only when it has class-video
// tips newer than its copy, and keeps the stills in IndexedDB: localStorage is too small for them.
import { topicKey, isVideoTip } from './journal.js';

export { isVideoTip };

export const frameTab = (month) => `App · Frames ${month}`;
const MONTH = /^\d{4}-\d{2}$/;
const B64 = /^[A-Za-z0-9+/=]+$/;
const RECENT_MS = 2 * 864e5; // stills can land a little after the tips they belong to
const RECHECK_MS = 6 * 36e5;

// Months to fetch. `have` maps month -> { tip, at }: the newest class-video tip that month's copy
// covers, and when it was fetched. A month is due when a newer tip exists, or when its newest tip
// is under 2 days old and the copy over 6 hours old (stills may have still been on their way).
export function dueMonths(journal, have = {}, now = Date.now()) {
  const newest = new Map();
  for (const r of journal || []) {
    if (!isVideoTip(r) || r.hidden) continue;
    const m = String(r.session_date || '').slice(0, 7);
    if (!MONTH.test(m)) continue;
    const at = String(r.created_at || '');
    if (!newest.has(m) || at > newest.get(m)) newest.set(m, at);
  }
  return [...newest]
    .filter(([m, at]) => {
      const h = have[m];
      if (!h) return true;
      if (at > String(h.tip || '')) return true;
      return now - (Date.parse(at) || 0) < RECENT_MS && now - (Number(h.at) || 0) > RECHECK_MS;
    })
    .map(([month, tip]) => ({ month, tip }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

// Rows worth keeping from a fetched tab: an id and image data, nothing hidden.
export const cleanFrames = (rows) => (rows || []).filter((r) => r && r.id && r.data && !r.hidden && B64.test(String(r.data)));

// Stills for one move (topic key) and/or one class (date), in the order they happened.
export function framesFor(frames, { topic, date } = {}) {
  return (frames || [])
    .filter((f) => (topic == null || topicKey(f.topic) === topic) && (date == null || String(f.session_date) === date))
    .sort((a, b) => String(a.session_date).localeCompare(String(b.session_date)) || String(a.source_id).localeCompare(String(b.source_id)) || Number(a.t) - Number(b.t));
}

export const frameSrc = (f) => `data:${/^image\/(jpeg|png|webp)$/.test(String(f.mime)) ? f.mime : 'image/jpeg'};base64,${f.data}`;

// Loads the stills kept on this phone and fetches due months. `idb` and `api` come from the app (or
// a test). Failures leave the old copy in place; the next sync tries again.
export function frameStore({ idb, api, now = () => Date.now() }) {
  let have = {};
  const months = new Map();
  const all = () => [...months.values()].flat();
  return {
    all,
    async load() {
      try {
        have = (await idb.get('kv', 'frames:have')) || {};
        for (const m of Object.keys(have)) months.set(m, (await idb.get('kv', `frames:${m}`)) || []);
      } catch {
        have = {};
      }
      return all();
    },
    // Resolves true when the stills changed.
    async sync(journal) {
      const due = dueMonths(journal, have, now());
      if (!due.length) return false;
      const results = await api.batch(due.map((d) => ({ action: 'get', tab: frameTab(d.month) })));
      let changed = false;
      for (let i = 0; i < due.length; i++) {
        const r = results[i];
        if (!r || !r.ok) continue;
        const { month, tip } = due[i];
        const rows = cleanFrames(r.rows);
        const before = (months.get(month) || []).map((f) => f.id).join();
        months.set(month, rows);
        have[month] = { tip, at: now() };
        if (rows.map((f) => f.id).join() !== before) changed = true;
        try {
          await idb.put('kv', rows, `frames:${month}`);
        } catch {
          // kept in memory; fetched again next time the app opens
        }
      }
      try {
        await idb.put('kv', have, 'frames:have');
      } catch {
        // as above
      }
      return changed;
    },
  };
}

#!/usr/bin/env node
// The routine's door to the sheet. Reads BJJ_API_URL and BJJ_AGENT_TOKEN from the environment and
// never prints either. Goes through curl (stdin body) so the token stays out of argv and the
// cloud proxy settings are honoured.
//
//   node tools/sheet.mjs ping
//   node tools/sheet.mjs notes                 one line per session: row, date, location, hours, cells
//   node tools/sheet.mjs notes --json
//   node tools/sheet.mjs get "App · Inbox" [--status new]
//   node tools/sheet.mjs inbox | questions | feedback    shortcuts for status=new
//   node tools/sheet.mjs settings
//   node tools/sheet.mjs file-session session.json     {"date":"YYYY-MM-DD","location","hours","cells":[...]}
//       fills that date's row if it exists (empty cells only, tips after his), else adds a row in
//       date order. A failed save leaves nothing behind. (append-session is the old name.)
//   node tools/sheet.mjs fill-cells <row> <col> values.json   write into EMPTY cells of one row
//   node tools/sheet.mjs prune-row <row> <shown date>   delete a row holding nothing but that date
//   node tools/sheet.mjs inspect <row>                  shown values, formats, validation rules
//   node tools/sheet.mjs add-option <col> <value>       add a value to a column's dropdown lists
//   node tools/sheet.mjs add "App · Log" rows.json      JSON array of row objects
//   node tools/sheet.mjs update "App · Inbox" <id> fields.json
//   node tools/sheet.mjs audio <inbox_id> <out-file>    joins a recording's slices into a file
//   node tools/sheet.mjs audio-done <inbox_id>          clears its slices once transcribed
//   node tools/sheet.mjs decisions                      open and newly answered decisions
//
// Class videos added in the app (Inbox items tagged breakdown with images, see CLAUDE.md):
//   node tools/sheet.mjs video <inbox_id> <dir>          contact sheets (sheet-<n>.jpg: numbered tiles with
//                                                       times) and the stills (still-<i>.jpg, stills.json)
//   node tools/sheet.mjs frames-add <inbox_id> <dir> picks.json   [{i, topic, caption}]: those stills go
//                                                       to "App · Frames YYYY-MM" for the app to show
//
// Running coach (see COACH.md):
//   node tools/sheet.mjs coach                          new messages, oldest first
//   node tools/sheet.mjs coach-context                  profile (incl. his week), plan, recent runs and exchanges,
//                                                       BJJ, lifting and dance load (last 14 days)
//   node tools/sheet.mjs images <coach_id|inbox_id> <dir>  writes a message's or note's screenshots as <dir>/<part>.jpg
//   node tools/sheet.mjs images-done <coach_id>         clears its screenshot slices once read
//
// Any *.json argument may be "-" to read from stdin.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isBundle, unpackFrames } from '../src/bundle.js';

export function call(action, payload = {}, env = process.env) {
  const url = env.BJJ_API_URL;
  const token = env.BJJ_AGENT_TOKEN;
  if (!url || !token) throw new Error('BJJ_API_URL and BJJ_AGENT_TOKEN must be set');
  const body = JSON.stringify({ ...payload, action, token });
  let raw;
  try {
    raw = execFileSync(
      'curl',
      ['-sS', '-L', '--max-time', '90', '--retry', '2', '-H', 'Content-Type: text/plain;charset=utf-8', '--data-binary', '@-', url],
      { input: body, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
    );
  } catch (err) {
    throw new Error(`curl failed: ${String(err.stderr || err.message).split(token).join('[token]')}`);
  }
  let res;
  try {
    res = JSON.parse(raw);
  } catch {
    throw new Error(`not JSON from the API (first 200 chars): ${raw.slice(0, 200)}`);
  }
  if (!res.ok) throw new Error(`API error: ${res.error}`);
  return res;
}

export function formatNotes(res) {
  return res.rows.map((r) => `${r.row}\t${r.cells.slice(0, 3).join('\t')}\t${r.cells.slice(3).join(' | ')}`).join('\n');
}

// Joins slices 1..total of one upload (a recording, or one screenshot). Throws if any slice is
// missing, so a half-uploaded file is left for the next run. A recording uploads while he is still
// talking: those slices carry total 500 ("not known yet") and the ones sent after Stop carry the
// real total, so the smallest total is the true one.
export function assembleSlices(rows) {
  const total = Math.min(...rows.map((r) => Number(r.total) || Infinity));
  const bySeq = new Map(rows.map((r) => [Number(r.seq), r]));
  const missing = [];
  for (let i = 1; i <= total; i++) if (!bySeq.has(i)) missing.push(i);
  if (missing.length) throw new Error(`incomplete: ${total - missing.length}/${total} slices uploaded`);
  const b64 = Array.from({ length: total }, (_, i) => String(bySeq.get(i + 1).data)).join('');
  return { bytes: Buffer.from(b64, 'base64'), mime: String(rows[0].mime), slices: total, rowIds: rows.map((r) => r.id) };
}

export function assembleAudio(rows, inboxId) {
  const mine = rows.filter((r) => String(r.inbox_id) === String(inboxId) && r.status !== 'done');
  if (!mine.length) throw new Error(`no audio for ${inboxId}`);
  return assembleSlices(mine);
}

// The screenshots of one coach message, part by part. `expected` is the message's `images` count:
// fewer parts than that means the phone is still uploading.
export function assembleImages(rows, coachId, expected) {
  const mine = rows.filter((r) => (String(r.coach_id) === String(coachId) || String(r.inbox_id) === String(coachId)) && r.status !== 'done');
  const parts = [...new Set(mine.map((r) => Number(r.part)))].sort((a, b) => a - b);
  if (parts.length < Number(expected || 0)) throw new Error(`incomplete: ${parts.length}/${expected} screenshots uploaded`);
  return parts.map((part) => ({ part, ...assembleSlices(mine.filter((r) => Number(r.part) === part)) }));
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// App · Frames rows for the stills picked from a class video ([{ i, topic, caption }]). The caption
// is Claude's and says only what the still shows. Ids are fixed, so a re-run adds nothing twice.
export function framesRows(item, stills, picks, readStill) {
  const date = String(item.session_date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`note ${item.id} has no session date`);
  const styles = String(item.tags || '').split(',').map((t) => t.trim()).filter((t) => t === 'salsa' || t === 'bachata');
  return picks.map((p) => {
    const still = stills.find((x) => Number(x.i) === Number(p.i));
    if (!still) throw new Error(`no still ${p.i}`);
    const data = Buffer.from(readStill(still.i)).toString('base64');
    if (data.length > 40000) throw new Error(`still ${p.i} is too big for one cell`);
    return { id: `${item.id}-${still.i}`, source_id: String(item.id), session_date: date, style: styles.length === 1 ? styles[0] : '', topic: String(p.topic || '').trim(), t: String(still.t), caption: String(p.caption || '').trim(), mime: 'image/jpeg', data };
  });
}

// "3/11/26" -> "2026-11-03"; anything else -> "".
export function isoFromSheet(shown) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(String(shown).trim());
  if (!m) return '';
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
}

// Everything the coach reads before replying, in one go. JSON cells (race, ladder) are parsed.
export function coachContext({ profile, plan, runs, coach, notes, lifting = [], inbox = [] }, today = new Date().toISOString().slice(0, 10)) {
  const parse = (v) => {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  };
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 14 * 864e5).toISOString().slice(0, 10);
  const byTime = (key) => (a, b) => String(a[key]).localeCompare(String(b[key]));
  return {
    today,
    profile: Object.fromEntries(profile.filter((r) => !r.hidden).map((r) => [r.id, parse(r.value)])),
    plan: plan.filter((r) => !r.hidden).map(({ _row, ...w }) => w),
    recent_runs: runs.filter((r) => !r.hidden).sort(byTime('date')).slice(-12).map(({ _row, ...r }) => r),
    recent_exchanges: coach
      .filter((r) => !r.hidden && r.status === 'answered')
      .sort(byTime('created_at'))
      .slice(-10)
      .map((r) => ({ created_at: r.created_at, kind: r.kind, run_date: r.run_date, text: r.text, feel: r.feel, pain: r.pain, reply: r.reply })),
    bjj_last_14_days: (notes?.rows ?? [])
      .map((r) => ({ date: isoFromSheet(r.cells[0]), hours: r.cells[2] || '' }))
      .filter((s) => s.date && s.date >= since && s.date <= today),
    // One row per set (or per group of identical sets in rows from the first Lift screen).
    lifting_last_14_days: lifting
      .filter((r) => !r.hidden && r.status !== 'cancelled' && r.date >= since && r.date <= today)
      .sort(byTime('created_at'))
      .map((r) => ({ date: r.date, exercise: r.exercise, weight_kg: r.weight_kg, sets: r.sets, reps: r.reps, effort: r.effort || '' })),
    dance_last_14_days: inbox
      .filter((r) => !r.hidden && r.activity === 'dance' && !['cancelled', 'test'].includes(r.status) && r.session_date >= since && r.session_date <= today)
      .map((r) => ({ date: r.session_date, hours: r.hours || '', tags: r.tags || '' })),
  };
}

const readJson = (arg) => JSON.parse(arg === '-' ? readFileSync(0, 'utf8') : readFileSync(arg, 'utf8'));

function main(argv) {
  const [cmd, ...rest] = argv;
  const flag = (name) => {
    const i = rest.indexOf(name);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  const print = (x) => process.stdout.write(`${typeof x === 'string' ? x : JSON.stringify(x, null, 2)}\n`);
  const status = (rows, s) => (s ? rows.filter((r) => r.status === s) : rows);
  switch (cmd) {
    case 'ping':
      return print(call('ping'));
    case 'notes': {
      const res = call('notes');
      return print(rest.includes('--json') ? res : `total_hours=${res.total_hours}\n${formatNotes(res)}`);
    }
    case 'get':
      return print(status(call('get', { tab: rest[0] }).rows, flag('--status')));
    case 'inbox':
      return print(status(call('get', { tab: 'App · Inbox' }).rows, 'new'));
    case 'questions':
      return print(status(call('get', { tab: 'App · Questions' }).rows, 'new'));
    case 'feedback':
      return print(status(call('get', { tab: 'App · Feedback' }).rows, 'new'));
    case 'settings':
      return print(call('settings'));
    case 'append-session':
    case 'file-session':
      return print(call('fileSession', readJson(rest[0])));
    case 'fill-cells':
      return print(call('fillCells', { row: Number(rest[0]), col: Number(rest[1]), values: readJson(rest[2]) }));
    case 'prune-row':
      return print(call('pruneRow', { row: Number(rest[0]), expect: rest[1] }));
    case 'inspect':
      return print(call('inspect', { row: Number(rest[0]) }));
    case 'add-option':
      return print(call('addListOption', { col: Number(rest[0]), value: rest[1] }));
    case 'add':
      return print(call('add', { tab: rest[0], rows: readJson(rest[1]) }));
    case 'update':
      return print(call('update', { tab: rest[0], id: rest[1], fields: readJson(rest[2]) }));
    case 'audio': {
      const a = assembleAudio(call('get', { tab: 'App · Audio' }).rows, rest[0]);
      writeFileSync(rest[1], a.bytes);
      return print({ file: rest[1], bytes: a.bytes.length, mime: a.mime, slices: a.slices });
    }
    case 'audio-done': {
      const rows = call('get', { tab: 'App · Audio' }).rows.filter((r) => String(r.inbox_id) === rest[0]);
      for (const r of rows) call('update', { tab: 'App · Audio', id: r.id, fields: { data: '', status: 'done' } });
      return print({ cleared: rows.length });
    }
    case 'decisions':
      return print(call('get', { tab: 'App · Decisions' }).rows.filter((r) => r.status === 'open' || (r.status === 'answered' && !r.acted_at)));
    case 'coach':
      return print(status(call('get', { tab: 'App · Coach' }).rows, 'new').sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))));
    case 'coach-context': {
      const rows = (tab) => {
        try {
          return call('get', { tab }).rows;
        } catch {
          return []; // tab not made yet
        }
      };
      return print(coachContext({
        profile: rows('App · Profile'),
        plan: rows('App · Plan'),
        runs: rows('App · Runs'),
        coach: rows('App · Coach'),
        notes: call('notes'),
        lifting: rows('App · Lifting'),
        inbox: rows('App · Inbox'),
      }, new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(new Date())));
    }
    case 'images': {
      const msg = ['App · Coach', 'App · Inbox'].map((tab) => call('get', { tab }).rows.find((r) => String(r.id) === rest[0])).find(Boolean);
      if (!msg) throw new Error(`no coach message or note ${rest[0]}`);
      const parts = assembleImages(call('get', { tab: 'App · Images' }).rows, rest[0], msg.images);
      mkdirSync(rest[1], { recursive: true });
      return print(parts.map((p) => {
        const file = `${rest[1]}/${p.part}.${EXT[p.mime] || 'img'}`;
        writeFileSync(file, p.bytes);
        return { file, bytes: p.bytes.length, mime: p.mime };
      }));
    }
    case 'video': {
      const item = call('get', { tab: 'App · Inbox' }).rows.find((r) => String(r.id) === rest[0]);
      if (!item) throw new Error(`no note ${rest[0]}`);
      const parts = assembleImages(call('get', { tab: 'App · Images' }).rows, rest[0], item.images);
      mkdirSync(rest[1], { recursive: true });
      const out = { sheets: [], stills: 0 };
      for (const p of parts) {
        if (isBundle(p.bytes)) {
          const stills = unpackFrames(new Uint8Array(p.bytes));
          for (const x of stills) writeFileSync(`${rest[1]}/still-${x.i}.jpg`, x.bytes);
          writeFileSync(`${rest[1]}/stills.json`, JSON.stringify(stills.map(({ i, t }) => ({ i, t }))));
          out.stills = stills.length;
        } else {
          const file = `${rest[1]}/sheet-${p.part}.jpg`;
          writeFileSync(file, p.bytes);
          out.sheets.push(file);
        }
      }
      return print(out);
    }
    case 'frames-add': {
      const item = call('get', { tab: 'App · Inbox' }).rows.find((r) => String(r.id) === rest[0]);
      if (!item) throw new Error(`no note ${rest[0]}`);
      const rows = framesRows(item, JSON.parse(readFileSync(`${rest[1]}/stills.json`, 'utf8')), readJson(rest[2]), (i) => readFileSync(`${rest[1]}/still-${i}.jpg`));
      const tab = `App · Frames ${String(item.session_date).slice(0, 7)}`;
      let added = 0;
      for (let i = 0; i < rows.length; i += 8) added += call('add', { tab, rows: rows.slice(i, i + 8) }).added.length;
      return print({ tab, added });
    }
    case 'images-done': {
      const rows = call('get', { tab: 'App · Images' }).rows.filter((r) => (String(r.coach_id) === rest[0] || String(r.inbox_id) === rest[0]) && r.status !== 'done');
      for (const r of rows) call('update', { tab: 'App · Images', id: r.id, fields: { data: '', status: 'done' } });
      return print({ cleared: rows.length });
    }
    default:
      process.stderr.write('usage: see the header of tools/sheet.mjs\n');
      process.exit(2);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exit(1);
  }
}

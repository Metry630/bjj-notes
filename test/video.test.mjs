// Class videos added in the app: sound read straight out of the file, stills packed for upload, and
// the uploads that carry them. Fixtures are synthetic (ffmpeg test patterns and sine tones).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extractAac, aacTrack, readMoov, chunkPlan, parseAsc, adtsHeader, boxes, filmedAt } from '../src/mp4.js';
import { packFrames, unpackFrames, isBundle } from '../src/bundle.js';
import { stillTimes, tileAt, sheetSize, fit, MAX_STILLS, PER_SHEET } from '../src/videoframes.js';
import { inboxRow, imageRows, nextPart, progress, chunkRows, sliceCount, SLICE_BYTES } from '../src/voice.js';
import { framesRows } from '../tools/sheet.mjs';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const reader = (buf) => async (o, n) => new Uint8Array(buf.subarray(o, o + n));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

// The hashes are of `ffmpeg -i <fixture> -map 0:a:<n> -c copy -f adts`: the same stream, byte for byte.
test('the AAC track comes out as ADTS identical to ffmpeg, skipping a track it is not', async () => {
  const mov = fixture('two-tracks.mov'); // PCM track first, AAC second, moov at the end (as an iPhone writes)
  const a = await extractAac(reader(mov), mov.length);
  assert.equal(sha(a.bytes), 'b510fbaecbe2716712fab9939a037c3d39fdabc6ef336b478e960c145d7de4f6');
  assert.deepEqual([a.rate, a.channels, Math.round(a.seconds * 10)], [48000, 2, 12]);
  const mp4 = fixture('faststart.mp4'); // moov first, one mono track
  const b = await extractAac(reader(mp4), mp4.length);
  assert.equal(sha(b.bytes), 'f4a8fc279a30a3f36c8520be7694d825a83eafca4240d6e0f90b4a5d2872dc0c');
  assert.deepEqual([b.rate, b.channels], [44100, 1]);
});

test('the day a video was filmed comes from its movie header', async () => {
  const mp4 = fixture('faststart.mp4'); // made with creation_time 2026-11-23T12:32:02Z
  assert.equal((await extractAac(reader(mp4), mp4.length)).filmed.toISOString(), '2026-11-23T12:32:02.000Z');
  const mov = fixture('two-tracks.mov'); // no creation time set
  assert.equal(filmedAt(await readMoov(reader(mov), mov.length)), null);
});

test('a video without sound, or not a video at all, says so', async () => {
  const v = fixture('video-only.mp4');
  await assert.rejects(extractAac(reader(v), v.length), /no_aac/);
  const junk = new Uint8Array(64).fill(7);
  await assert.rejects(extractAac(reader(junk), junk.length), /bad_file|no_moov/);
});

test('sound past the size limit is cut at a whole frame, and says how much was kept', async () => {
  const mov = fixture('two-tracks.mov');
  const full = await extractAac(reader(mov), mov.length);
  const cut = await extractAac(reader(mov), mov.length, { maxBytes: 4000 });
  assert.ok(cut.bytes.length <= 4000 && cut.bytes.length > 3000);
  assert.deepEqual(cut.bytes, full.bytes.subarray(0, cut.bytes.length));
  assert.ok(cut.kept < full.kept);
});

test('the track tables: sizes, chunk offsets and the sample-to-chunk runs', async () => {
  const mov = fixture('two-tracks.mov');
  const t = aacTrack(await readMoov(reader(mov), mov.length));
  const plan = chunkPlan(t);
  assert.equal(plan.reduce((n, c) => n + c.sizes.length, 0), t.sizes.length);
  // runs: chunks 1-2 hold 3 frames each, chunk 3 on holds 1
  assert.deepEqual(chunkPlan({ sizes: [1, 2, 3, 4, 5, 6, 7, 8], chunks: [100, 200, 300, 400], runs: [{ first: 1, per: 3 }, { first: 3, per: 1 }] }), [
    { offset: 100, sizes: [1, 2, 3] },
    { offset: 200, sizes: [4, 5, 6] },
    { offset: 300, sizes: [7] },
    { offset: 400, sizes: [8] },
  ]);
});

test('AudioSpecificConfig and the ADTS header bits', () => {
  assert.deepEqual(parseAsc(Uint8Array.of(0x11, 0x90)), { aot: 2, freqIndex: 3, rate: 48000, channels: 2 }); // AAC LC 48k stereo
  assert.deepEqual(parseAsc(Uint8Array.of(0x12, 0x08)), { aot: 2, freqIndex: 4, rate: 44100, channels: 1 });
  // LC, 48 kHz, stereo, 100-byte frame: length 107
  assert.deepEqual([...adtsHeader({ aot: 2, freqIndex: 3, channels: 2 }, 100)], [0xff, 0xf1, 0x4c, 0x80, 0x0d, 0x7f, 0xfc]);
});

test('boxes: 64-bit sizes, and nothing past a malformed one', () => {
  const big = Uint8Array.of(0, 0, 0, 1, 0x6d, 0x64, 0x61, 0x74, 0, 0, 0, 0, 0, 0, 0, 20, 1, 2, 3, 4, 0, 0, 0, 99, 0x66, 0x72, 0x65, 0x65);
  assert.deepEqual(boxes(big), [{ type: 'mdat', start: 16, end: 20 }]);
});

test('stills pack into one upload and come back with their times', () => {
  const frames = [{ t: 1.5, bytes: Uint8Array.of(0xff, 0xd8, 1, 0xff, 0xd9) }, { t: 4, bytes: Uint8Array.of(0xff, 0xd8, 2, 3, 0xff, 0xd9) }];
  const packed = packFrames(frames);
  assert.equal(isBundle(packed), true);
  assert.deepEqual(unpackFrames(packed).map((f) => [f.i, f.t, [...f.bytes]]), [[1, 1.5, [0xff, 0xd8, 1, 0xff, 0xd9]], [2, 4, [0xff, 0xd8, 2, 3, 0xff, 0xd9]]]);
  assert.equal(isBundle(Uint8Array.of(0xff, 0xd8, 0xff)), false);
  assert.throws(() => unpackFrames(packed.subarray(0, packed.length - 2)), /cut_short/);
});

test('when stills are taken: every 2 s or more, centred, never more than the cap', () => {
  assert.deepEqual(stillTimes(7), { step: 2, times: [1, 3, 5] });
  const long = stillTimes(568);
  assert.equal(long.step, 5);
  assert.ok(long.times.length <= MAX_STILLS);
  assert.ok(long.times.every((t) => t < 568));
  assert.deepEqual(stillTimes(0), { step: 0, times: [] });
});

test('contact sheet layout: 4 across, a new sheet every 24', () => {
  const tile = fit(1080, 1920, 240);
  assert.deepEqual(tile, { w: 135, h: 240 });
  assert.deepEqual(tileAt(0, tile), { sheet: 0, x: 4, y: 4 });
  assert.deepEqual(tileAt(5, tile), { sheet: 0, x: 143, y: 248 });
  assert.equal(tileAt(PER_SHEET, tile).sheet, 1);
  assert.deepEqual(sheetSize(24, tile), { w: 560, h: 1468 });
});

test('a class video uploads its sound, then its images, then the Inbox item with the image count', () => {
  const r = { id: 'r1', meta: { session_date: '2026-12-09', activity: 'dance', tags: ['salsa', 'class', 'breakdown'] }, sent: 2, bytes: 2 * SLICE_BYTES, parts: [{ part: 1, mime: 'image/jpeg', bytes: 10, sent: 0 }, { part: 2, mime: 'image/jpeg', bytes: SLICE_BYTES * 9 + 1, sent: 0 }] };
  assert.equal(inboxRow(r).images, 2);
  assert.equal(inboxRow({ ...r, parts: [] }).images, undefined);
  let step = nextPart(r.parts);
  assert.deepEqual([step.part.part, step.from, step.to], [1, 0, 1]);
  r.parts[0].sent = 1;
  step = nextPart(r.parts);
  assert.deepEqual([step.part.part, step.from, step.to], [2, 0, 8]);
  r.parts[1].sent = 8;
  assert.deepEqual([nextPart(r.parts).from, nextPart(r.parts).to], [8, 10]);
  r.parts[1].sent = 10;
  assert.equal(nextPart(r.parts), null);
  assert.deepEqual(progress(r), { sent: 13, total: 2 + 1 + sliceCount(SLICE_BYTES * 9 + 1) });
});

test('image rows: fixed ids, the part they belong to, base64 slices the sheet accepts', () => {
  const bytes = new Uint8Array(SLICE_BYTES + 5).fill(65);
  const rows = imageRows('r1', { part: 3, mime: 'image/jpeg' }, bytes, { from: 0, to: 2 });
  assert.deepEqual(rows.map((x) => [x.id, x.inbox_id, x.part, x.seq, x.total]), [['r1.3-1', 'r1', 3, 1, 2], ['r1.3-2', 'r1', 3, 2, 2]]);
  assert.equal(rows[0].data.length, 40000);
  assert.equal(Buffer.from(rows[1].data, 'base64').length, 5);
});

test('a file kept on the phone is stored in pieces that join back exactly', () => {
  const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
  const rows = chunkRows('x', bytes, 300);
  assert.deepEqual(rows.map((r) => [r.seq, r.data.byteLength]), [[0, 300], [1, 300], [2, 300], [3, 100]]);
  assert.deepEqual(new Uint8Array(rows.flatMap((r) => [...new Uint8Array(r.data)])), bytes);
});

test('the routine keeps the stills it picks as App · Frames rows', () => {
  const item = { id: 'in1', session_date: '2026-12-09', tags: 'salsa,class,breakdown' };
  const stills = [{ i: 1, t: 1 }, { i: 2, t: 3.5 }];
  const rows = framesRows(item, stills, [{ i: 2, topic: 'Copa ', caption: 'Hands joined' }], () => Uint8Array.of(1, 2, 3));
  assert.deepEqual(rows, [{ id: 'in1-2', source_id: 'in1', session_date: '2026-12-09', style: 'salsa', topic: 'Copa', t: '3.5', caption: 'Hands joined', mime: 'image/jpeg', data: 'AQID' }]);
  assert.equal(framesRows({ ...item, tags: 'salsa,bachata,breakdown' }, stills, [{ i: 1 }], () => Uint8Array.of(1))[0].style, '');
  assert.throws(() => framesRows(item, stills, [{ i: 9 }], () => Uint8Array.of(1)), /no still 9/);
  assert.throws(() => framesRows(item, stills, [{ i: 1 }], () => new Uint8Array(31000)), /too big/);
});

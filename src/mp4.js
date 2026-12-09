// The sound of a phone video (MP4 or QuickTime .mov), read straight out of the file without playing
// it: find the AAC track in the moov box, then copy its frames out as ADTS (a plain .aac stream that
// ffmpeg and Whisper read as is). iPhones recording Spatial Audio add a 4-channel APAC track that
// nothing else decodes; the stereo AAC track is the one taken. `read(offset, length)` resolves to a
// Uint8Array, so the same code runs on a File on the phone and on a Buffer in the tests.

const u16 = (b, o) => (b[o] << 8) | b[o + 1];
const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const u64 = (b, o) => u32(b, o) * 2 ** 32 + u32(b, o + 4);
const fourcc = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

export const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

// Boxes in buf[start, end): [{ type, start (payload), end }]. Stops at anything malformed.
export function boxes(buf, start = 0, end = buf.length) {
  const out = [];
  let o = start;
  while (o + 8 <= end) {
    let size = u32(buf, o);
    let head = 8;
    if (size === 1) {
      if (o + 16 > end) break;
      size = u64(buf, o + 8);
      head = 16;
    } else if (size === 0) size = end - o;
    if (size < head || o + size > end) break;
    out.push({ type: fourcc(buf, o + 4), start: o + head, end: o + size });
    o += size;
  }
  return out;
}
const child = (buf, box, type) => (box ? boxes(buf, box.start, box.end).find((b) => b.type === type) || null : null);
const under = (buf, box, ...types) => types.reduce((b, t) => child(buf, b, t), box);

// The moov box, wherever it sits (iPhones write it at the end, after the media).
export async function readMoov(read, size) {
  let o = 0;
  while (o + 8 <= size) {
    const h = await read(o, Math.min(16, size - o));
    let len = u32(h, 0);
    let head = 8;
    if (len === 1) {
      len = u64(h, 8);
      head = 16;
    } else if (len === 0) len = size - o;
    if (len < head) throw new Error('bad_file');
    const type = fourcc(h, 4);
    if (type === 'moov') {
      if (len > 64e6) throw new Error('bad_file');
      return read(o, len);
    }
    o += len;
  }
  throw new Error('no_moov');
}

// MPEG-4 descriptors inside esds: tag, then a length of 1-4 bytes, 7 bits each.
export function esdsConfig(buf, start, end) {
  let o = start + 4; // version, flags
  const desc = () => {
    const tag = buf[o++];
    let len = 0;
    for (let i = 0; i < 4; i++) {
      const b = buf[o++];
      len = (len << 7) | (b & 0x7f);
      if (!(b & 0x80)) break;
    }
    return { tag, len };
  };
  if (desc().tag !== 3) return null;
  o += 2; // ES_ID
  const flags = buf[o++];
  if (flags & 0x80) o += 2;
  if (flags & 0x40) o += 1 + buf[o];
  if (flags & 0x20) o += 2;
  if (desc().tag !== 4) return null;
  const objectType = buf[o];
  o += 13;
  const dsi = desc();
  if (dsi.tag !== 5 || o + dsi.len > end) return null;
  return { objectType, asc: buf.slice(o, o + dsi.len) };
}

// AudioSpecificConfig: object type, sampling frequency, channels.
export function parseAsc(asc) {
  let pos = 0;
  const take = (n) => {
    let v = 0;
    for (let i = 0; i < n; i++, pos++) v = (v << 1) | ((asc[pos >> 3] >> (7 - (pos & 7))) & 1);
    return v;
  };
  let aot = take(5);
  if (aot === 31) aot = 32 + take(6);
  let freqIndex = take(4);
  const rate = freqIndex === 15 ? take(24) : RATES[freqIndex];
  if (freqIndex === 15) freqIndex = RATES.indexOf(rate);
  return { aot, freqIndex, rate, channels: take(4) };
}

// The 7-byte ADTS header (MPEG-4, no CRC) for one AAC frame of `payload` bytes.
export function adtsHeader({ aot, freqIndex, channels }, payload) {
  const len = payload + 7;
  return Uint8Array.of(0xff, 0xf1, ((aot - 1) << 6) | (freqIndex << 2) | (channels >> 2), ((channels & 3) << 6) | (len >> 11), (len >> 3) & 0xff, ((len & 7) << 5) | 0x1f, 0xfc);
}

// Sample entries put children after fixed fields: 28 bytes, plus 16 (QuickTime v1) or 36 (v2).
function audioConfig(buf, entry) {
  const version = u16(buf, entry.start + 8);
  const first = entry.start + 28 + (version === 1 ? 16 : version === 2 ? 36 : 0);
  const kids = boxes(buf, first, entry.end);
  const esds = kids.find((b) => b.type === 'esds') || child(buf, kids.find((b) => b.type === 'wave'), 'esds');
  return esds ? esdsConfig(buf, esds.start, esds.end) : null;
}

function table(buf, box, width, fields) {
  const n = u32(buf, box.start + 4);
  const out = [];
  for (let i = 0, o = box.start + 8; i < n && o + width <= box.end; i++, o += width) out.push(fields(o));
  return out;
}

// The first AAC sound track: its config, duration and where each frame is in the file.
export function aacTrack(moov) {
  const root = boxes(moov)[0];
  if (!root || root.type !== 'moov') throw new Error('bad_moov');
  for (const trak of boxes(moov, root.start, root.end).filter((b) => b.type === 'trak')) {
    const mdia = child(moov, trak, 'mdia');
    const hdlr = child(moov, mdia, 'hdlr');
    if (!hdlr || fourcc(moov, hdlr.start + 8) !== 'soun') continue;
    const stbl = under(moov, mdia, 'minf', 'stbl');
    const stsd = child(moov, stbl, 'stsd');
    if (!stsd) continue;
    const entry = boxes(moov, stsd.start + 8, stsd.end).find((b) => b.type === 'mp4a');
    const cfg = entry && audioConfig(moov, entry);
    if (!cfg || cfg.objectType !== 0x40) continue;
    const asc = parseAsc(cfg.asc);
    if (asc.aot < 1 || asc.aot > 4 || asc.freqIndex < 0 || asc.freqIndex > 12 || asc.channels < 1 || asc.channels > 7) continue;
    const stsz = child(moov, stbl, 'stsz');
    const stsc = child(moov, stbl, 'stsc');
    const stco = child(moov, stbl, 'stco');
    const co64 = child(moov, stbl, 'co64');
    if (!stsz || !stsc || !(stco || co64)) continue;
    const fixed = u32(moov, stsz.start + 4);
    const count = u32(moov, stsz.start + 8);
    const sizes = fixed ? new Array(count).fill(fixed) : Array.from({ length: count }, (_, i) => u32(moov, stsz.start + 12 + 4 * i));
    const chunks = stco ? table(moov, stco, 4, (o) => u32(moov, o)) : table(moov, co64, 8, (o) => u64(moov, o));
    const runs = table(moov, stsc, 12, (o) => ({ first: u32(moov, o), per: u32(moov, o + 4) }));
    const mdhd = child(moov, mdia, 'mdhd');
    const v1 = mdhd && moov[mdhd.start] === 1;
    const scale = mdhd ? u32(moov, mdhd.start + (v1 ? 20 : 12)) : 0;
    const dur = mdhd ? (v1 ? u64(moov, mdhd.start + 24) : u32(moov, mdhd.start + 16)) : 0;
    return { ...asc, sizes, chunks, runs, seconds: scale ? dur / scale : (count * 1024) / asc.rate };
  }
  return null;
}

// Where every frame sits: [{ offset, sizes }] per chunk, from the sample-to-chunk runs.
export function chunkPlan({ sizes, chunks, runs }) {
  const out = [];
  let s = 0;
  for (let i = 0; i < runs.length; i++) {
    const last = i + 1 < runs.length ? runs[i + 1].first - 1 : chunks.length;
    for (let c = runs[i].first; c <= last && c <= chunks.length && s < sizes.length; c++) {
      out.push({ offset: chunks[c - 1], sizes: sizes.slice(s, s + runs[i].per) });
      s += runs[i].per;
    }
  }
  return out;
}

// When the video was filmed: the movie header's creation time (seconds since 1904, UTC). Null when
// unset, as in files made by tools rather than a camera.
export function filmedAt(moov) {
  const root = boxes(moov)[0];
  const mvhd = child(moov, root, 'mvhd');
  if (!mvhd) return null;
  const secs = moov[mvhd.start] === 1 ? u64(moov, mvhd.start + 4) : u32(moov, mvhd.start + 4);
  const ms = (secs - 2082844800) * 1000;
  return ms > Date.UTC(2000, 0, 1) ? new Date(ms) : null;
}

// The whole track as ADTS, up to `maxBytes` (the sheet takes 15 MB of sound per note). Resolves
// { bytes, seconds (the video), kept (seconds of sound kept), rate, channels, filmed (a Date or null) }.
export async function extractAac(read, size, { maxBytes = 14.9e6, onProgress } = {}) {
  const moov = await readMoov(read, size);
  const track = aacTrack(moov);
  if (!track) throw new Error('no_aac');
  const plan = chunkPlan(track);
  const parts = [];
  let total = 0;
  let frames = 0;
  let full = false;
  for (let k = 0; k < plan.length && !full; k++) {
    const { offset, sizes } = plan[k];
    const want = sizes.reduce((a, b) => a + b, 0);
    if (offset + want > size) throw new Error('bad_file');
    const data = await read(offset, want);
    let o = 0;
    for (const n of sizes) {
      if (total + n + 7 > maxBytes) {
        full = true;
        break;
      }
      parts.push(adtsHeader(track, n), data.subarray(o, o + n));
      o += n;
      total += n + 7;
      frames++;
    }
    onProgress?.((k + 1) / plan.length);
  }
  if (!frames) throw new Error('no_sound');
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  return { bytes, seconds: track.seconds, kept: Math.min(track.seconds, (frames * 1024) / track.rate), rate: track.rate, channels: track.channels, filmed: filmedAt(moov) };
}

// A File (or Blob) as a reader.
export const fileReader = (file) => async (offset, length) => new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());

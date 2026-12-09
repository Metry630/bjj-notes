// Many stills in one upload. The sheet takes at most 6 images per note, so a class video's stills
// travel packed: "TNFB", version 1, a count, then per still its time in milliseconds, its length and
// the JPEG itself. The routine unpacks it (tools/sheet.mjs video) and keeps the stills it picks.
const MAGIC = [0x54, 0x4e, 0x46, 0x42]; // TNFB

export function packFrames(frames) {
  const total = 7 + frames.reduce((n, f) => n + 8 + f.bytes.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  out.set(MAGIC, 0);
  out[4] = 1;
  view.setUint16(5, frames.length);
  let o = 7;
  for (const f of frames) {
    view.setUint32(o, Math.max(0, Math.round(f.t * 1000)));
    view.setUint32(o + 4, f.bytes.length);
    out.set(f.bytes, o + 8);
    o += 8 + f.bytes.length;
  }
  return out;
}

export const isBundle = (bytes) => bytes.length >= 7 && MAGIC.every((b, i) => bytes[i] === b);

// -> [{ i (1-based), t (seconds), bytes }]
export function unpackFrames(bytes) {
  if (!isBundle(bytes) || bytes[4] !== 1) throw new Error('not_a_bundle');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = view.getUint16(5);
  const out = [];
  let o = 7;
  for (let i = 1; i <= n; i++) {
    if (o + 8 > bytes.length) throw new Error('bundle_cut_short');
    const t = view.getUint32(o) / 1000;
    const len = view.getUint32(o + 4);
    if (o + 8 + len > bytes.length) throw new Error('bundle_cut_short');
    out.push({ i, t, bytes: bytes.subarray(o + 8, o + 8 + len) });
    o += 8 + len;
  }
  return out;
}

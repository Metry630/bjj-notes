// Stills from a video file on the phone, without playing it through: a muted, inline <video> is
// moved to each moment and drawn onto a canvas. Two things come out:
// - stills, long edge 640 px and at most 29 KB each (one sheet cell), for the app to show;
// - contact sheets of small numbered tiles with their times, for Claude to choose stills from.
export const MAX_STILLS = 120; // 5 sheets of 24, plus the bundle: the 6 images a note may carry
export const PER_SHEET = 24;
export const COLS = 4;
export const STILL_EDGE = 640;
export const TILE_EDGE = 240;
export const STILL_BYTES = 29000;

// When to take stills: every `step` seconds (at least 2), centred in each step, at most `max`.
export function stillTimes(duration, max = MAX_STILLS, minStep = 2) {
  if (!(duration > 0)) return { step: 0, times: [] };
  const step = Math.max(minStep, Math.ceil(duration / max));
  const times = [];
  for (let t = step / 2; t < duration && times.length < max; t += step) times.push(Math.round(t * 1000) / 1000);
  return { step, times };
}

export function fit(w, h, edge) {
  const k = Math.min(1, edge / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

// Tile i (0-based) of n: which sheet, and where on it.
export function tileAt(i, tile, gap = 4) {
  const k = i % PER_SHEET;
  return { sheet: Math.floor(i / PER_SHEET), x: gap + (k % COLS) * (tile.w + gap), y: gap + Math.floor(k / COLS) * (tile.h + gap) };
}

export function sheetSize(count, tile, gap = 4) {
  const rows = Math.ceil(count / COLS);
  return { w: COLS * tile.w + (COLS + 1) * gap, h: rows * tile.h + (rows + 1) * gap };
}

export const clockOf = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ---- the phone side (needs a DOM) ----

const event = (el, name, ms) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      el.removeEventListener(name, ok);
      reject(new Error(`${name}_timeout`));
    }, ms);
    const ok = () => {
      clearTimeout(timer);
      resolve();
    };
    el.addEventListener(name, ok, { once: true });
  });

const blobOf = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

async function jpeg(canvas, max = Infinity) {
  for (const q of [0.7, 0.6, 0.5, 0.42, 0.35]) {
    const blob = await blobOf(canvas, q);
    if (blob && (blob.size <= max || q === 0.35)) return new Uint8Array(await blob.arrayBuffer());
  }
  throw new Error('no_jpeg');
}

// The brightest of a sample of pixels (0-255): 0 means the frame came out black.
function brightest(ctx, { w, h }) {
  const d = ctx.getImageData(0, 0, w, h).data;
  let max = 0;
  for (let i = 0; i < d.length; i += 4 * 97) max = Math.max(max, d[i], d[i + 1], d[i + 2]);
  return max;
}

// -> { duration, step, stills: [{ t, bytes }], sheets: [Uint8Array] }
export async function captureStills(file, { onProgress } = {}) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.preload = 'auto';
  video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.append(video);
  try {
    const meta = event(video, 'loadedmetadata', 20000);
    video.src = url;
    await meta;
    // iOS only decodes frames for seeking once the video has started playing.
    try {
      await video.play();
    } catch {
      // still seekable on most phones
    }
    video.pause();
    const { step, times } = stillTimes(video.duration);
    if (!times.length || !video.videoWidth) throw new Error('no_picture');
    const big = fit(video.videoWidth, video.videoHeight, STILL_EDGE);
    const tile = fit(video.videoWidth, video.videoHeight, TILE_EDGE);
    const frame = Object.assign(document.createElement('canvas'), { width: big.w, height: big.h });
    const fctx = frame.getContext('2d');
    const sheets = [];
    const stills = [];
    let seen = 0;
    for (let i = 0; i < times.length; i++) {
      const at = tileAt(i, tile);
      if (!sheets[at.sheet]) {
        const size = sheetSize(Math.min(PER_SHEET, times.length - at.sheet * PER_SHEET), tile);
        const c = Object.assign(document.createElement('canvas'), { width: size.w, height: size.h });
        const g = c.getContext('2d');
        g.fillStyle = '#16181c';
        g.fillRect(0, 0, size.w, size.h);
        sheets[at.sheet] = c;
      }
      const seeked = event(video, 'seeked', 10000);
      video.currentTime = times[i];
      await seeked;
      fctx.drawImage(video, 0, 0, big.w, big.h);
      // A phone that will not decode the picture draws black: stop rather than say it is safe to delete.
      if (i < 3) seen = Math.max(seen, brightest(fctx, big));
      if (i === Math.min(2, times.length - 1) && seen < 8) throw new Error('no_picture');
      stills.push({ t: times[i], bytes: await jpeg(frame, STILL_BYTES) });
      const g = sheets[at.sheet].getContext('2d');
      g.drawImage(frame, at.x, at.y, tile.w, tile.h);
      const label = `${i + 1} · ${clockOf(times[i])}`;
      g.font = '600 15px -apple-system, system-ui, sans-serif';
      const w = g.measureText(label).width + 10;
      g.fillStyle = 'rgba(0,0,0,0.78)';
      g.fillRect(at.x, at.y, w, 22);
      g.fillStyle = '#fff';
      g.fillText(label, at.x + 5, at.y + 16);
      onProgress?.(i + 1, times.length);
    }
    const out = [];
    for (const c of sheets) out.push(await jpeg(c));
    return { duration: video.duration, step, stills, sheets: out };
  } finally {
    video.removeAttribute('src');
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
}

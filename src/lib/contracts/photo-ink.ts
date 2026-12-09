// Photo of a signature on paper -> dark ink on transparent pixels. Runs in the browser (sign page,
// admin panel). The sign page embeds it with Function.prototype.toString, so it must stay
// self-contained: no imports, no outside names. The mobile app has a Dart port (signature_ink.dart).
// The server still runs signatureProblem on the result; this only makes a photo usable.

export type InkResult =
  | { ok: true; x: number; y: number; w: number; h: number }
  | { ok: false; error: string };

/** Rewrites `d` (RGBA, w x h) in place and returns the crop box around the signature. */
export function photoToInk(
  d: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
): InkResult {
  const n = w * h;
  const lum = new Float32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4)
    lum[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

  // Paper brightness per tile (85th percentile, so ink inside a tile does not darken it),
  // raised to its brightest neighbour so thick strokes compare against the paper next to them.
  // A tile far darker than its neighbours is not paper (table, hand, shadow): it keeps its own
  // level, and ink that touches it is dropped below.
  const T = 24;
  const tx = Math.ceil(w / T);
  const ty = Math.ceil(h / T);
  const tile = new Float32Array(tx * ty);
  const hist = new Uint32Array(256);
  for (let by = 0; by < ty; by++) {
    for (let bx = 0; bx < tx; bx++) {
      hist.fill(0);
      let count = 0;
      for (let y = by * T; y < Math.min(h, by * T + T); y++)
        for (let x = bx * T; x < Math.min(w, bx * T + T); x++) {
          hist[lum[y * w + x] | 0]++;
          count++;
        }
      let seen = 0;
      let v = 255;
      for (let k = 0; k < 256; k++) {
        seen += hist[k];
        if (seen >= count * 0.85) {
          v = k;
          break;
        }
      }
      tile[by * tx + bx] = v;
    }
  }
  const paper = new Float32Array(tx * ty);
  for (let by = 0; by < ty; by++)
    for (let bx = 0; bx < tx; bx++) {
      let m = 0;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const yy = by + oy;
          const xx = bx + ox;
          if (yy >= 0 && yy < ty && xx >= 0 && xx < tx)
            m = Math.max(m, tile[yy * tx + xx]);
        }
      const own = tile[by * tx + bx];
      paper[by * tx + bx] = own >= m * 0.6 && own >= 70 ? m : -own;
    }

  // Ink is clearly darker than the paper around it; a soft ramp keeps stroke edges smooth.
  const alpha = new Uint8Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const b = paper[((y / T) | 0) * tx + ((x / T) | 0)];
      if (b <= 0) continue; // not paper
      const a = (b * 0.7 - lum[p]) / (b * 0.15);
      alpha[p] = a <= 0 ? 0 : a >= 1 ? 255 : (a * 255) | 0;
    }

  // Drop specks and anything touching the photo's edge or a non-paper tile (table, paper border, fingers).
  const offPaper = (p: number) =>
    paper[(((p / w) | 0) / T | 0) * tx + (((p % w) / T) | 0)] <= 0;
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (alpha[s] <= 40 || seen[s]) continue;
    let top = 0;
    let size = 0;
    let edge = false;
    const members: number[] = [];
    stack[top++] = s;
    seen[s] = 1;
    while (top) {
      const p = stack[--top];
      members.push(p);
      size++;
      const x = p % w;
      const y = (p / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      const next = [p - 1, p + 1, p - w, p + w];
      for (let k = 0; k < 4; k++) {
        const q = next[k];
        if (q < 0 || q >= n) continue;
        if ((k === 0 && x === 0) || (k === 1 && x === w - 1)) continue;
        if (alpha[q] > 40) {
          if (!seen[q]) {
            seen[q] = 1;
            stack[top++] = q;
          }
        } else if (offPaper(q)) edge = true;
      }
    }
    if (edge || size < 12) for (const p of members) alpha[p] = 0;
  }

  // Crop to the ink, ignoring the outermost 0.5% on each side so one stray mark cannot widen it.
  const xs: number[] = [];
  const ys: number[] = [];
  for (let p = 0; p < n; p++)
    if (alpha[p] > 40) {
      xs.push(p % w);
      ys.push((p / w) | 0);
    }
  if (xs.length < 150)
    return {
      ok: false,
      error: "No clear signature found. Sign with a dark pen on plain white paper.",
    };
  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);
  const q = (arr: number[], f: number) =>
    arr[Math.min(arr.length - 1, Math.max(0, Math.round(f * (arr.length - 1))))];
  const x0 = q(xs, 0.005);
  const x1 = q(xs, 0.995);
  const y0 = q(ys, 0.005);
  const y1 = q(ys, 0.995);
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04) + 2;
  const cx = Math.max(0, x0 - pad);
  const cy = Math.max(0, y0 - pad);
  const cw = Math.min(w, x1 + pad + 1) - cx;
  const ch = Math.min(h, y1 + pad + 1) - cy;
  if (xs.length / (cw * ch) > 0.45)
    return {
      ok: false,
      error: "The photo is too dark or busy. Try daylight on plain white paper.",
    };

  for (let p = 0, i = 0; p < n; p++, i += 4) {
    d[i] = 15;
    d[i + 1] = 15;
    d[i + 2] = 15;
    d[i + 3] = alpha[p];
  }
  return { ok: true, x: cx, y: cy, w: cw, h: ch };
}

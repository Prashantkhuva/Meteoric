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
  // What survives is kept as labelled blobs with their boxes for the next step.
  const offPaper = (p: number) =>
    paper[(((p / w) | 0) / T | 0) * tx + (((p % w) / T) | 0)] <= 0;
  const label = new Int32Array(n); // 0 = no ink, else blob id + 1
  const seen = new Uint8Array(n);
  const stack = new Int32Array(n);
  const blobs: { x0: number; y0: number; x1: number; y1: number; size: number }[] = [];
  for (let s = 0; s < n; s++) {
    if (alpha[s] <= 40 || seen[s]) continue;
    let top = 0;
    let edge = false;
    const members: number[] = [];
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    stack[top++] = s;
    seen[s] = 1;
    while (top) {
      const p = stack[--top];
      members.push(p);
      const x = p % w;
      const y = (p / w) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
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
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    // A long, thin, straight piece is a ruled line on notebook paper, not handwriting.
    const ruled =
      (bh <= Math.max(4, h * 0.006) && bw >= bh * 12) ||
      (bw <= Math.max(4, w * 0.006) && bh >= bw * 12);
    if (edge || ruled || members.length < 12) {
      for (const p of members) alpha[p] = 0;
      continue;
    }
    blobs.push({ x0, y0, x1, y1, size: members.length });
    for (const p of members) label[p] = blobs.length;
  }
  if (!blobs.length)
    return {
      ok: false,
      error: "No clear signature found. Sign with a dark pen on plain white paper.",
    };

  // Keep the signature: start from the biggest blob and take in every blob near it, then near those,
  // so letters and dots join while flecks and line pieces further away are dropped.
  let main = 0;
  for (let i = 1; i < blobs.length; i++) if (blobs[i].size > blobs[main].size) main = i;
  // Words sit side by side, so the reach is wider across than up and down.
  const mh = blobs[main].y1 - blobs[main].y0 + 1;
  const rx = Math.max(12, mh * 0.9);
  const ry = Math.max(10, mh * 0.35);
  const keep = new Uint8Array(blobs.length);
  keep[main] = 1;
  let bx0 = blobs[main].x0, by0 = blobs[main].y0, bx1 = blobs[main].x1, by1 = blobs[main].y1;
  for (let grew = true; grew; ) {
    grew = false;
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      if (keep[i]) continue;
      if (b.x1 < bx0 - rx || b.x0 > bx1 + rx || b.y1 < by0 - ry || b.y0 > by1 + ry) continue;
      keep[i] = 1;
      grew = true;
      bx0 = Math.min(bx0, b.x0);
      by0 = Math.min(by0, b.y0);
      bx1 = Math.max(bx1, b.x1);
      by1 = Math.max(by1, b.y1);
    }
  }
  let inked = 0;
  for (let p = 0; p < n; p++) {
    if (!label[p]) continue;
    if (keep[label[p] - 1]) inked++;
    else alpha[p] = 0;
  }
  if (inked < 150)
    return {
      ok: false,
      error: "No clear signature found. Sign with a dark pen on plain white paper.",
    };
  const pad = Math.round(Math.max(bx1 - bx0, by1 - by0) * 0.04) + 2;
  const cx = Math.max(0, bx0 - pad);
  const cy = Math.max(0, by0 - pad);
  const cw = Math.min(w, bx1 + pad + 1) - cx;
  const ch = Math.min(h, by1 + pad + 1) - cy;
  if (inked / (cw * ch) > 0.45)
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

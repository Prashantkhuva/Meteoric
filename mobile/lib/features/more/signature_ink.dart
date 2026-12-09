import 'dart:math' as math;
import 'dart:typed_data';

/// Crop box around the signature found in a photo.
typedef InkCrop = ({int x, int y, int w, int h});

/// Photo of a signature on paper -> dark ink on transparent pixels, in place.
/// Port of src/lib/contracts/photo-ink.ts (keep the two in step). Returns the
/// crop box, or an error message the user can act on.
({InkCrop? crop, String? error}) photoToInk(Uint8List d, int w, int h) {
  final n = w * h;
  final lum = Float32List(n);
  for (var p = 0, i = 0; p < n; p++, i += 4) {
    lum[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }

  // Paper brightness per tile (85th percentile), raised to the brightest
  // neighbour; a tile far darker than its neighbours is not paper (<= 0).
  const t = 24;
  final tx = (w / t).ceil();
  final ty = (h / t).ceil();
  final tile = Float32List(tx * ty);
  final hist = Uint32List(256);
  for (var by = 0; by < ty; by++) {
    for (var bx = 0; bx < tx; bx++) {
      hist.fillRange(0, 256, 0);
      var count = 0;
      for (var y = by * t; y < math.min(h, by * t + t); y++) {
        for (var x = bx * t; x < math.min(w, bx * t + t); x++) {
          hist[lum[y * w + x].toInt()]++;
          count++;
        }
      }
      var seen = 0;
      var v = 255;
      for (var k = 0; k < 256; k++) {
        seen += hist[k];
        if (seen >= count * 0.85) {
          v = k;
          break;
        }
      }
      tile[by * tx + bx] = v.toDouble();
    }
  }
  final paper = Float32List(tx * ty);
  for (var by = 0; by < ty; by++) {
    for (var bx = 0; bx < tx; bx++) {
      var m = 0.0;
      for (var oy = -1; oy <= 1; oy++) {
        for (var ox = -1; ox <= 1; ox++) {
          final yy = by + oy;
          final xx = bx + ox;
          if (yy >= 0 && yy < ty && xx >= 0 && xx < tx) {
            m = math.max(m, tile[yy * tx + xx]);
          }
        }
      }
      final own = tile[by * tx + bx];
      paper[by * tx + bx] = own >= m * 0.6 && own >= 70 ? m : -own;
    }
  }
  double paperAt(int p) => paper[(p ~/ w ~/ t) * tx + (p % w) ~/ t];

  final alpha = Uint8List(n);
  for (var p = 0; p < n; p++) {
    final b = paperAt(p);
    if (b <= 0) continue;
    final a = (b * 0.7 - lum[p]) / (b * 0.15);
    alpha[p] = a <= 0 ? 0 : (a >= 1 ? 255 : (a * 255).toInt());
  }

  // Drop specks and ink touching the photo's edge or a non-paper tile.
  final seen = Uint8List(n);
  final stack = Int32List(n);
  final members = <int>[];
  for (var s = 0; s < n; s++) {
    if (alpha[s] <= 40 || seen[s] == 1) continue;
    var top = 0;
    var edge = false;
    members.clear();
    stack[top++] = s;
    seen[s] = 1;
    while (top > 0) {
      final p = stack[--top];
      members.add(p);
      final x = p % w;
      final y = p ~/ w;
      if (x == 0 || y == 0 || x == w - 1 || y == h - 1) edge = true;
      for (final q in [
        if (x > 0) p - 1,
        if (x < w - 1) p + 1,
        if (y > 0) p - w,
        if (y < h - 1) p + w,
      ]) {
        if (alpha[q] > 40) {
          if (seen[q] == 0) {
            seen[q] = 1;
            stack[top++] = q;
          }
        } else if (paperAt(q) <= 0) {
          edge = true;
        }
      }
    }
    if (edge || members.length < 12) {
      for (final p in members) {
        alpha[p] = 0;
      }
    }
  }

  final xs = <int>[];
  final ys = <int>[];
  for (var p = 0; p < n; p++) {
    if (alpha[p] > 40) {
      xs.add(p % w);
      ys.add(p ~/ w);
    }
  }
  if (xs.length < 150) {
    return (
      crop: null,
      error: 'No clear signature found. Sign with a dark pen on plain white paper.',
    );
  }
  xs.sort();
  ys.sort();
  int q(List<int> a, double f) =>
      a[(f * (a.length - 1)).round().clamp(0, a.length - 1)];
  final x0 = q(xs, 0.005);
  final x1 = q(xs, 0.995);
  final y0 = q(ys, 0.005);
  final y1 = q(ys, 0.995);
  final pad = (math.max(x1 - x0, y1 - y0) * 0.04).round() + 2;
  final cx = math.max(0, x0 - pad);
  final cy = math.max(0, y0 - pad);
  final cw = math.min(w, x1 + pad + 1) - cx;
  final ch = math.min(h, y1 + pad + 1) - cy;
  if (xs.length / (cw * ch) > 0.45) {
    return (
      crop: null,
      error:
          'The photo is too dark or busy. Try daylight on plain white paper.',
    );
  }

  for (var p = 0, i = 0; p < n; p++, i += 4) {
    d[i] = 15;
    d[i + 1] = 15;
    d[i + 2] = 15;
    d[i + 3] = alpha[p];
  }
  return (crop: (x: cx, y: cy, w: cw, h: ch), error: null);
}

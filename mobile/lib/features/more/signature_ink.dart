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

  // Drop specks, ruled-line pieces and ink touching the photo's edge or a non-paper tile.
  // What survives is kept as labelled blobs with their boxes for the next step.
  final label = Int32List(n); // 0 = no ink, else blob index + 1
  final seen = Uint8List(n);
  final stack = Int32List(n);
  final members = <int>[];
  final blobs = <({int x0, int y0, int x1, int y1, int size})>[];
  for (var s = 0; s < n; s++) {
    if (alpha[s] <= 40 || seen[s] == 1) continue;
    var top = 0;
    var edge = false;
    var x0 = w, y0 = h, x1 = 0, y1 = 0;
    members.clear();
    stack[top++] = s;
    seen[s] = 1;
    while (top > 0) {
      final p = stack[--top];
      members.add(p);
      final x = p % w;
      final y = p ~/ w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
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
    final bw = x1 - x0 + 1;
    final bh = y1 - y0 + 1;
    // A long, thin, straight piece is a ruled line on notebook paper, not handwriting.
    final ruled =
        (bh <= math.max(4, h * 0.006) && bw >= bh * 12) ||
        (bw <= math.max(4, w * 0.006) && bh >= bw * 12);
    if (edge || ruled || members.length < 12) {
      for (final p in members) {
        alpha[p] = 0;
      }
      continue;
    }
    blobs.add((x0: x0, y0: y0, x1: x1, y1: y1, size: members.length));
    for (final p in members) {
      label[p] = blobs.length;
    }
  }
  const none =
      'No clear signature found. Sign with a dark pen on plain white paper.';
  if (blobs.isEmpty) return (crop: null, error: none);

  // Keep the signature: start from the biggest blob and take in every blob near it, then near
  // those, so letters and dots join while flecks and line pieces further away are dropped.
  // Words sit side by side, so the reach is wider across than up and down.
  var main = 0;
  for (var i = 1; i < blobs.length; i++) {
    if (blobs[i].size > blobs[main].size) main = i;
  }
  final mh = blobs[main].y1 - blobs[main].y0 + 1;
  final rx = math.max(12.0, mh * 0.9);
  final ry = math.max(10.0, mh * 0.35);
  final keep = Uint8List(blobs.length)..[main] = 1;
  var bx0 = blobs[main].x0, by0 = blobs[main].y0;
  var bx1 = blobs[main].x1, by1 = blobs[main].y1;
  for (var grew = true; grew;) {
    grew = false;
    for (var i = 0; i < blobs.length; i++) {
      final b = blobs[i];
      if (keep[i] == 1) continue;
      if (b.x1 < bx0 - rx ||
          b.x0 > bx1 + rx ||
          b.y1 < by0 - ry ||
          b.y0 > by1 + ry) {
        continue;
      }
      keep[i] = 1;
      grew = true;
      bx0 = math.min(bx0, b.x0);
      by0 = math.min(by0, b.y0);
      bx1 = math.max(bx1, b.x1);
      by1 = math.max(by1, b.y1);
    }
  }
  var inked = 0;
  for (var p = 0; p < n; p++) {
    if (label[p] == 0) continue;
    if (keep[label[p] - 1] == 1) {
      inked++;
    } else {
      alpha[p] = 0;
    }
  }
  if (inked < 150) return (crop: null, error: none);
  final pad = (math.max(bx1 - bx0, by1 - by0) * 0.04).round() + 2;
  final cx = math.max(0, bx0 - pad);
  final cy = math.max(0, by0 - pad);
  final cw = math.min(w, bx1 + pad + 1) - cx;
  final ch = math.min(h, by1 + pad + 1) - cy;
  if (inked / (cw * ch) > 0.45) {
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

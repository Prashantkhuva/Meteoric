import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/features/more/signature_ink.dart';

const _w = 900;
const _h = 600;

/// A synthetic phone photo: paper (optionally on a table, with uneven light)
/// and a loopy signature, like the web test in tests/photo-ink.test.mjs.
Future<(Uint8List, int, int)> _photo({
  int paper = 225,
  int dimTo = 225,
  int ink = 40,
  double stroke = 5,
  bool table = false,
  bool blank = false,
}) async {
  final rec = ui.PictureRecorder();
  final c = Canvas(rec);
  if (table) {
    c.drawRect(
      const Rect.fromLTWH(0, 0, 900, 600),
      Paint()..color = const Color.fromARGB(255, 95, 70, 50),
    );
  }
  final paperRect = table
      ? const Rect.fromLTWH(70, 50, 760, 500)
      : const Rect.fromLTWH(0, 0, 900, 600);
  c.drawRect(
    paperRect,
    Paint()
      ..shader = ui.Gradient.linear(Offset.zero, const Offset(900, 600), [
        Color.fromARGB(255, paper, paper, paper - 6),
        Color.fromARGB(255, dimTo, dimTo, dimTo - 6),
      ]),
  );
  if (!blank) {
    final path = Path()
      ..moveTo(260, 330)
      ..cubicTo(300, 230, 340, 230, 330, 330)
      ..cubicTo(320, 430, 380, 420, 420, 320)
      ..cubicTo(440, 270, 470, 270, 480, 330)
      ..cubicTo(490, 380, 520, 380, 540, 320)
      ..cubicTo(560, 260, 600, 260, 600, 330)
      ..cubicTo(600, 380, 640, 380, 660, 300);
    c.drawPath(
      path,
      Paint()
        ..color = Color.fromARGB(255, ink, ink, ink + 20)
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeWidth = stroke,
    );
  }
  final img = await rec.endRecording().toImage(_w, _h);
  final bytes = (await img.toByteData(format: ui.ImageByteFormat.rawRgba))!;
  return (bytes.buffer.asUint8List(), _w, _h);
}

void main() {
  final cases = <String, Future<(Uint8List, int, int)> Function()>{
    'bright paper': _photo,
    'dim, uneven light': () => _photo(paper: 150, dimTo: 95, ink: 25),
    'paper on a table': () => _photo(table: true),
    'thick marker on a table, dim': () =>
        _photo(stroke: 14, table: true, paper: 170, dimTo: 120),
  };
  for (final e in cases.entries) {
    testWidgets('photo: ${e.key}', (tester) async {
      await tester.runAsync(() async {
        final (d, w, h) = await e.value();
        final r = photoToInk(d, w, h);
        expect(r.error, isNull);
        final c = r.crop!;
        // The crop hugs the signature (x 250-670, y 220-420).
        expect(c.x, inInclusiveRange(200, 262));
        expect(c.x + c.w, inInclusiveRange(655, 720));
        expect(c.y, greaterThan(180));
        expect(c.y + c.h, lessThan(460));
        // Ink is dark and opaque; paper became transparent.
        final corner = (c.y * w + c.x) * 4;
        expect(d[corner + 3], 0);
      });
    });
  }

  testWidgets('photo: blank paper is refused', (tester) async {
    await tester.runAsync(() async {
      final (d, w, h) = await _photo(blank: true, table: true);
      final r = photoToInk(d, w, h);
      expect(r.crop, isNull);
      expect(r.error, contains('No clear signature'));
    });
  });
}

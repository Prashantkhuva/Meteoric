import 'dart:convert';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/form_kit.dart';

/// Draw and save Meteoric's countersignature. The server stores one PNG and
/// stamps it on every contract you countersign.
class SignatureScreen extends StatefulWidget {
  const SignatureScreen({super.key});

  @override
  State<SignatureScreen> createState() => _SignatureScreenState();
}

class _SignatureScreenState extends State<SignatureScreen> {
  final List<List<Offset>> _strokes = [];
  Size _padSize = Size.zero;
  bool? _saved;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    ApiClient.instance
        .signatureSaved()
        .then((v) => mounted ? setState(() => _saved = v) : null)
        .catchError((_) => null);
  }

  bool get _hasInk => _strokes.any((s) => s.length > 1);

  // Ink on a transparent background at 2x, as the server's checks expect.
  Future<String> _exportPng() async {
    const scale = 2.0;
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..scale(scale);
    _SignaturePainter.paintStrokes(canvas, _strokes, Colors.black);
    final image = await recorder.endRecording().toImage(
      (_padSize.width * scale).round(),
      (_padSize.height * scale).round(),
    );
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    return 'data:image/png;base64,${base64Encode(bytes!.buffer.asUint8List())}';
  }

  Future<void> _save() async {
    if (!_hasInk) {
      Toast.error(context, 'Draw your signature first');
      return;
    }
    setState(() => _saving = true);
    try {
      await ApiClient.instance.signatureSave(await _exportPng());
      if (!mounted) return;
      Toast.success(context, 'Signature saved');
      Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) Toast.error(context, e.toString());
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = switch (_saved) {
      true => 'A signature is saved. Drawing a new one replaces it.',
      false => 'No signature saved yet. Countersigning needs one.',
      null => 'Checking your saved signature…',
    };
    return Scaffold(
      appBar: AppBar(titleSpacing: 0, title: const Text('My signature')),
      bottomNavigationBar: SaveBar(
        label: 'Save signature',
        saving: _saving,
        onPressed: _save,
        secondary: TextButton.icon(
          onPressed: _strokes.isEmpty ? null : () => setState(_strokes.clear),
          icon: const Icon(LucideIcons.eraser, size: 16),
          label: const Text('Clear'),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(status, style: TextStyle(color: AppColors.textMuted)),
          const SizedBox(height: 16),
          AspectRatio(
            aspectRatio: 3,
            child: LayoutBuilder(
              builder: (context, box) {
                _padSize = box.biggest;
                return ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: GestureDetector(
                    onPanStart: (d) =>
                        setState(() => _strokes.add([d.localPosition])),
                    onPanUpdate: (d) =>
                        setState(() => _strokes.last.add(d.localPosition)),
                    child: CustomPaint(
                      painter: _SignaturePainter(_strokes),
                      child: const SizedBox.expand(),
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'Sign inside the box. It is added to contracts when you countersign.',
            style: TextStyle(color: AppColors.textFaint, fontSize: 12),
          ),
        ],
      ),
    );
  }
}

class _SignaturePainter extends CustomPainter {
  _SignaturePainter(this.strokes);

  final List<List<Offset>> strokes;

  static void paintStrokes(
    Canvas canvas,
    List<List<Offset>> strokes,
    Color color,
  ) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 2.6
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..style = PaintingStyle.stroke;
    for (final s in strokes) {
      if (s.length < 2) continue;
      final path = Path()..moveTo(s.first.dx, s.first.dy);
      for (final p in s.skip(1)) {
        path.lineTo(p.dx, p.dy);
      }
      canvas.drawPath(path, paint);
    }
  }

  @override
  void paint(Canvas canvas, Size size) {
    // White pad so the ink reads the same in light and dark theme.
    canvas.drawRect(Offset.zero & size, Paint()..color = Colors.white);
    paintStrokes(canvas, strokes, Colors.black);
  }

  @override
  bool shouldRepaint(_SignaturePainter old) => true;
}

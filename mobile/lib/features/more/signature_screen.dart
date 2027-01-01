import 'dart:async';
import 'dart:convert';
import 'dart:isolate';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/form_kit.dart';
import 'signature_ink.dart';

/// Draw (or upload a photo of) Meteoric's countersignature. The server stores
/// one PNG and stamps it on every contract you countersign.
class SignatureScreen extends StatefulWidget {
  const SignatureScreen({super.key});

  @override
  State<SignatureScreen> createState() => _SignatureScreenState();
}

class _SignatureScreenState extends State<SignatureScreen> {
  final List<List<Offset>> _strokes = [];
  Size _padSize = Size.zero;
  ui.Image? _photo;
  bool? _saved;
  Uint8List? _savedPng;
  DateTime? _savedAt;
  bool _saving = false;
  bool _reading = false;

  @override
  void initState() {
    super.initState();
    ApiClient.instance
        .signaturePreview()
        .then((p) {
          if (!mounted) return;
          setState(() {
            _saved = p != null;
            _savedPng = p?.png;
            _savedAt = p?.updatedAt;
          });
        })
        .catchError((_) => null);
  }

  @override
  void dispose() {
    _photo?.dispose();
    super.dispose();
  }

  bool get _hasInk => _photo != null || _strokes.any((s) => s.length > 1);

  void _clear() {
    setState(() {
      _strokes.clear();
      _photo?.dispose();
      _photo = null;
    });
  }

  // Photo -> decode at most 1000px -> ink on transparent (off the UI thread) -> crop.
  Future<void> _pickPhoto() async {
    final picked = await FilePicker.platform.pickFiles(
      type: FileType.image,
      withData: true,
    );
    final bytes = picked?.files.single.bytes;
    if (bytes == null || !mounted) return;
    if (bytes.length > 15000000) {
      Toast.error(context, 'That photo is too large. Use one under 15 MB.');
      return;
    }
    setState(() => _reading = true);
    try {
      final buffer = await ui.ImmutableBuffer.fromUint8List(bytes);
      final desc = await ui.ImageDescriptor.encoded(buffer);
      final k = math.min(1.0, 1000 / math.max(desc.width, desc.height));
      final codec = await desc.instantiateCodec(
        targetWidth: math.max(1, (desc.width * k).round()),
        targetHeight: math.max(1, (desc.height * k).round()),
      );
      final frame = await codec.getNextFrame();
      final img = frame.image;
      final w = img.width;
      final h = img.height;
      final rgba = (await img.toByteData(format: ui.ImageByteFormat.rawRgba))!
          .buffer
          .asUint8List();
      img.dispose();
      final out = await _inkInIsolate(rgba, w, h);
      if (out.error != null) {
        if (mounted) Toast.error(context, out.error!);
        return;
      }
      final image = await _fromPixels(out.px, out.w, out.h);
      if (!mounted) return image.dispose();
      setState(() {
        _photo?.dispose();
        _photo = image;
        _strokes.clear();
      });
      Toast.success(context, 'Photo read. Check the preview, then save.');
    } catch (err) {
      debugPrint('[Signature] photo failed: $err');
      if (mounted) {
        Toast.error(context, 'That file is not a picture we can read.');
      }
    } finally {
      if (mounted) setState(() => _reading = false);
    }
  }

  // Must stay static: a closure made inside a State method shares that method's context, which
  // holds `this` (the State), and Isolate.run cannot send it. That failed every photo on device.
  static Future<({String? error, int w, int h, Uint8List px})> _inkInIsolate(
    Uint8List rgba,
    int w,
    int h,
  ) => Isolate.run(() {
    final r = photoToInk(rgba, w, h);
    final c = r.crop;
    if (c == null) return (error: r.error, w: 0, h: 0, px: Uint8List(0));
    final px = Uint8List(c.w * c.h * 4);
    for (var y = 0; y < c.h; y++) {
      final from = ((c.y + y) * w + c.x) * 4;
      px.setRange(y * c.w * 4, (y + 1) * c.w * 4, rgba, from);
    }
    return (error: null, w: c.w, h: c.h, px: px);
  });

  static Future<ui.Image> _fromPixels(Uint8List px, int w, int h) {
    final done = Completer<ui.Image>();
    ui.decodeImageFromPixels(px, w, h, ui.PixelFormat.rgba8888, done.complete);
    return done.future;
  }

  // Ink on a transparent background at 2x, as the server's checks expect.
  Future<String> _exportPng() async {
    const scale = 2.0;
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..scale(scale);
    _SignaturePainter.paintInk(canvas, _padSize, _photo, _strokes);
    final image = await recorder.endRecording().toImage(
      (_padSize.width * scale).round(),
      (_padSize.height * scale).round(),
    );
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    return 'data:image/png;base64,${base64Encode(bytes!.buffer.asUint8List())}';
  }

  Future<void> _save() async {
    if (!_hasInk) {
      Toast.error(context, 'Draw or upload your signature first');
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
      true => 'A signature is saved. A new one replaces it.',
      false => 'No signature saved yet. Countersigning needs one.',
      null => 'Checking your saved signature…',
    };
    return AppScaffold(
      title: 'My signature',
      bottomBar: SaveBar(
        label: 'Save signature',
        saving: _saving,
        onPressed: _reading ? null : _save,
        secondary: TextButton.icon(
          onPressed: _hasInk || _strokes.isNotEmpty ? _clear : null,
          icon: const Icon(LucideIcons.eraser, size: 16),
          label: const Text('Clear'),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          Text(status, style: TextStyle(color: AppColors.textMuted)),
          if (_savedPng != null) ...[
            const SizedBox(height: 12),
            Container(
              height: 110,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border),
              ),
              child: Image.memory(
                _savedPng!,
                fit: BoxFit.contain,
                semanticLabel: 'Your saved signature',
              ),
            ),
            if (_savedAt != null) ...[
              const SizedBox(height: 6),
              Text(
                'Saved ${_savedAt!.day}/${_savedAt!.month}/${_savedAt!.year}',
                style: TextStyle(color: AppColors.textFaint, fontSize: 12),
              ),
            ],
          ],
          const SizedBox(height: 16),
          AspectRatio(
            aspectRatio: 3,
            child: LayoutBuilder(
              builder: (context, box) {
                _padSize = box.biggest;
                return ClipRRect(
                  borderRadius: BorderRadius.circular(20),
                  child: GestureDetector(
                    onPanStart: (d) =>
                        setState(() => _strokes.add([d.localPosition])),
                    onPanUpdate: (d) =>
                        setState(() => _strokes.last.add(d.localPosition)),
                    child: CustomPaint(
                      painter: _SignaturePainter(_photo, _strokes),
                      child: _reading
                          ? const Center(
                              child: AppSpinner(size: 24, color: Colors.black),
                            )
                          : const SizedBox.expand(),
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'Sign inside the box, or upload a photo of your signature on white paper.',
            style: TextStyle(color: AppColors.textFaint, fontSize: 12),
          ),
          const SizedBox(height: 16),
          GhostButton(
            onPressed: _reading || _saving ? null : _pickPhoto,
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(LucideIcons.image_up, size: 16),
                SizedBox(width: 8),
                Text('Upload photo'),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SignaturePainter extends CustomPainter {
  _SignaturePainter(this.photo, this.strokes);

  final ui.Image? photo;
  final List<List<Offset>> strokes;

  /// The signature only (no background): the photo fitted into the pad, then strokes.
  static void paintInk(
    Canvas canvas,
    Size size,
    ui.Image? photo,
    List<List<Offset>> strokes,
  ) {
    if (photo != null) {
      final k = math.min(
        size.width * 0.92 / photo.width,
        size.height * 0.86 / photo.height,
      );
      final dw = photo.width * k;
      final dh = photo.height * k;
      canvas.drawImageRect(
        photo,
        Rect.fromLTWH(0, 0, photo.width.toDouble(), photo.height.toDouble()),
        Rect.fromLTWH((size.width - dw) / 2, (size.height - dh) / 2, dw, dh),
        Paint()..filterQuality = FilterQuality.high,
      );
    }
    final paint = Paint()
      ..color = Colors.black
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
    paintInk(canvas, size, photo, strokes);
  }

  @override
  bool shouldRepaint(_SignaturePainter old) => true;
}

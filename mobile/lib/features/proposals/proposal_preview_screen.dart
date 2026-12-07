import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/formatters.dart';
import '../../core/native.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import '../../shared/widgets/document_share.dart';
import '../../shared/widgets/list_kit.dart';
import '../../shared/widgets/pdf_export.dart';
import '../../shared/widgets/tiptap_view.dart';
import '../invoices/invoice_preview_screen.dart'
    show
        StatusDot,
        previewBg,
        previewCard,
        previewBorder,
        previewBorderSoft,
        previewText,
        previewTextMuted,
        previewTextFaint;

// ── Light preview colors — shared from invoice_preview_screen ─────────────

/// Full-page proposal preview mirroring the web `/preview/proposal/[id]`
/// page — brand header with status, Prepared-for block, TipTap content,
/// timeline + terms footers, plus one-tap PDF export.
class ProposalPreviewScreen extends StatelessWidget {
  const ProposalPreviewScreen({super.key, required this.proposal});

  final Map<String, dynamic> proposal;

  @override
  Widget build(BuildContext context) {
    final status = '${proposal['status'] ?? 'draft'}';
    final lead = proposal['lead'] is Map
        ? (proposal['lead'] as Map).cast<String, dynamic>()
        : null;
    final currency = (proposal['currency'] as String?) ?? 'USD';
    final pricing = parseJsonList(proposal['pricing']);

    return Scaffold(
      backgroundColor: previewBg,
      appBar: AppBar(
        backgroundColor: previewBg,
        foregroundColor: previewText,
        title: const Text(
          'Proposal preview',
          style: TextStyle(
            color: previewText,
            fontSize: 18,
            fontWeight: FontWeight.w600,
            fontFamily: 'Satoshi',
          ),
        ),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: previewCard,
            borderRadius: BorderRadius.circular(8),
            boxShadow: const [
              BoxShadow(
                color: Color(0x1F101828),
                blurRadius: 20,
                offset: Offset(0, 6),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // ── Header ────────────────────────────────────────────────
              Container(
                padding: const EdgeInsets.only(bottom: 20),
                decoration: const BoxDecoration(
                  border: Border(bottom: BorderSide(color: previewBorder)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const _Brand(),
                        StatusDot(status: status),
                      ],
                    ),
                    const SizedBox(height: 14),
                    Text(
                      '${proposal['title'] ?? '-'}',
                      style: const TextStyle(
                        color: previewText,
                        fontSize: 22,
                        fontWeight: FontWeight.w700,
                        fontFamily: 'Satoshi',
                        height: 1.2,
                      ),
                    ),
                    const SizedBox(height: 8),
                    if (proposal['sent_at'] != null)
                      _dateLine(
                        'Sent:',
                        Fmt.date(proposal['sent_at'] as String?),
                      ),
                    if (proposal['created_at'] != null)
                      _dateLine(
                        'Created:',
                        Fmt.date(proposal['created_at'] as String?),
                      ),
                  ],
                ),
              ),
              // ── Prepared for ──────────────────────────────────────────
              const SizedBox(height: 20),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'PREPARED FOR',
                    style: TextStyle(
                      color: previewTextFaint,
                      fontSize: 9,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 1.2,
                      fontFamily: 'Satoshi',
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '${lead?['name'] ?? '-'}',
                    style: const TextStyle(
                      color: previewText,
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      fontFamily: 'Satoshi',
                    ),
                  ),
                  if (lead?['company'] != null &&
                      '${lead?['company']}'.isNotEmpty)
                    Text(
                      '${lead!['company']}',
                      style: const TextStyle(
                        color: previewTextMuted,
                        fontSize: 11.5,
                        height: 1.5,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                  if (lead?['email'] != null && '${lead?['email']}'.isNotEmpty)
                    Text(
                      '${lead!['email']}',
                      style: const TextStyle(
                        color: previewTextMuted,
                        fontSize: 11.5,
                        height: 1.5,
                        fontFamily: 'Satoshi',
                      ),
                    ),
                ],
              ),
              // ── Content ───────────────────────────────────────────────
              if (proposal['content'] != null) ...[
                const SizedBox(height: 24),
                Container(
                  padding: const EdgeInsets.only(top: 18),
                  decoration: const BoxDecoration(
                    border: Border(top: BorderSide(color: previewBorder)),
                  ),
                  child: TipTapView(content: proposal['content']),
                ),
              ],
              // ── Pricing ─────────────────────────────────────────────
              if (pricing.isNotEmpty) ...[
                const SizedBox(height: 24),
                Container(
                  padding: const EdgeInsets.only(top: 18),
                  decoration: const BoxDecoration(
                    border: Border(top: BorderSide(color: previewBorder)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const _SectionLabel('Pricing'),
                      const SizedBox(height: 10),
                      for (final item in pricing)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(
                            children: [
                              Expanded(
                                child: Text(
                                  '${item['description'] ?? '—'} × ${item['quantity'] ?? 1}',
                                  style: const TextStyle(
                                    color: previewTextMuted,
                                    fontSize: 11.5,
                                    fontFamily: 'Satoshi',
                                  ),
                                ),
                              ),
                              Text(
                                Fmt.money(
                                  ((item['rate'] as num?)?.toDouble() ?? 0) *
                                      ((item['quantity'] as num?)?.toDouble() ??
                                          1),
                                  currency: currency,
                                ),
                                style: const TextStyle(
                                  color: previewText,
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w600,
                                  fontFamily: 'Satoshi',
                                ),
                              ),
                            ],
                          ),
                        ),
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.only(top: 8),
                        decoration: const BoxDecoration(
                          border: Border(
                            top: BorderSide(color: previewBorderSoft),
                          ),
                        ),
                        child: Row(
                          children: [
                            const Text(
                              'TOTAL',
                              style: TextStyle(
                                color: previewTextFaint,
                                fontSize: 9,
                                fontWeight: FontWeight.w700,
                                letterSpacing: 1.2,
                                fontFamily: 'Satoshi',
                              ),
                            ),
                            const Spacer(),
                            Text(
                              Fmt.money(
                                pricing.fold<double>(0, (sum, item) {
                                  final qty =
                                      (item['quantity'] as num?)?.toDouble() ??
                                      1;
                                  final rate =
                                      (item['rate'] as num?)?.toDouble() ?? 0;
                                  return sum + qty * rate;
                                }),
                                currency: currency,
                              ),
                              style: const TextStyle(
                                color: previewText,
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                fontFamily: 'Satoshi',
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              // ── Timeline / Terms ──────────────────────────────────────
              if (proposal['timeline'] != null ||
                  proposal['terms'] != null) ...[
                const SizedBox(height: 20),
                Container(
                  padding: const EdgeInsets.only(top: 18),
                  decoration: const BoxDecoration(
                    border: Border(top: BorderSide(color: previewBorder)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (proposal['timeline'] != null &&
                          '${proposal['timeline']}'.isNotEmpty) ...[
                        const _SectionLabel('Timeline'),
                        const SizedBox(height: 4),
                        _wrapText('${proposal['timeline']}'),
                        const SizedBox(height: 10),
                      ],
                      if (proposal['terms'] != null &&
                          '${proposal['terms']}'.isNotEmpty) ...[
                        const _SectionLabel('Terms & Conditions'),
                        const SizedBox(height: 4),
                        _wrapText('${proposal['terms']}'),
                      ],
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
      bottomNavigationBar: ActionBar(
        children: [
          AccentButton(
            height: 50,
            onPressed: () => _exportPdf(context),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  LucideIcons.file_down,
                  size: 17,
                  color: AppColors.onAccent,
                ),
                const SizedBox(width: 8),
                const Text('Download PDF'),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _exportPdf(BuildContext context) async {
    final id = (proposal['id'] as num?)?.toInt();
    if (id != null) {
      // Server PDF: same design the client receives by email.
      return shareDocument(
        context,
        type: 'proposal',
        id: id,
        fileName: 'meteoric-proposal-$id',
      );
    }
    Toast.info(context, 'Generating PDF...');
    try {
      final doc = PdfExport.proposal(proposal);
      final bytes = await doc.save();
      await Native.shareFileBytes(
        name: 'meteoric-proposal-${proposal['id'] ?? 'draft'}.pdf',
        mime: 'application/pdf',
        bytes: bytes,
      );
    } on PlatformException catch (err) {
      if (context.mounted) {
        Toast.error(context, err.message ?? 'Could not share PDF');
      }
    } catch (err) {
      if (context.mounted) {
        Toast.error(context, '$err');
      }
    }
  }
}

class _Brand extends StatelessWidget {
  const _Brand();

  @override
  Widget build(BuildContext context) {
    return const Text.rich(
      TextSpan(
        children: [
          TextSpan(
            text: 'meteor',
            style: TextStyle(
              fontSize: 22,
              fontWeight: FontWeight.w600,
              color: previewText,
              fontFamily: 'Satoshi',
            ),
          ),
          TextSpan(
            text: 'ic',
            style: TextStyle(
              fontSize: 22,
              color: previewText,
              fontFamily: 'Satoshi',
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: const TextStyle(
        color: previewTextFaint,
        fontSize: 9,
        fontWeight: FontWeight.w700,
        letterSpacing: 1.2,
        fontFamily: 'Satoshi',
      ),
    );
  }
}

Widget _dateLine(String label, String value) => Padding(
  padding: const EdgeInsets.only(bottom: 2),
  child: Text.rich(
    TextSpan(
      text: label,
      style: const TextStyle(
        color: previewTextFaint,
        fontSize: 11,
        fontFamily: 'Satoshi',
      ),
      children: [
        TextSpan(
          text: ' $value',
          style: const TextStyle(
            color: previewTextFaint,
            fontSize: 11,
            fontFamily: 'Satoshi',
          ),
        ),
      ],
    ),
  ),
);

Widget _wrapText(String text) => Text(
  text,
  style: const TextStyle(
    color: previewTextMuted,
    fontSize: 11.5,
    height: 1.55,
    fontFamily: 'Satoshi',
  ),
);

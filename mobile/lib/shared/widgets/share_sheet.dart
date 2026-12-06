import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/native.dart';
import '../../core/theme.dart';
import '../../core/toast.dart';
import 'common.dart';
import 'filter_bar.dart';

/// Share sheet (mockup "Share proposal"): the link, then labelled tiles for
/// Copy link, WhatsApp, Open preview and the system share menu.
Future<void> showShareSheet(
  BuildContext context, {
  required String title,
  required String url,
}) {
  return showAppSheet<void>(
    context: context,
    builder: (ctx) {
      void run(VoidCallback f) {
        Haptic.tap();
        Navigator.pop(ctx);
        f();
      }

      return SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SheetGrabber(),
              Text(
                'Share $title',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  fontFamily: 'Satoshi',
                ),
              ),
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: AppColors.overlay,
                  borderRadius: AppRadius.mdAll,
                ),
                child: Row(
                  children: [
                    Icon(
                      LucideIcons.link,
                      size: 15,
                      color: AppColors.textMuted,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        url,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 12.5,
                          fontFamily: 'Satoshi',
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  _ShareTile(
                    icon: LucideIcons.copy,
                    label: 'Copy link',
                    onTap: () => run(() {
                      Clipboard.setData(ClipboardData(text: url));
                      Toast.success(context, 'Link copied');
                    }),
                  ),
                  _ShareTile(
                    icon: LucideIcons.message_circle,
                    label: 'WhatsApp',
                    onTap: () => run(
                      () => Native.openUrl(
                        'https://wa.me/?text=${Uri.encodeComponent(url)}',
                      ),
                    ),
                  ),
                  _ShareTile(
                    icon: LucideIcons.external_link,
                    label: 'Open',
                    onTap: () => run(() => Native.openUrl(url)),
                  ),
                  _ShareTile(
                    icon: LucideIcons.share_2,
                    label: 'More',
                    onTap: () => run(() => Native.shareText('$title\n$url')),
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    },
  );
}

class _ShareTile extends StatelessWidget {
  const _ShareTile({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Semantics(
        button: true,
        label: label,
        child: InkWell(
          borderRadius: AppRadius.mdAll,
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Column(
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    color: AppColors.accentSoft,
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Icon(icon, size: 21, color: AppColors.accent),
                ),
                const SizedBox(height: 6),
                Text(
                  label,
                  style: TextStyle(
                    color: AppColors.text,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    fontFamily: 'Satoshi',
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

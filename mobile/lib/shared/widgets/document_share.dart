import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api_client.dart';
import '../../core/native.dart';
import '../../core/toast.dart';

/// Downloads a server-rendered document PDF (see `/api/documents`) and opens
/// the share sheet. [type]: invoice, receipt, agreement, welcome, acceptance.
Future<void> shareDocument(
  BuildContext context, {
  required String type,
  required int id,
  required String fileName,
  int? payment,
}) async {
  Toast.info(context, 'Preparing PDF...');
  try {
    final bytes = await ApiClient.instance.documentPdf(
      type,
      id,
      payment: payment,
    );
    await Native.shareFileBytes(
      name: '${fileName.replaceAll(RegExp(r'[^\w.\-]'), '_')}.pdf',
      mime: 'application/pdf',
      bytes: bytes,
    );
  } on ApiException catch (err) {
    if (context.mounted) Toast.error(context, err.message);
  } on PlatformException catch (err) {
    if (context.mounted) {
      Toast.error(context, err.message ?? 'Could not share PDF');
    }
  } catch (err) {
    if (context.mounted) Toast.error(context, '$err');
  }
}

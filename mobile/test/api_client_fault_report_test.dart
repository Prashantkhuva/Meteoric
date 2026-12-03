import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/api_client.dart';

void main() {
  group('ApiClient.isReportableFault', () {
    test('a quiet status (lead search 503) is never reported', () {
      expect(
        ApiClient.isReportableFault(503, 'Lead search creation is disabled.', {
          503,
        }),
        isFalse,
      );
    });

    test(
      'a 503 without a quiet list is still reported (existing behaviour)',
      () {
        expect(ApiClient.isReportableFault(503, 'boom', {}), isTrue);
      },
    );

    test('quiet 503 does not hide a real 500 from the same endpoint', () {
      expect(
        ApiClient.isReportableFault(500, 'column does not exist', {503}),
        isTrue,
      );
    });

    test('auth and validation errors are not reported', () {
      expect(ApiClient.isReportableFault(401, 'expired', {}), isFalse);
      expect(ApiClient.isReportableFault(400, 'City is too long', {}), isFalse);
    });
  });
}

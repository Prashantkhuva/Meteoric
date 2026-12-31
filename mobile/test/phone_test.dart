import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/phone.dart';

void main() {
  test('splits a stored number', () {
    expect(splitPhone('+91 9876543210'), ('+91', '9876543210'));
    expect(splitPhone('09876543210'), ('+91', '9876543210'));
    expect(splitPhone('+971 50 123 4567'), ('+971', '501234567'));
    expect(splitPhone('0044 7911 123456'), ('+44', '7911123456'));
    expect(splitPhone('+998 90 123 4567'), ('', '+998 90 123 4567'));
    expect(splitPhone('12345'), ('', '12345'));
  });

  test('joins code and number', () {
    expect(joinPhone('+91', '919876543210'), '+91 9876543210');
    expect(joinPhone('+44', '07911 123456'), '+44 7911123456');
    expect(joinPhone('+39', '06 1234 5678'), '+39 0612345678');
    expect(joinPhone('+91', '+1 555 123 4567'), '+1 555 123 4567');
    expect(joinPhone('+91', ' '), '');
  });
}

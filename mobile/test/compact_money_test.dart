import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/formatters.dart';

void main() {
  test('compactMoney uses lakh/crore for INR', () {
    expect(Fmt.compactMoney(86000, currency: 'INR'), '₹86K');
    expect(Fmt.compactMoney(250000, currency: 'INR'), '₹2.5L');
    expect(Fmt.compactMoney(12000000, currency: 'INR'), '₹1.2Cr');
    expect(Fmt.compactMoney(500, currency: 'INR'), '₹500');
    expect(Fmt.compactMoney(100000, currency: 'INR'), '₹1L');
  });

  test('compactMoney uses K/M for other currencies', () {
    expect(Fmt.compactMoney(2500000, currency: 'USD'), r'$2.5M');
    expect(Fmt.compactMoney(1500, currency: 'USD'), r'$1.5K');
    expect(Fmt.compactMoney(-1500, currency: 'USD'), r'-$1.5K');
  });
}

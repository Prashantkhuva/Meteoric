/// Country codes for the phone field: the most used first, then A to Z.
/// Same list and rules as src/lib/phone.ts on the website.
const countryCodes = <(String, String)>[
  ('+91', 'India'),
  ('+1', 'United States / Canada'),
  ('+44', 'United Kingdom'),
  ('+971', 'United Arab Emirates'),
  ('+61', 'Australia'),
  ('+43', 'Austria'),
  ('+973', 'Bahrain'),
  ('+880', 'Bangladesh'),
  ('+32', 'Belgium'),
  ('+55', 'Brazil'),
  ('+86', 'China'),
  ('+45', 'Denmark'),
  ('+20', 'Egypt'),
  ('+33', 'France'),
  ('+49', 'Germany'),
  ('+233', 'Ghana'),
  ('+852', 'Hong Kong'),
  ('+62', 'Indonesia'),
  ('+353', 'Ireland'),
  ('+972', 'Israel'),
  ('+39', 'Italy'),
  ('+81', 'Japan'),
  ('+254', 'Kenya'),
  ('+965', 'Kuwait'),
  ('+60', 'Malaysia'),
  ('+230', 'Mauritius'),
  ('+52', 'Mexico'),
  ('+977', 'Nepal'),
  ('+31', 'Netherlands'),
  ('+64', 'New Zealand'),
  ('+234', 'Nigeria'),
  ('+47', 'Norway'),
  ('+968', 'Oman'),
  ('+92', 'Pakistan'),
  ('+63', 'Philippines'),
  ('+48', 'Poland'),
  ('+351', 'Portugal'),
  ('+974', 'Qatar'),
  ('+966', 'Saudi Arabia'),
  ('+65', 'Singapore'),
  ('+27', 'South Africa'),
  ('+82', 'South Korea'),
  ('+34', 'Spain'),
  ('+94', 'Sri Lanka'),
  ('+46', 'Sweden'),
  ('+41', 'Switzerland'),
  ('+255', 'Tanzania'),
  ('+66', 'Thailand'),
  ('+90', 'Turkey'),
  ('+256', 'Uganda'),
  ('+84', 'Vietnam'),
];

final _nonDigits = RegExp(r'\D');
final _hasOwnCode = RegExp(r'^(\+|00)');
final _indian = RegExp(r'^(?:91|0)?([6-9]\d{9})$');

/// Splits a stored number for the form. The code is '' when the country is not
/// known: the number is then kept as it is.
(String, String) splitPhone(String raw) {
  final text = raw.trim();
  var digits = text.replaceAll(_nonDigits, '');
  if (_hasOwnCode.hasMatch(text)) {
    if (!text.startsWith('+')) digits = digits.substring(2);
    if (digits.length < 8 || digits.length > 15) return ('', text);
    final codes = [for (final (code, _) in countryCodes) code]
      ..sort((a, b) => b.length - a.length);
    for (final code in codes) {
      if ('+$digits'.startsWith(code)) {
        return (code, digits.substring(code.length - 1));
      }
    }
    return ('', text);
  }
  final indian = _indian.firstMatch(digits);
  return indian == null ? ('', text) : ('+91', indian.group(1)!);
}

/// The number to store. A number typed with its own "+" or "00" wins over the
/// chosen code.
String joinPhone(String code, String number) {
  final text = number.trim();
  if (text.isEmpty || code.isEmpty || _hasOwnCode.hasMatch(text)) return text;
  final digits = text.replaceAll(_nonDigits, '');
  final indian = code == '+91' ? _indian.firstMatch(digits) : null;
  if (indian != null) return '+91 ${indian.group(1)}';
  // The 0 in front is only for calls inside the country. Italy keeps it.
  return '$code ${code == '+39' ? digits : digits.replaceFirst(RegExp('^0'), '')}';
}

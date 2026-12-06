import 'dart:convert';

import 'package:intl/intl.dart';

List<Map<String, dynamic>> parseJsonList(dynamic raw) {
  if (raw is List) return raw.cast<Map<String, dynamic>>();
  if (raw is String) {
    try {
      final parsed = jsonDecode(raw);
      if (parsed is List) return parsed.cast<Map<String, dynamic>>();
    } catch (_) {}
  }
  return const [];
}

num parseJsonNum(dynamic v, [num fallback = 0]) {
  if (v is num) return v;
  if (v is String) return num.tryParse(v) ?? fallback;
  return fallback;
}

class Fmt {
  static final DateFormat _date = DateFormat('MMM d, yyyy');
  static final DateFormat _short = DateFormat('MMM d');
  static final DateFormat _time = DateFormat('hh:mm a');
  static final NumberFormat _currency = NumberFormat.currency(
    symbol: '\$',
    decimalDigits: 0,
  );
  static final NumberFormat _inr = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 0,
  );

  static const Map<String, String> _currencySymbols = {
    'USD': '\$',
    'INR': '₹',
    'EUR': '€',
    'GBP': '£',
    'AUD': 'A\$',
    'AED': 'AED',
  };

  /// Symbol for a currency code (₹ for INR); the code itself if unknown.
  static String symbol(String code) => _currencySymbols[code] ?? code;

  static String date(String? iso) {
    if (iso == null || iso.isEmpty) return '—';
    try {
      return _date.format(DateTime.parse(iso).toLocal());
    } catch (_) {
      return iso;
    }
  }

  static String shortDate(String? iso) {
    if (iso == null || iso.isEmpty) return '—';
    try {
      return _short.format(DateTime.parse(iso).toLocal());
    } catch (_) {
      return iso;
    }
  }

  static String time(String? iso) {
    if (iso == null || iso.isEmpty) return '—';
    try {
      return _time.format(DateTime.parse(iso).toLocal());
    } catch (_) {
      return iso;
    }
  }

  static String dateTime(String? iso) {
    if (iso == null || iso.isEmpty) return '—';
    try {
      final dt = DateTime.parse(iso).toLocal();
      return '${_date.format(dt)} • ${_time.format(dt)}';
    } catch (_) {
      return iso;
    }
  }

  static String money(num? value, {String? currency}) {
    if (value == null) return '—';
    final code = currency?.trim().toUpperCase() ?? 'USD';
    if (code == 'INR') return _inr.format(value);
    if (code.isEmpty || code == 'USD') return _currency.format(value);
    final symbol = _currencySymbols[code] ?? '$code ';
    return '$symbol${_formatAmount(value)}';
  }

  /// Short money for tight tiles: ₹86K, ₹2.5L, ₹1.2Cr (INR) or $86K, $2.5M.
  static String compactMoney(num? value, {String? currency}) {
    if (value == null) return '—';
    final code = currency?.trim().toUpperCase() ?? 'USD';
    final symbol = code == 'INR'
        ? '₹'
        : (code.isEmpty || code == 'USD')
        ? r'$'
        : (_currencySymbols[code] ?? '$code ');
    final v = value.abs();
    String n(num x) => x >= 100
        ? x.toStringAsFixed(0)
        : x.toStringAsFixed(1).replaceAll(RegExp(r'\.0$'), '');
    final sign = value < 0 ? '-' : '';
    if (code == 'INR') {
      if (v >= 1e7) return '$sign$symbol${n(v / 1e7)}Cr';
      if (v >= 1e5) return '$sign$symbol${n(v / 1e5)}L';
    } else {
      if (v >= 1e9) return '$sign$symbol${n(v / 1e9)}B';
      if (v >= 1e6) return '$sign$symbol${n(v / 1e6)}M';
    }
    if (v >= 1e3) return '$sign$symbol${n(v / 1e3)}K';
    return '$sign$symbol${v.toStringAsFixed(0)}';
  }

  static String moneyWithCurrency(num? value, String? currency) {
    return money(value, currency: currency);
  }

  static String _formatAmount(num value) {
    if (value == value.roundToDouble()) {
      return value.toStringAsFixed(0);
    }
    return value.toStringAsFixed(2);
  }

  static String timeAgo(String? iso) {
    if (iso == null || iso.isEmpty) return '—';
    try {
      final diff = DateTime.now().difference(DateTime.parse(iso).toLocal());
      if (diff.inMinutes < 1) return 'just now';
      if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
      if (diff.inHours < 24) return '${diff.inHours}h ago';
      if (diff.inDays < 30) return '${diff.inDays}d ago';
      return date(iso);
    } catch (_) {
      return iso;
    }
  }

  static String percent(num? value, {String suffix = '%'}) {
    if (value == null) return '—';
    return '${value.toStringAsFixed(0)}$suffix';
  }
}

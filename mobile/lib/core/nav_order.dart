import 'package:shared_preferences/shared_preferences.dart';

/// Bottom-nav tab order by how often each tab is opened. Tab ids are the
/// `homeTab` indexes (0 Home, 1 Leads, 2 Proposals, 3 Invoices). More stays last.
class NavOrder {
  NavOrder._();

  static const defaultOrder = [0, 1, 2, 3];
  static const _key = 'nav_tab_taps_v1';

  /// Stable sort, most-opened first. Ties keep [base] order.
  static List<int> byUsage(List<int> base, Map<int, int> taps) {
    final indexed = [for (var i = 0; i < base.length; i++) (base[i], i)];
    indexed.sort((a, b) {
      final byTaps = (taps[b.$1] ?? 0).compareTo(taps[a.$1] ?? 0);
      return byTaps != 0 ? byTaps : a.$2.compareTo(b.$2);
    });
    return [for (final e in indexed) e.$1];
  }

  /// Home always stays first; the other tabs follow [byUsage].
  static List<int> homeFirst(Map<int, int> taps) => [
    defaultOrder.first,
    ...byUsage(defaultOrder.sublist(1), taps),
  ];

  static Map<int, int> decode(List<String>? raw) {
    final out = <int, int>{};
    for (final entry in raw ?? const <String>[]) {
      final parts = entry.split(':');
      if (parts.length != 2) continue;
      final tab = int.tryParse(parts[0]);
      final count = int.tryParse(parts[1]);
      if (tab != null && count != null) out[tab] = count;
    }
    return out;
  }

  static Future<Map<int, int>> load() async {
    final prefs = await SharedPreferences.getInstance();
    return decode(prefs.getStringList(_key));
  }

  static Future<void> recordOpen(int tab) async {
    final prefs = await SharedPreferences.getInstance();
    final taps = decode(prefs.getStringList(_key));
    taps[tab] = (taps[tab] ?? 0) + 1;
    await prefs.setStringList(_key, [
      for (final e in taps.entries) '${e.key}:${e.value}',
    ]);
  }
}

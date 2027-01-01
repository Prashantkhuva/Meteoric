import 'package:flutter/foundation.dart';

/// Open tab of the home shell: 0 Home, 1 Leads, 2 Clients, 3 Money. Global so
/// any screen can switch tabs without reaching into the shell's state.
final ValueNotifier<int> homeTab = ValueNotifier(0);

/// Open segment inside each tab.
final ValueNotifier<int> leadsSegment = ValueNotifier(0);
final ValueNotifier<int> clientsSegment = ValueNotifier(0);
final ValueNotifier<int> moneySegment = ValueNotifier(0);

/// Stage the Leads list opens with, set by a tap on a Home dome.
final ValueNotifier<String?> leadStage = ValueNotifier(null);

/// True while rows are being selected: the selection bar takes the place of
/// the navigation.
final ValueNotifier<bool> navHidden = ValueNotifier(false);

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/api_client.dart';
import '../../core/constants.dart';
import '../../core/paged_list.dart';
import '../../core/theme.dart';
import '../../shared/widgets/common.dart';
import '../../shared/widgets/csv_export.dart';
import '../../shared/widgets/filter_bar.dart';
import '../../shared/widgets/list_page.dart';
import '../../shared/widgets/skeleton.dart';
import 'client_detail_screen.dart';
import 'client_form_screen.dart';

class ClientsScreen extends StatefulWidget {
  const ClientsScreen({super.key});

  @override
  State<ClientsScreen> createState() => _ClientsScreenState();
}

class _ClientsScreenState extends State<ClientsScreen> {
  late final _list = PagedList(
    cacheKey: 'clients_',
    fetch: ApiClient.instance.clientsList,
    onRows: _loadRollups,
  );

  /// Whose move it is, per client. Arrives after the list, so a slow or
  /// failed call costs nothing.
  Map<int, Json> _rollups = {};

  @override
  void dispose() {
    _list.dispose();
    super.dispose();
  }

  Future<void> _loadRollups(List<Json> rows) async {
    final ids = rows.map(PagedList.idOf).toList();
    if (ids.isEmpty) return;
    try {
      final res = await ApiClient.instance.clientRollups(ids);
      final map = (res['rollups'] as Map?) ?? const {};
      if (!mounted) return;
      setState(() {
        _rollups = {
          ..._rollups,
          for (final e in map.entries)
            if (e.value is Map)
              int.parse('${e.key}'): (e.value as Map).cast<String, dynamic>(),
        };
      });
    } catch (_) {
      // The panels still work without the next step.
    }
  }

  @override
  Widget build(BuildContext context) => ListPage(
    list: _list,
    title: 'Clients',
    noun: 'clients',
    searchHint: 'Name, email or company',
    filters: const [
      FilterGroup(
        key: 'status',
        label: 'Status',
        options: [
          MapEntry('move_you', 'Your move'),
          MapEntry('move_client', 'Waiting on client'),
          ..._statuses,
        ],
      ),
      FilterGroup(
        key: 'sort',
        label: 'Sort',
        options: [
          MapEntry('newest', 'Newest'),
          MapEntry('oldest', 'Oldest'),
          MapEntry('name', 'Name A–Z'),
        ],
      ),
    ],
    // "Your move" filters rows; it is not a status a client can be given.
    statusOptions: _statuses,
    skeleton: const _PanelSkeleton(),
    body: (rows, row) => [
      SliverList.builder(
        itemCount: rows.length,
        itemBuilder: (_, i) => EntranceFade(
          index: i,
          child: ClientPanelSlot(
            last: i == rows.length - 1,
            child: row(rows[i]),
          ),
        ),
      ),
    ],
    row: (client, state) => ClientPanel(
      client: client,
      rollup: _rollups[PagedList.idOf(client)],
      state: state,
    ),
    // The panel opens its own page, so the page can grow out of it.
    onOpen: (_) {},
    onAdd: () =>
        Navigator.of(context)
            .push(AppMotion.page<Object?>(const ClientFormScreen())),
    addLabel: 'Add a client',
    emptyTitle: 'No clients yet',
    emptyMessage: 'Add a client to start projects and send invoices to them.',
    emptyIcon: LucideIcons.layers,
    onDelete: ApiClient.instance.clientDelete,
    onStatus: ApiClient.instance.clientStatus,
    csv: CsvSpec('clients', {
      'Name': (c) => c['name'],
      'Email': (c) => c['email'],
      'Phone': (c) => c['phone'],
      'Company': (c) => c['company'],
      'Status': (c) => c['status'],
      'Created': (c) => csvDate(c['created_at']),
    }),
  );
}

const _statuses = [
  MapEntry('onboarding', 'Onboarding'),
  MapEntry('active', 'Active'),
  MapEntry('at_risk', 'At risk'),
  MapEntry('inactive', 'Inactive'),
  MapEntry('churned', 'Churned'),
];

const _panelHeight = 196.0;
const _panelStep = 118.0;

/// Panels overlap like cards in a wallet: each one takes only the strip that
/// stays visible, and draws its full height under the next.
class ClientPanelSlot extends StatelessWidget {
  const ClientPanelSlot({super.key, required this.last, required this.child});

  final bool last;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final scale = MediaQuery.textScalerOf(context).scale(1).clamp(1.0, 2.0);
    return SizedBox(
      height: (last ? _panelHeight : _panelStep) * scale,
      child: OverflowBox(
        alignment: Alignment.topCenter,
        minHeight: _panelHeight * scale,
        maxHeight: _panelHeight * scale,
        child: child,
      ),
    );
  }
}

/// A client as a panel in the client's own colour, with the next step.
class ClientPanel extends StatelessWidget {
  const ClientPanel({
    super.key,
    required this.client,
    required this.state,
    this.rollup,
  });

  final Json client;
  final Json? rollup;
  final RowState state;

  void _open(BuildContext context) {
    final box = context.findRenderObject() as RenderBox?;
    final rect = box == null || !box.hasSize
        ? null
        : box.localToGlobal(Offset.zero) & box.size;
    Navigator.of(context).push(
      AppMotion.bloomPage<Object?>(ClientDetailScreen(client: client), rect),
    );
  }

  @override
  Widget build(BuildContext context) {
    final name = '${client['name'] ?? 'No name'}';
    final company = '${client['company'] ?? ''}'.trim();
    final colour = ClientColor.of(client['id'] ?? name);
    final status = Status.get(Status.clients, client['status'] as String?);
    final next = rollup?['next'];
    final mine = next is Map && next['turn'] == 'you';
    final projects = (rollup?['projects'] as num?)?.toInt() ?? 0;
    final step = next is Map
        ? '${next['label']}'
        : projects > 0
        ? 'All work is finished'
        : 'No project yet';
    final small = TextStyle(color: colour.ink, fontSize: 13.5);

    return Semantics(
      button: true,
      selected: state.selected,
      label: 'Client: $name, $step',
      excludeSemantics: true,
      child: Pressable(
        scale: 0.985,
        onPressed: state.selecting ? state.onTap : () => _open(context),
        onLongPress: state.onLongPress,
        child: Container(
          padding: const EdgeInsets.fromLTRB(22, 20, 22, 20),
          decoration: BoxDecoration(
            color: colour.fill,
            borderRadius: BorderRadius.circular(30),
            boxShadow: const [
              BoxShadow(
                color: Color(0x3D000000),
                offset: Offset(0, -10),
                blurRadius: 26,
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppText.display(
                        TextStyle(
                          color: colour.ink,
                          fontSize: 27,
                          height: 1.15,
                        ),
                        tabular: false,
                      ).copyWith(fontWeight: FontWeight.w400),
                    ),
                  ),
                  const SizedBox(width: 12),
                  if (state.selecting)
                    Icon(
                      state.selected
                          ? LucideIcons.circle_check_big
                          : LucideIcons.circle,
                      size: 24,
                      color: colour.ink,
                    )
                  else if (next is Map)
                    Text(
                      mine ? 'Your move' : 'Waiting',
                      style: small.copyWith(
                        fontWeight: mine ? FontWeight.w500 : null,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                step,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: small,
              ),
              const Spacer(),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      company.isNotEmpty && company != name
                          ? company
                          : status.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: small,
                    ),
                  ),
                  Icon(LucideIcons.arrow_up_right, size: 21, color: colour.ink),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PanelSkeleton extends StatelessWidget {
  const _PanelSkeleton();

  @override
  Widget build(BuildContext context) => SkeletonLoader(
    child: Column(
      children: [
        for (var i = 0; i < 4; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: SkeletonBlock(
              width: double.infinity,
              height: i == 3 ? _panelHeight : _panelStep - 8,
              borderRadius: BorderRadius.circular(30),
            ),
          ),
      ],
    ),
  );
}

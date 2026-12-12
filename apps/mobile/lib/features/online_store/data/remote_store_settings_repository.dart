import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../domain/entities/store_settings.dart';
import '../domain/repositories/store_settings_repository.dart';

/// [StoreSettingsRepository] against `/v1/online-store` and the branches.
/// Saving sends only what changed: the branches first, so enabling the
/// store already sees how it hands orders over, then the store.
final class RemoteStoreSettingsRepository implements StoreSettingsRepository {
  RemoteStoreSettingsRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  /// As the server last answered.
  StoreSettings? _loaded;

  @override
  Future<Result<StoreSettings>> getSettings() => guardApi(_fetch);

  @override
  Future<Result<StoreSettings>> saveSettings(StoreSettings settings) =>
      guardApi(() async {
        final StoreSettings before = _loaded ?? await _fetch();
        for (final StoreBranch branch in settings.branches) {
          final StoreBranch? old = before.branchById(branch.id);
          final Json flags = <String, Object?>{
            if (old?.sellsOnline != branch.sellsOnline)
              'sellsOnline': branch.sellsOnline,
            if (old?.pickupEnabled != branch.pickupEnabled)
              'pickupEnabled': branch.pickupEnabled,
            if (old?.deliveryEnabled != branch.deliveryEnabled)
              'deliveryEnabled': branch.deliveryEnabled,
          };
          if (flags.isNotEmpty) {
            await _client.patch('/branches/${branch.id}', body: flags);
          }
          if (!_sameHours(old?.openingHours, branch.openingHours)) {
            await _client.put(
              '/branches/${branch.id}/opening-hours',
              body: <String, Object?>{
                'hours': <Json>[
                  for (final OpeningHoursRange range in branch.openingHours)
                    <String, Object?>{
                      'weekday': range.weekday,
                      'opens': hhmm(range.opensAt),
                      'closes': hhmm(range.closesAt),
                    },
                ],
              },
            );
          }
        }
        final Json store = <String, Object?>{
          if (before.isEnabled != settings.isEnabled)
            'isEnabled': settings.isEnabled,
          if (before.tagline != settings.tagline)
            'tagline': _orNull(settings.tagline),
          if (before.whatsapp != settings.whatsapp)
            'whatsapp': _orNull(settings.whatsapp),
          if (before.deliveryBranchId != settings.deliveryBranchId)
            'deliveryBranchId': settings.deliveryBranchId,
          if (before.deliveryNote != settings.deliveryNote)
            'deliveryNote': _orNull(settings.deliveryNote),
          if (before.acceptOutsideHours != settings.acceptOutsideHours)
            'acceptOutsideHours': settings.acceptOutsideHours,
          if (before.showOutOfStock != settings.showOutOfStock)
            'showOutOfStock': settings.showOutOfStock,
        };
        if (store.isEmpty) return _fetch();
        return _loaded = settingsFrom(
          await _client.patch('/online-store', body: store) as Json,
        );
      });

  Future<StoreSettings> _fetch() async =>
      _loaded = settingsFrom(await _client.get('/online-store') as Json);

  static String? _orNull(String text) => text.isEmpty ? null : text;

  static bool _sameHours(
    List<OpeningHoursRange>? before,
    List<OpeningHoursRange> after,
  ) =>
      before != null &&
      before.length == after.length &&
      before.toSet().containsAll(after);

  /// `OnlineStoreDto` → [StoreSettings].
  static StoreSettings settingsFrom(Json json) => StoreSettings(
    isEnabled: json.flag('isEnabled'),
    slug: json.str('slug'),
    tagline: json.strOrNull('tagline') ?? '',
    whatsapp: json.strOrNull('whatsapp') ?? '',
    deliveryNote: json.strOrNull('deliveryNote') ?? '',
    deliveryBranchId: json.strOrNull('deliveryBranchId'),
    acceptOutsideHours: json.flag('acceptOutsideHours'),
    showOutOfStock: json.flag('showOutOfStock'),
    branches: <StoreBranch>[
      for (final Json branch in json.list('branches'))
        StoreBranch(
          id: branch.str('id'),
          name: branch.str('name'),
          code: branch.strOrNull('code') ?? '',
          sellsOnline: branch.flag('sellsOnline'),
          pickupEnabled: branch.flag('pickupEnabled'),
          deliveryEnabled: branch.flag('deliveryEnabled'),
          openingHours: <OpeningHoursRange>[
            for (final Json range in branch.list('openingHours'))
              OpeningHoursRange(
                weekday: range.integer('weekday'),
                opensAt: minutes(range.str('opens')),
                closesAt: minutes(range.str('closes')),
              ),
          ],
        ),
    ],
  );

  /// `09:30` → 570. `24:00` closes at midnight.
  static int minutes(String hhmm) {
    final List<String> parts = hhmm.split(':');
    return int.parse(parts[0]) * 60 + int.parse(parts[1]);
  }

  /// 570 → `09:30`.
  static String hhmm(int minutes) =>
      '${(minutes ~/ 60).toString().padLeft(2, '0')}:'
      '${(minutes % 60).toString().padLeft(2, '0')}';
}

import '../../../../core/utils/result.dart';
import '../entities/store_settings.dart';

/// `GET/PATCH /online-store`, plus the online flags and opening hours of
/// each branch (`PATCH /branches/:id`, `PUT /branches/:id/opening-hours`).
abstract interface class StoreSettingsRepository {
  Future<Result<StoreSettings>> getSettings();

  Future<Result<StoreSettings>> saveSettings(StoreSettings settings);
}

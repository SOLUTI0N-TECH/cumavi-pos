/// Where the backend lives. Set at build time:
///
/// ```sh
/// flutter run --dart-define=CUMAVI_API_URL=http://10.0.2.2:3000
/// ```
///
/// Without it the app runs on the in-memory demo data (mock mode).
abstract final class ApiConfig {
  static const String baseUrl = String.fromEnvironment('CUMAVI_API_URL');

  static bool get isEnabled => baseUrl.isNotEmpty;

  /// `http://host:3000` → `http://host:3000/v1`.
  static String apiUrl(String base) =>
      '${base.replaceFirst(RegExp(r'/+$'), '')}/v1';
}

import 'package:firebase_core/firebase_core.dart';

/// The Firebase project of the push notifications, from `--dart-define`
/// (`CUMAVI_FIREBASE_API_KEY`, `_APP_ID`, `_SENDER_ID`, `_PROJECT_ID`).
/// Firebase is only used for push; without these values push is off and
/// the socket and the inbox work the same.
abstract final class FirebaseConfig {
  static const String apiKey = String.fromEnvironment(
    'CUMAVI_FIREBASE_API_KEY',
  );
  static const String appId = String.fromEnvironment('CUMAVI_FIREBASE_APP_ID');
  static const String senderId = String.fromEnvironment(
    'CUMAVI_FIREBASE_SENDER_ID',
  );
  static const String projectId = String.fromEnvironment(
    'CUMAVI_FIREBASE_PROJECT_ID',
  );

  static bool get isConfigured =>
      apiKey.isNotEmpty &&
      appId.isNotEmpty &&
      senderId.isNotEmpty &&
      projectId.isNotEmpty;

  static FirebaseOptions get options => const FirebaseOptions(
    apiKey: apiKey,
    appId: appId,
    messagingSenderId: senderId,
    projectId: projectId,
  );
}

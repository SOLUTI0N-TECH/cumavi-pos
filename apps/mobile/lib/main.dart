import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'app/app.dart';
import 'app/di/dependency_injection.dart';
import 'core/network/api_session.dart';
import 'core/theme/app_colors.dart';
import 'features/quick_switch/presentation/device_lock.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Spanish month and weekday names used across the app.
  await initializeDateFormatting('es');

  // Camera, Bluetooth and sharing plugins only exist on phones; elsewhere
  // (desktop previews) the demo implementations keep every flow usable.
  configureDependencies(
    deviceServices: switch (defaultTargetPlatform) {
      TargetPlatform.android ||
      TargetPlatform.iOS when !kIsWeb => DeviceServices.native,
      _ => DeviceServices.demo,
    },
    dataMode: DataMode.fromEnvironment,
  );

  // With the backend, the session (tokens, business, branch) survives
  // restarts: load it before the first screen decides where to go.
  if (DataMode.fromEnvironment == DataMode.api) {
    await injector<ApiSession>().restore();
  }
  // A locked shared phone stays locked after a restart.
  await injector<DeviceLock>().restore();

  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      systemNavigationBarColor: AppColors.background,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );

  runApp(const CumaviPosApp());
}

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../core/l10n/l10n.dart';
import '../core/network/api_session.dart';
import '../core/network/realtime_client.dart';
import '../core/services/push_service.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/domain/repositories/session_repository.dart';
import '../features/auth/domain/usecases/context_usecases.dart';
import '../features/auth/presentation/cubit/session_cubit.dart';
import '../features/business_rules/presentation/business_rules_cubit.dart';
import '../features/cash_register/presentation/cubit/cash_register_cubit.dart';
import '../features/dashboard/presentation/cubit/dashboard_cubit.dart';
import '../features/notifications/domain/notifications.dart';
import '../features/notifications/presentation/notifications_cubit.dart';
import '../features/orders/presentation/cubit/orders_badge_cubit.dart';
import '../features/quick_switch/presentation/device_lock.dart';
import '../features/quick_switch/presentation/inactivity_lock.dart';
import '../features/sales/presentation/cubit/cart_cubit.dart';
import 'di/dependency_injection.dart';
import 'push_coordinator.dart';
import 'router/app_router.dart';
import 'router/app_routes.dart';
import 'router/session_redirect.dart';

/// Root widget: session-wide cubits, theme and router.
class CumaviPosApp extends StatefulWidget {
  const CumaviPosApp({super.key});

  @override
  State<CumaviPosApp> createState() => _CumaviPosAppState();
}

class _CumaviPosAppState extends State<CumaviPosApp> {
  late final GoRouter _router = createAppRouter(redirect: _sessionRedirect());

  late final SessionCubit _session = injector<SessionCubit>()..refresh();

  /// With the API, the socket lives while the app is in the foreground;
  /// in the background the push notifications take over.
  AppLifecycleListener? _lifecycle;
  late final PushCoordinator _push = PushCoordinator(
    push: injector<PushService>(),
    syncDevice: injector<SyncDevice>(),
    isSignedIn: () => injector<SessionRepository>().isSignedIn,
    onTap: _openPush,
    signIns: _signIns(),
  );

  @override
  void initState() {
    super.initState();
    if (injector.isRegistered<RealtimeClient>()) {
      final RealtimeClient realtime = injector<RealtimeClient>();
      _lifecycle = AppLifecycleListener(
        onPause: realtime.pause,
        onResume: realtime.resume,
      );
    }
    // After the first frame, so a tap that opened the app can navigate.
    WidgetsBinding.instance.addPostFrameCallback((_) => _push.start());
  }

  @override
  void dispose() {
    _lifecycle?.dispose();
    unawaited(_push.dispose());
    unawaited(_session.close());
    super.dispose();
  }

  /// A new user signed in (not every token refresh).
  Stream<void>? _signIns() {
    if (!injector.isRegistered<ApiSession>()) return null;
    return injector<ApiSession>().payloads
        .map((Map<String, Object?> payload) => (payload['user'] as Map?)?['id'])
        .distinct()
        .map((_) {});
  }

  /// Opens what a tapped push is about, in its business.
  Future<void> _openPush(PushTap tap) async {
    final String? businessId = tap.businessId;
    if (businessId != null &&
        injector.isRegistered<ApiSession>() &&
        injector<ApiSession>().businessId != businessId) {
      await injector<SelectBusiness>()(businessId);
      await _session.refresh();
    }
    final NotificationTarget? target = NotificationTarget.of(
      tap.type,
      tap.data,
    );
    unawaited(
      _router.push(
        target == null ? AppRoutes.notifications : notificationPath(target),
      ),
    );
  }

  /// With the API, an expired session sends the user back to the sign-in.
  SessionRedirect _sessionRedirect() {
    final bool api = injector.isRegistered<ApiSession>();
    return SessionRedirect(
      injector<SessionRepository>(),
      changes: api ? injector<ApiSession>().expired : null,
      resumeSession: api,
      lock: injector<DeviceLock>(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return MultiBlocProvider(
      providers: <BlocProvider<dynamic>>[
        BlocProvider<SessionCubit>.value(value: _session),
        BlocProvider<NotificationsCubit>(
          create: (_) => injector<NotificationsCubit>()..load(),
        ),
        BlocProvider<CartCubit>(create: (_) => injector<CartCubit>()),
        BlocProvider<CashRegisterCubit>(
          create: (_) => injector<CashRegisterCubit>(),
        ),
        BlocProvider<BusinessRulesCubit>(
          create: (_) => injector<BusinessRulesCubit>()..load(),
        ),
        BlocProvider<DashboardCubit>(create: (_) => injector<DashboardCubit>()),
        BlocProvider<OrdersBadgeCubit>(
          create: (_) => injector<OrdersBadgeCubit>()..load(),
        ),
      ],
      child: InactivityLock(
        lock: injector<DeviceLock>(),
        canLock: () {
          final SessionRepository session = injector<SessionRepository>();
          return session.isSignedIn &&
              (session.activeMembership?.hasPin ?? false);
        },
        child: MaterialApp.router(
          onGenerateTitle: (BuildContext context) => context.l10n.appTitle,
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light(),
          routerConfig: _router,
          locale: AppLocale.bolivianSpanish,
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
        ),
      ),
    );
  }
}

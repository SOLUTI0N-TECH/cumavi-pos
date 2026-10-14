import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../features/auth/domain/repositories/session_repository.dart';
import 'app_routes.dart';

/// Decides where a session belongs and keeps the router in line with it:
/// signed out → sign-in, temporary password → change it, no business or
/// branch chosen → selector. [notify] (e.g. the API session expired) makes
/// the router re-evaluate the current route.
class SessionRedirect extends ChangeNotifier {
  SessionRedirect(
    this._session, {
    Stream<void>? changes,
    this.resumeSession = false,
  }) {
    _subscription = changes?.listen((_) => notifyListeners());
  }

  final SessionRepository _session;

  /// With the API a restored session skips the sign-in; the demo always
  /// starts there.
  final bool resumeSession;
  StreamSubscription<void>? _subscription;

  /// First screen: the sign-in, or straight in when a session was restored.
  String get initialLocation =>
      resumeSession && _session.isSignedIn ? landing() : AppRoutes.signIn;

  /// Where to go once signed in.
  String landing() {
    if (_session.mustChangePassword) return AppRoutes.changePassword;
    if (_session.memberships.isEmpty) return AppRoutes.registerBusiness;
    if (_session.activeMembership == null || _session.activeBranch == null) {
      return AppRoutes.selectContext;
    }
    return AppRoutes.home;
  }

  /// `null` keeps the route.
  String? redirect(String location) {
    if (!_session.isSignedIn) {
      return AppRoutes.isPublic(location) ? null : AppRoutes.signIn;
    }
    if (_session.mustChangePassword && location != AppRoutes.changePassword) {
      return AppRoutes.changePassword;
    }
    return null;
  }

  void notify() => notifyListeners();

  @override
  void dispose() {
    _subscription?.cancel();
    super.dispose();
  }
}

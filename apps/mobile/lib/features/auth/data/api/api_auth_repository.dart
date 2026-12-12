import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/exceptions.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/network/api_session.dart';
import '../../../../core/network/json.dart';
import '../../../../core/services/device_info.dart';
import '../../../../core/services/push_service.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/business_profile.dart';
import '../../domain/entities/membership.dart';
import '../../domain/entities/user_account.dart';
import '../../domain/repositories/auth_repository.dart';
import 'api_session_store.dart';
import 'auth_mappers.dart';

/// [AuthRepository] against the API (`/auth`, `/businesses`, `/me`).
///
/// After signing in it chooses the business and branch by itself when
/// there is only one; with more the app shows the selector.
final class ApiAuthRepository implements AuthRepository {
  ApiAuthRepository({
    required ApiClient client,
    required ApiSession session,
    required ApiSessionStore store,
    DeviceInfoProvider? deviceInfo,
    PushService? push,
  }) : _client = client,
       _session = session,
       _store = store,
       _deviceInfo = deviceInfo,
       _push = push;

  final ApiClient _client;
  final ApiSession _session;
  final ApiSessionStore _store;
  final DeviceInfoProvider? _deviceInfo;
  final PushService? _push;

  /// This installation, so the backend links it to the session: signing
  /// out then stops its push notifications.
  Future<Json?> _device() async {
    final DeviceInfoProvider? info = _deviceInfo;
    if (info == null) return null;
    return (await info.current()).toJson(fcmToken: await _push?.token());
  }

  @override
  Future<Result<UserAccount>> signInWithEmail(EmailCredentials credentials) =>
      guardApi(() async {
        final Json dto = await _client.post(
          '/auth/login',
          body: <String, Object?>{
            'email': credentials.email.trim(),
            'password': credentials.password,
            'device': ?await _device(),
          },
        ) as Json;
        return _startSession(dto);
      });

  @override
  Future<Result<UserAccount>> register(AccountDraft draft) =>
      guardApi(() async {
        final Json dto = await _client.post(
          '/auth/register',
          body: <String, Object?>{
            'displayName': draft.fullName.trim(),
            'email': draft.email.trim(),
            'password': draft.password,
            if (draft.phoneNumber?.trim().isNotEmpty ?? false)
              'phone': draft.phoneNumber!.trim(),
            'device': ?await _device(),
          },
        ) as Json;
        return _startSession(dto);
      });

  @override
  Future<Result<BusinessProfile>> registerBusiness(
    BusinessRegistration registration,
  ) => guardApi(() async {
    final BusinessProfileDraft profile = registration.profile;
    final String? logoFileId = await _uploadLogo(profile.logoPath);
    final String id = ApiClient.newId();
    final Json created = await _client.post(
      '/businesses',
      idempotencyKey: id,
      body: <String, Object?>{
        'id': id,
        'name': profile.name.trim(),
        'type': AuthMappers.businessTypeName(profile.type),
        'department': AuthMappers.departmentName(profile.department),
        'logoFileId': ?logoFileId,
        if (registration.setup.taxId?.trim().isNotEmpty ?? false)
          'taxId': registration.setup.taxId!.trim(),
        'categoryNames': registration.setup.categoryNames,
        'paymentMethods': <String>[
          for (final PaymentMethodType method
              in registration.setup.acceptedPaymentMethods)
            _paymentType(method),
        ],
      },
    ) as Json;
    await _loadMemberships();
    final Json business = created.obj('business');
    _store.selectBusiness(business.str('id'));
    final Membership? membership = _store.activeMembership;
    final BranchRef? branch = membership?.branches.firstOrNull;
    if (branch != null) _store.selectBranch(branch.id);
    _store.saveBusinessJson(business);
    return AuthMappers.business(business);
  });

  @override
  Future<Result<BusinessProfile>> saveBusinessProfile(
    BusinessProfileDraft draft,
  ) => guardApi(() async {
    final String? current = _store.currentBusiness?.logoPath;
    final String? logoFileId = draft.logoPath == current
        ? null
        : await _uploadLogo(draft.logoPath);
    final Json business = await _client.patch(
      '/business',
      body: <String, Object?>{
        'name': draft.name.trim(),
        'type': AuthMappers.businessTypeName(draft.type),
        'department': AuthMappers.departmentName(draft.department),
        'logoFileId': ?logoFileId,
        if (draft.taxId != null)
          'taxId': draft.taxId!.trim().isEmpty ? null : draft.taxId!.trim(),
      },
    ) as Json;
    _store.saveBusinessJson(business);
    return AuthMappers.business(business);
  });

  @override
  Future<Result<void>> changePassword(PasswordChange change) =>
      guardApi(() async {
        final Json dto = await _client.put(
          '/me/password',
          body: <String, Object?>{
            'currentPassword': change.currentPassword,
            'newPassword': change.newPassword,
          },
        ) as Json;
        await _session.start(dto);
      });

  @override
  Future<Result<void>> signOut() async {
    try {
      await _client.post('/auth/sign-out');
    } on DataSourceException {
      // Offline or already expired: the device forgets the session anyway.
    }
    await _session.end(notify: false);
    return const Success<void>(null);
  }

  @override
  Future<Result<List<Membership>>> refreshMemberships() => guardApi(() async {
    await _loadMemberships();
    return _store.memberships;
  });

  @override
  Future<Result<BusinessProfile?>> selectBusiness(String businessId) =>
      guardApi(() async {
        await _session.setContext(businessId: businessId, clearBranch: true);
        final Membership? membership = _store.activeMembership;
        final List<BranchRef> branches = membership?.branches ?? <BranchRef>[];
        if (branches.length == 1) _store.selectBranch(branches.single.id);
        await refreshBusiness();
        return _store.currentBusiness;
      });

  @override
  Future<Result<void>> selectBranch(String branchId) => guardApi(
    () => _session.setContext(branchId: branchId, clearCashRegister: true),
  );

  /// `GET /me/memberships` → the cached session (after creating a business
  /// or when coming back to the app).
  Future<void> _loadMemberships() async {
    final Object? memberships = await _client.get('/me/memberships');
    _store.saveMembershipsJson(memberships! as List<Object?>);
  }

  /// `GET /business` of the active business, cached for the receipts.
  Future<void> refreshBusiness() async {
    final Json business = await _client.get('/business') as Json;
    _store.saveBusinessJson(business);
  }

  Future<UserAccount> _startSession(Json dto) async {
    await _session.start(dto);
    final List<Membership> memberships = _store.memberships;
    if (memberships.length == 1) {
      _store.selectBusiness(memberships.single.businessId);
      final List<BranchRef> branches = memberships.single.branches;
      if (branches.length == 1) _store.selectBranch(branches.single.id);
      await _session.setContext(businessId: memberships.single.businessId);
      await refreshBusiness();
    }
    return AuthMappers.user(dto.obj('user'));
  }

  /// A picked file is uploaded; a URL (current logo) is kept as is.
  Future<String?> _uploadLogo(String? path) async {
    if (path == null || path.isEmpty || path.startsWith('http')) return null;
    final Json file =
        await _client.upload('/files?purpose=logo', filePath: path) as Json;
    return file.str('id');
  }

  static String _paymentType(PaymentMethodType method) => switch (method) {
    PaymentMethodType.cash => 'cash',
    PaymentMethodType.qr => 'qr',
    PaymentMethodType.card => 'card',
    PaymentMethodType.bankTransfer => 'bank_transfer',
    PaymentMethodType.other => 'other',
  };
}

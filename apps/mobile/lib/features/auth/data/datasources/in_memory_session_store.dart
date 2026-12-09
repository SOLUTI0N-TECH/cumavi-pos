import '../../domain/entities/business_profile.dart';
import '../../domain/entities/membership.dart';
import '../../domain/entities/user_account.dart';
import '../../domain/repositories/session_repository.dart';

/// Session held in memory for the app lifetime.
///
/// It is seeded with the demo store so every screen has data even when the
/// sign-in screen is skipped; the registration flow overwrites it.
final class InMemorySessionStore implements SessionRepository {
  InMemorySessionStore({
    UserAccount? user,
    BusinessProfile? business,
    List<Membership>? memberships,
  }) : _user = user ?? demoUser,
       _business = business ?? demoBusiness,
       _memberships = memberships ?? const <Membership>[demoMembership],
       _activeBusinessId = (memberships ?? const <Membership>[demoMembership])
           .firstOrNull
           ?.businessId,
       _activeBranchId = (memberships ?? const <Membership>[demoMembership])
           .firstOrNull
           ?.branches
           .firstOrNull
           ?.id;

  static const UserAccount demoUser = UserAccount(
    id: 'user-demo',
    fullName: 'Carla Mamani',
    provider: AuthProvider.phone,
    phoneNumber: '76543210',
  );

  static const BusinessProfile demoBusiness = BusinessProfile(
    id: 'business-demo',
    name: 'Illimani Store',
    type: BusinessType.clothingAndFootwear,
    department: BoliviaDepartment.laPaz,
    taxId: '1020304050',
  );

  /// The demo owner: every permission, two branches and the demo PIN.
  static const Membership demoMembership = Membership(
    id: 'membership-demo',
    businessId: 'business-demo',
    businessName: 'Illimani Store',
    businessSlug: 'illimani-store',
    isOwner: true,
    roleName: 'Administrador',
    roleTemplate: 'admin',
    hasPin: true,
    permissions: <String>{},
    branches: <BranchRef>[
      BranchRef(id: 'branch-1', name: 'Sopocachi', code: 'C1', isDefault: true),
      BranchRef(id: 'branch-2', name: 'Miraflores', code: 'C2'),
    ],
  );

  UserAccount? _user;
  BusinessProfile? _business;
  List<Membership> _memberships;
  String? _activeBusinessId;
  String? _activeBranchId;
  String? _activeCashRegisterId = 'register-1';

  @override
  UserAccount? get currentUser => _user;

  @override
  BusinessProfile? get currentBusiness => _business;

  @override
  String get currentCashierName => _user?.fullName ?? '';

  @override
  bool get isSignedIn => _user != null;

  @override
  void saveUser(UserAccount user) => _user = user;

  @override
  void saveBusiness(BusinessProfile business) => _business = business;

  @override
  void clearUser() => _user = null;

  @override
  List<Membership> get memberships => _memberships;

  @override
  Membership? get activeMembership => _memberships
      .where((Membership m) => m.businessId == _activeBusinessId)
      .firstOrNull;

  @override
  BranchRef? get activeBranch => activeMembership?.branches
      .where((BranchRef b) => b.id == _activeBranchId)
      .firstOrNull;

  @override
  String? get activeCashRegisterId => _activeCashRegisterId;

  @override
  bool can(String permission) => activeMembership?.can(permission) ?? false;

  @override
  bool get mustChangePassword => false;

  @override
  void saveMemberships(List<Membership> memberships) =>
      _memberships = memberships;

  @override
  void selectBusiness(String businessId) {
    _activeBusinessId = businessId;
    _activeBranchId = activeMembership?.branches.firstOrNull?.id;
    _activeCashRegisterId = null;
  }

  @override
  void selectBranch(String branchId) {
    _activeBranchId = branchId;
    _activeCashRegisterId = null;
  }

  @override
  void selectCashRegister(String? cashRegisterId) =>
      _activeCashRegisterId = cashRegisterId;

  /// The demo's PIN switch: [user] takes the phone with [membership] (same
  /// business); the branch and register stay when they may use them.
  void switchTo(UserAccount user, Membership membership) {
    final String? branchId = _activeBranchId;
    _user = user;
    _memberships = <Membership>[membership];
    _activeBusinessId = membership.businessId;
    if (!membership.branches.any((BranchRef b) => b.id == branchId)) {
      _activeBranchId = membership.branches.firstOrNull?.id;
      _activeCashRegisterId = null;
    }
  }
}

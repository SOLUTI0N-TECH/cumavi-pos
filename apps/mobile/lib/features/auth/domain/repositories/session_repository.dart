import '../entities/business_profile.dart';
import '../entities/membership.dart';
import '../entities/user_account.dart';

/// Holds who is signed in and which business the POS is operating.
///
/// Other features read it (the receipt needs the store, sales need the
/// cashier name); only the auth feature writes to it.
abstract interface class SessionRepository {
  UserAccount? get currentUser;

  BusinessProfile? get currentBusiness;

  /// Name printed on receipts; empty while nobody is signed in (selling
  /// requires a session, so receipts always carry one).
  String get currentCashierName;

  bool get isSignedIn;

  void saveUser(UserAccount user);

  void saveBusiness(BusinessProfile business);

  /// Signs the user out. The business stays: it belongs to this device's
  /// POS, not to the person using it.
  void clearUser();

  /// Businesses the user works in (from the API session).
  List<Membership> get memberships;

  /// The business the POS is working with, once chosen.
  Membership? get activeMembership;

  /// The branch the POS sells from (stock, prices and cash are per branch).
  BranchRef? get activeBranch;

  /// The cash register this device works with.
  String? get activeCashRegisterId;

  /// Whether the user may do [permission] in the active business.
  bool can(String permission);

  /// The account uses a temporary password and must change it first.
  bool get mustChangePassword;

  void saveMemberships(List<Membership> memberships);

  /// Chooses the business; the branch and register are chosen again.
  void selectBusiness(String businessId);

  void selectBranch(String branchId);

  void selectCashRegister(String? cashRegisterId);
}

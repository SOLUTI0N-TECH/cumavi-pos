import '../../../../core/utils/result.dart';
import '../entities/business_profile.dart';
import '../entities/membership.dart';
import '../entities/sales_setup.dart';
import '../entities/user_account.dart';

/// Credentials of the sign-in form.
final class EmailCredentials {
  const EmailCredentials({required this.email, required this.password});

  final String email;
  final String password;
}

/// Data of the "create account" step.
final class AccountDraft {
  const AccountDraft({
    required this.fullName,
    required this.email,
    required this.password,
    this.phoneNumber,
  });

  final String fullName;
  final String email;
  final String password;

  /// Optional contact mobile, national number without the country code.
  final String? phoneNumber;
}

/// Data of the "about your business" step.
final class BusinessProfileDraft {
  const BusinessProfileDraft({
    required this.name,
    required this.type,
    required this.department,
    this.logoPath,
    this.taxId,
  });

  final String name;
  final BusinessType type;
  final BoliviaDepartment department;

  /// Local file picked on the phone, or the URL of the current logo.
  final String? logoPath;

  /// NIT. `null` keeps the current one, an empty text removes it.
  final String? taxId;
}

/// Everything the registration collects about the business (steps 3–4):
/// the business is created in one go with its categories and payment
/// methods.
final class BusinessRegistration {
  const BusinessRegistration({required this.profile, required this.setup});

  final BusinessProfileDraft profile;
  final SalesSetup setup;
}

/// The "change password" form (also the forced one after a reset).
final class PasswordChange {
  const PasswordChange({
    required this.currentPassword,
    required this.newPassword,
  });

  final String currentPassword;
  final String newPassword;
}

/// Accounts and onboarding: email and password, no third parties.
abstract interface class AuthRepository {
  Future<Result<UserAccount>> signInWithEmail(EmailCredentials credentials);

  /// Creates the account and signs it in (it has no business yet).
  Future<Result<UserAccount>> register(AccountDraft draft);

  /// Creates the business of the signed-in account and makes it active.
  Future<Result<BusinessProfile>> registerBusiness(
    BusinessRegistration registration,
  );

  /// Edits the active business ("Más → Negocio").
  Future<Result<BusinessProfile>> saveBusinessProfile(
    BusinessProfileDraft draft,
  );

  /// Ends other sessions; the forced change clears `mustChangePassword`.
  Future<Result<void>> changePassword(PasswordChange change);

  /// Ends the session of the current user on this device.
  Future<Result<void>> signOut();

  /// Reloads the businesses, roles and branches of the user.
  Future<Result<List<Membership>>> refreshMemberships();

  /// Makes [businessId] the active business (and loads its profile).
  Future<Result<BusinessProfile?>> selectBusiness(String businessId);

  /// Makes [branchId] the active branch of the active business.
  Future<Result<void>> selectBranch(String branchId);
}

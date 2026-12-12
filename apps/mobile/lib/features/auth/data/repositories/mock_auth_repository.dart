import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../../../core/utils/text_normalizer.dart';
import '../../../catalog/domain/entities/product_category.dart';
import '../../../catalog/domain/repositories/product_repository.dart';
import '../../domain/entities/business_profile.dart';
import '../../domain/entities/membership.dart';
import '../../domain/entities/user_account.dart';
import '../../domain/repositories/auth_repository.dart';
import '../../domain/repositories/session_repository.dart';

/// Authentication without a backend (demo mode).
///
/// Every method waits like a network call, stores the result in the
/// [SessionRepository] and accepts any well-formed input.
final class MockAuthRepository implements AuthRepository {
  MockAuthRepository({
    required SessionRepository sessionRepository,
    required ProductRepository productRepository,
    Duration? latency,
  }) : _sessionRepository = sessionRepository,
       _productRepository = productRepository,
       _latency = latency ?? const Duration(milliseconds: 700);

  final SessionRepository _sessionRepository;
  final ProductRepository _productRepository;
  final Duration _latency;

  @override
  Future<Result<UserAccount>> signInWithEmail(
    EmailCredentials credentials,
  ) async {
    await _simulateLatency();
    final String localPart = credentials.email.split('@').first;
    final UserAccount user = UserAccount(
      id: 'user-${localPart.hashCode.abs()}',
      fullName: _nameFromEmail(localPart),
      provider: AuthProvider.email,
      email: credentials.email.trim(),
    );
    _sessionRepository.saveUser(user);
    return Success<UserAccount>(user);
  }

  @override
  Future<Result<UserAccount>> register(AccountDraft draft) async {
    await _simulateLatency();
    final UserAccount user = UserAccount(
      id: 'user-${draft.email.hashCode.abs()}',
      fullName: draft.fullName.trim(),
      provider: AuthProvider.email,
      email: draft.email.trim(),
      phoneNumber: draft.phoneNumber,
    );
    _sessionRepository.saveUser(user);
    return Success<UserAccount>(user);
  }

  @override
  Future<Result<BusinessProfile>> registerBusiness(
    BusinessRegistration registration,
  ) async {
    final Result<BusinessProfile> saved = await saveBusinessProfile(
      BusinessProfileDraft(
        name: registration.profile.name,
        type: registration.profile.type,
        department: registration.profile.department,
        logoPath: registration.profile.logoPath,
        taxId: registration.setup.taxId ?? '',
      ),
    );
    if (saved case Failed<BusinessProfile>()) return saved;
    final Failure? categories = await _createMissingCategories(
      registration.setup.categoryNames,
    );
    return categories == null ? saved : Failed<BusinessProfile>(categories);
  }

  @override
  Future<Result<BusinessProfile>> saveBusinessProfile(
    BusinessProfileDraft draft,
  ) async {
    await _simulateLatency();
    final BusinessProfile business = BusinessProfile(
      id:
          _sessionRepository.currentBusiness?.id ??
          'business-${DateTime.now().millisecondsSinceEpoch}',
      name: draft.name.trim(),
      type: draft.type,
      department: draft.department,
      logoPath: draft.logoPath,
      taxId: switch (draft.taxId?.trim()) {
        null => _sessionRepository.currentBusiness?.taxId,
        '' => null,
        final String taxId => taxId,
      },
    );
    _sessionRepository.saveBusiness(business);
    return Success<BusinessProfile>(business);
  }

  @override
  Future<Result<void>> changePassword(PasswordChange change) async {
    await _simulateLatency();
    return const Success<void>(null);
  }

  @override
  Future<Result<void>> signOut() async {
    await _simulateLatency();
    _sessionRepository.clearUser();
    return const Success<void>(null);
  }

  @override
  Future<Result<List<Membership>>> refreshMemberships() async =>
      Success<List<Membership>>(_sessionRepository.memberships);

  @override
  Future<Result<BusinessProfile?>> selectBusiness(String businessId) async {
    _sessionRepository.selectBusiness(businessId);
    return Success<BusinessProfile?>(_sessionRepository.currentBusiness);
  }

  @override
  Future<Result<void>> selectBranch(String branchId) async {
    _sessionRepository.selectBranch(branchId);
    return const Success<void>(null);
  }

  /// The backend creates them with the business; the demo does it here.
  Future<Failure?> _createMissingCategories(List<String> names) async {
    final Result<List<ProductCategory>> existing = await _productRepository
        .getCategories(includeArchived: true);
    if (existing case Failed<List<ProductCategory>>(:final Failure failure)) {
      return failure;
    }
    final Set<String> known = <String>{
      for (final ProductCategory category in existing.valueOrNull!)
        TextNormalizer.normalize(category.name),
    };
    for (final String name in names) {
      if (!known.add(TextNormalizer.normalize(name))) continue;
      if (await _productRepository.createCategory(name.trim())
          case Failed<ProductCategory>(:final Failure failure)) {
        return failure;
      }
    }
    return null;
  }

  Future<void> _simulateLatency() => Future<void>.delayed(_latency);

  String _nameFromEmail(String localPart) {
    final Iterable<String> words = localPart
        .split(RegExp(r'[._-]'))
        .where((String word) => word.isNotEmpty)
        .map(
          (String word) =>
              word[0].toUpperCase() + word.substring(1).toLowerCase(),
        );
    return words.isEmpty ? 'Vendedor' : words.join(' ');
  }
}

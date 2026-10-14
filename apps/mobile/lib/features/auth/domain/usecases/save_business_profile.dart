import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/business_profile.dart';
import '../repositories/auth_repository.dart';

/// Stores the business data: step 3 of the registration and the business
/// settings in "Más".
final class SaveBusinessProfile
    implements UseCase<BusinessProfile, BusinessProfileDraft> {
  const SaveBusinessProfile(this._repository);

  final AuthRepository _repository;

  /// Bolivian NIT: digits only.
  static final RegExp _taxIdPattern = RegExp(r'^\d{5,15}$');

  @override
  Future<Result<BusinessProfile>> call(BusinessProfileDraft input) async {
    final Failure? failure = validate(input);
    if (failure != null) return Failed<BusinessProfile>(failure);
    return _repository.saveBusinessProfile(input);
  }

  /// Name of at least 3 characters and a NIT of 5–15 digits (optional).
  static Failure? validate(BusinessProfileDraft input) {
    if (input.name.trim().length < 3) {
      return const ValidationFailure(FailureCode.businessNameTooShort);
    }
    final String? taxId = input.taxId?.trim();
    if (taxId != null && taxId.isNotEmpty && !_taxIdPattern.hasMatch(taxId)) {
      return const ValidationFailure(FailureCode.invalidTaxId);
    }
    return null;
  }
}

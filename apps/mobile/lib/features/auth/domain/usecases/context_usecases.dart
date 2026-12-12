import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/business_profile.dart';
import '../entities/membership.dart';
import '../repositories/auth_repository.dart';

/// Businesses, roles and branches of the user, fresh from the server.
final class LoadMemberships implements UseCase<List<Membership>, NoParams> {
  const LoadMemberships(this._repository);

  final AuthRepository _repository;

  @override
  Future<Result<List<Membership>>> call(NoParams input) =>
      _repository.refreshMemberships();
}

/// Works with another business (its branch and register are chosen again).
final class SelectBusiness implements UseCase<BusinessProfile?, String> {
  const SelectBusiness(this._repository);

  final AuthRepository _repository;

  @override
  Future<Result<BusinessProfile?>> call(String input) =>
      _repository.selectBusiness(input);
}

/// Sells from another branch: stock, prices and cash are per branch.
final class SelectBranch implements UseCase<void, String> {
  const SelectBranch(this._repository);

  final AuthRepository _repository;

  @override
  Future<Result<void>> call(String input) => _repository.selectBranch(input);
}

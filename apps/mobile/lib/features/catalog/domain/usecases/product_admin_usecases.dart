import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/product.dart';
import '../repositories/product_repository.dart';

final class ProductArchiving {
  const ProductArchiving({required this.productId, required this.archived});

  final String productId;
  final bool archived;
}

/// Archives a product (it leaves the lists and can't be sold) or restores
/// it. Its sales and movements keep it.
final class SetProductArchived implements UseCase<Product, ProductArchiving> {
  const SetProductArchived(this._repository);

  final ProductRepository _repository;

  @override
  Future<Result<Product>> call(ProductArchiving input) =>
      _repository.setArchived(input.productId, archived: input.archived);
}

final class BranchPriceChange {
  const BranchPriceChange({
    required this.productId,
    this.variantId,
    this.price,
  });

  final String productId;
  final String? variantId;

  /// `null` goes back to the business price.
  final double? price;
}

/// Own price of a product in the active branch.
final class SetBranchPrice implements UseCase<Product, BranchPriceChange> {
  const SetBranchPrice(this._repository);

  final ProductRepository _repository;

  @override
  Future<Result<Product>> call(BranchPriceChange input) async {
    if (input.price case final double price when price <= 0) {
      return const Failed<Product>(
        ValidationFailure(FailureCode.invalidSalePrice),
      );
    }
    return _repository.setBranchPrice(
      input.productId,
      variantId: input.variantId,
      price: input.price,
    );
  }
}

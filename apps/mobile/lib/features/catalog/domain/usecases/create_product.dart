import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/product.dart';
import '../entities/product_draft.dart';
import '../repositories/product_repository.dart';
import 'product_draft_rules.dart';

/// Validates the product form and stores the new product with its initial
/// stock (the repository records it as "Inventario inicial": the backend in
/// the same request, the demo with its movements ledger).
final class CreateProduct implements UseCase<Product, ProductDraft> {
  const CreateProduct(this._productRepository);

  final ProductRepository _productRepository;

  @override
  Future<Result<Product>> call(ProductDraft input) async {
    final Failure? validation = ProductDraftRules.validate(input);
    if (validation != null) return Failed<Product>(validation);
    return _productRepository.createProduct(input);
  }
}

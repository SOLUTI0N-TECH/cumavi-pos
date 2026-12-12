import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/product.dart';
import '../repositories/product_repository.dart';

/// Filters for [GetProducts] and [GetProductPage].
final class ProductQuery {
  const ProductQuery({
    this.query = '',
    this.categoryId,
    this.showOnline,
    this.page = 1,
    this.pageSize = defaultPageSize,
  });

  static const int defaultPageSize = 50;

  final String query;

  /// `null` means every category.
  final String? categoryId;

  /// Only the products shown (or hidden) in the online catalog.
  final bool? showOnline;

  /// From 1.
  final int page;
  final int pageSize;

  ProductQuery nextPage() => ProductQuery(
    query: query,
    categoryId: categoryId,
    showOnline: showOnline,
    page: page + 1,
    pageSize: pageSize,
  );
}

/// Lists catalog products for the inventory list and the sale search screen.
final class GetProducts implements UseCase<List<Product>, ProductQuery> {
  const GetProducts(this._repository);

  final ProductRepository _repository;

  @override
  Future<Result<List<Product>>> call(ProductQuery input) {
    return _repository.getProducts(
      query: input.query,
      categoryId: input.categoryId,
    );
  }
}

/// One page of the catalog, for lists that may grow (inventory, search,
/// pickers).
final class GetProductPage implements UseCase<ProductPage, ProductQuery> {
  const GetProductPage(this._repository);

  final ProductRepository _repository;

  @override
  Future<Result<ProductPage>> call(ProductQuery input) =>
      _repository.getProductPage(input);
}

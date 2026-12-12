import '../../../../core/utils/result.dart';
import '../entities/product.dart';
import '../entities/product_category.dart';
import '../entities/product_code_match.dart';
import '../entities/product_draft.dart';
import '../usecases/get_products.dart';

/// One page of products (search results, the inventory list).
final class ProductPage {
  const ProductPage({
    required this.items,
    required this.total,
    required this.page,
    required this.pageSize,
  });

  final List<Product> items;

  /// Products matching the query, across every page.
  final int total;
  final int page;
  final int pageSize;

  bool get hasMore => page * pageSize < total;
}

/// Read/write access to the catalog: in memory (demo) or the backend.
abstract interface class ProductRepository {
  /// Products filtered by free text and/or category, newest first. With the
  /// backend only the first 100: lists that may grow use [getProductPage].
  ///
  /// [categoryId] `null` means "all categories".
  Future<Result<List<Product>>> getProducts({
    String query = '',
    String? categoryId,
  });

  /// Page [ProductQuery.page] (from 1) of the products matching [query].
  Future<Result<ProductPage>> getProductPage(ProductQuery query);

  Future<Result<Product>> getProductById(String id);

  /// The product or variant whose SKU or barcode is [code] (already
  /// normalized); fails with `productCodeNotFound`.
  Future<Result<ProductCodeMatch>> findByCode(String code);

  /// Products at or below the low-stock threshold, most urgent first.
  Future<Result<List<Product>>> getLowStockProducts();

  /// Categories in the seller's order; archived ones only when asked.
  Future<Result<List<ProductCategory>>> getCategories({
    bool includeArchived = false,
  });

  /// Fails with `categoryNameTaken` when another category (archived ones
  /// included) has the same name, ignoring case and accents.
  Future<Result<ProductCategory>> createCategory(String name);

  /// Products of the category show the new name everywhere.
  Future<Result<ProductCategory>> renameCategory(String id, String name);

  /// [orderedIds] lists the category ids in the new order.
  Future<Result<void>> reorderCategories(List<String> orderedIds);

  Future<Result<ProductCategory>> setCategoryArchived(
    String id, {
    required bool archived,
  });

  Future<Result<Product>> createProduct(ProductDraft draft);

  /// Replaces the editable data of product [id]; its id and creation date
  /// stay the same. Stock never changes here.
  Future<Result<Product>> updateProduct(String id, ProductDraft draft);

  /// Next free SKU of the category (`CAL-004`).
  Future<Result<String>> suggestSku(String categoryId);

  /// Archived products can't be sold and leave the lists.
  Future<Result<Product>> setArchived(String id, {required bool archived});

  /// Own price of the product (or one variant) in the active branch;
  /// `null` goes back to the business price.
  Future<Result<Product>> setBranchPrice(
    String productId, {
    String? variantId,
    double? price,
  });
}

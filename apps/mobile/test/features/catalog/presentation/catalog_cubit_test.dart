import 'dart:async';

import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/datasources/catalog_seed_data.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_category.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/repositories/product_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/usecases/find_product_by_code.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/usecases/get_categories.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/usecases/get_products.dart';
import 'package:cumavi_pos_mobile/features/catalog/presentation/cubit/catalog_cubit.dart';
import 'package:flutter_test/flutter_test.dart';

/// Answers pages of the demo catalog; a page whose query or category has
/// a gate waits for it, so tests decide the order of the answers.
final class _PagedRepository extends Fake implements ProductRepository {
  final List<Product> catalog = CatalogSeedData.products();
  final List<ProductQuery> queries = <ProductQuery>[];
  final Map<String, Completer<void>> gates = <String, Completer<void>>{};

  /// Overrides the page size asked for, so the catalog spans several.
  int? pageSize;

  @override
  Future<Result<List<ProductCategory>>> getCategories({
    bool includeArchived = false,
  }) async => const Success<List<ProductCategory>>(CatalogSeedData.categories);

  @override
  Future<Result<List<Product>>> getProducts({
    String query = '',
    String? categoryId,
  }) async => Success<List<Product>>(catalog);

  @override
  Future<Result<ProductPage>> getProductPage(ProductQuery query) async {
    queries.add(query);
    final int size = pageSize ?? query.pageSize;
    await gates[query.categoryId ?? query.query]?.future;
    final List<Product> matching = <Product>[
      for (final Product product in catalog)
        if (query.categoryId == null || product.category.id == query.categoryId)
          product,
    ];
    return Success<ProductPage>(
      ProductPage(
        items: matching.skip((query.page - 1) * size).take(size).toList(),
        total: matching.length,
        page: query.page,
        pageSize: size,
      ),
    );
  }
}

void main() {
  late _PagedRepository repository;
  late CatalogCubit cubit;

  setUp(() {
    repository = _PagedRepository();
    cubit = CatalogCubit(
      getProducts: GetProducts(repository),
      getProductPage: GetProductPage(repository),
      getCategories: GetCategories(repository),
      findProductByCode: FindProductByCode(repository),
      searchDelay: const Duration(milliseconds: 20),
    );
  });

  tearDown(() => cubit.close());

  test('typing searches once, after the pause', () async {
    await cubit.load();
    repository.queries.clear();

    await Future.wait(<Future<void>>[
      cubit.queryChanged('r'),
      cubit.queryChanged('ro'),
      cubit.queryChanged('roj'),
    ]);

    expect(repository.queries.map((ProductQuery q) => q.query), <String>[
      'roj',
    ]);
    expect(cubit.state.query, 'roj');
  });

  test('an answer to an older search is dropped', () async {
    await cubit.load();
    final String first = CatalogSeedData.categories.first.id;
    final String second = CatalogSeedData.categories[1].id;
    final Completer<void> slow = repository.gates[first] = Completer<void>();

    final Future<void> older = cubit.categorySelected(first);
    await cubit.categorySelected(second);
    slow.complete();
    await older;

    expect(cubit.state.selectedCategoryId, second);
    expect(
      cubit.state.products.every((Product p) => p.category.id == second),
      isTrue,
    );
  });

  test('loads the next page until there are no more', () async {
    final int total = repository.catalog.length;
    repository.pageSize = 4;
    await cubit.load();
    expect(cubit.state.products, hasLength(4));
    expect(cubit.state.hasMore, isTrue);

    while (cubit.state.hasMore) {
      await cubit.loadMore();
    }

    expect(cubit.state.products, hasLength(total));
    expect(
      cubit.state.products.map((Product p) => p.id).toSet(),
      hasLength(total),
    );
    expect(cubit.state.isLoadingMore, isFalse);
  });
}

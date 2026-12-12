import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/product.dart';
import '../../domain/entities/product_category.dart';
import '../../domain/entities/product_code_match.dart';
import '../../domain/repositories/product_repository.dart';
import '../../domain/usecases/find_product_by_code.dart';
import '../../domain/usecases/get_categories.dart';
import '../../domain/usecases/get_products.dart';
import 'catalog_state.dart';

/// Catalog search (inventory list and selling): free text plus a single
/// category filter, a page at a time. Typing waits [searchDelay] before
/// asking and an answer to an older query is dropped, so results never
/// jump back.
class CatalogCubit extends Cubit<CatalogState> {
  CatalogCubit({
    required GetProducts getProducts,
    required GetProductPage getProductPage,
    required GetCategories getCategories,
    required FindProductByCode findProductByCode,
    this.searchDelay = const Duration(milliseconds: 300),
  }) : _getProducts = getProducts,
       _getProductPage = getProductPage,
       _getCategories = getCategories,
       _findProductByCode = findProductByCode,
       super(const CatalogState());

  final GetProducts _getProducts;
  final GetProductPage _getProductPage;
  final GetCategories _getCategories;
  final FindProductByCode _findProductByCode;

  /// Pause after the last keystroke before searching.
  final Duration searchDelay;

  /// Id of the latest search; older answers are ignored.
  int _searchId = 0;

  /// The product or variant with a scanned or typed [code]. The screen
  /// decides what to do with it (sell it, open it…), so it is not state.
  Future<Result<ProductCodeMatch>> findByCode(String code) =>
      _findProductByCode(code);

  Future<void> load({String? categoryId}) async {
    emit(
      state.copyWith(
        status: CatalogStatus.loading,
        selectedCategoryId: categoryId,
        clearCategory: categoryId == null,
      ),
    );

    final Result<List<ProductCategory>> categoriesResult = await _getCategories(
      const NoParams(),
    );
    if (categoriesResult case Success<List<ProductCategory>>(
      :final List<ProductCategory> value,
    )) {
      emit(state.copyWith(categories: value));
      await _refreshCategoryCounts(value);
    }
    await _search();
  }

  Future<void> queryChanged(String query) async {
    emit(state.copyWith(query: query));
    final int id = ++_searchId;
    await Future<void>.delayed(searchDelay);
    if (id != _searchId || isClosed) return;
    await _search(id: id);
  }

  Future<void> categorySelected(String? categoryId) async {
    emit(
      state.copyWith(
        selectedCategoryId: categoryId,
        clearCategory: categoryId == null,
      ),
    );
    await _search();
  }

  /// Next page, appended (the list asks for it near the end).
  Future<void> loadMore() async {
    if (!state.hasMore || state.isLoadingMore) return;
    final int id = _searchId;
    emit(state.copyWith(isLoadingMore: true));
    final Result<ProductPage> result = await _getProductPage(
      _query(page: state.page + 1),
    );
    if (id != _searchId || isClosed) return;
    switch (result) {
      case Success<ProductPage>(:final ProductPage value):
        emit(
          state.copyWith(
            products: <Product>[...state.products, ...value.items],
            page: value.page,
            hasMore: value.hasMore,
            isLoadingMore: false,
          ),
        );
      case Failed<ProductPage>(:final failure):
        emit(state.copyWith(isLoadingMore: false, failure: failure));
    }
  }

  ProductQuery _query({int page = 1}) => ProductQuery(
    query: state.query,
    categoryId: state.selectedCategoryId,
    page: page,
  );

  Future<void> _search({int? id}) async {
    final int searchId = id ?? ++_searchId;
    final Result<ProductPage> result = await _getProductPage(_query());
    if (searchId != _searchId || isClosed) return;

    switch (result) {
      case Success<ProductPage>(:final ProductPage value):
        emit(
          state.copyWith(
            status: CatalogStatus.ready,
            products: value.items,
            page: value.page,
            hasMore: value.hasMore,
            isLoadingMore: false,
          ),
        );
      case Failed<ProductPage>(:final failure):
        emit(state.copyWith(status: CatalogStatus.failure, failure: failure));
    }
  }

  /// Counts of the filter chips: from the server when it sends them,
  /// counted over the demo catalog otherwise.
  Future<void> _refreshCategoryCounts(List<ProductCategory> categories) async {
    if (categories.every((ProductCategory c) => c.productCount != null)) {
      emit(
        state.copyWith(
          categoryCounts: <String, int>{
            for (final ProductCategory category in categories)
              category.id: category.productCount!,
          },
        ),
      );
      return;
    }
    final Result<List<Product>> result = await _getProducts(
      const ProductQuery(),
    );
    if (result case Success<List<Product>>(:final List<Product> value)) {
      final Map<String, int> counts = <String, int>{};
      for (final Product product in value) {
        counts.update(
          product.category.id,
          (int current) => current + 1,
          ifAbsent: () => 1,
        );
      }
      emit(state.copyWith(categoryCounts: counts));
    }
  }
}

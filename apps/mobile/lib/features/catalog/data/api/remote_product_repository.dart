import '../../../../core/network/api_client.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/network/json.dart';
import '../../../../core/utils/result.dart';
import '../../../auth/domain/repositories/session_repository.dart';
import '../../domain/entities/product.dart';
import '../../domain/entities/product_category.dart';
import '../../domain/entities/product_code_match.dart';
import '../../domain/entities/product_draft.dart';
import '../../domain/entities/product_image.dart';
import '../../domain/repositories/product_repository.dart';
import '../../domain/usecases/get_products.dart';
import 'product_api_mappers.dart';

/// [ProductRepository] against the catalog API. Search, codes, low stock
/// and SKU suggestions run on the server; stock and prices are those of the
/// active branch (`x-branch-id`).
///
/// Photos taken on the phone are uploaded here: on create, each local file
/// becomes a `fileId`; on edit, removed photos are deleted, new ones added
/// and the order saved before the product itself.
final class RemoteProductRepository implements ProductRepository {
  RemoteProductRepository({
    required ApiClient client,
    required SessionRepository session,
  }) : _client = client,
       _session = session;

  final ApiClient _client;
  final SessionRepository _session;

  /// Lists that read everything in one go (pickers, the demo-sized
  /// callers) get the first page this big.
  static const int _bulkPageSize = 100;

  @override
  Future<Result<List<Product>>> getProducts({
    String query = '',
    String? categoryId,
  }) => guardApi(() async {
    final ProductPage page = await _page(
      ProductQuery(
        query: query,
        categoryId: categoryId,
        pageSize: _bulkPageSize,
      ),
    );
    return page.items;
  });

  @override
  Future<Result<ProductPage>> getProductPage(ProductQuery query) =>
      guardApi(() => _page(query));

  Future<ProductPage> _page(ProductQuery query) async {
    final Json data = await _client.get(
      '/products',
      query: <String, Object?>{
        if (query.query.trim().isNotEmpty) 'q': query.query.trim(),
        'categoryId': query.categoryId,
        'showOnline': query.showOnline?.toString(),
        'page': query.page,
        'limit': query.pageSize,
      },
    ) as Json;
    return ProductPage(
      items: <Product>[
        for (final Json item in data.list('items'))
          ProductApiMappers.product(item),
      ],
      total: data.integer('total'),
      page: data.integer('page'),
      pageSize: data.integer('limit'),
    );
  }

  @override
  Future<Result<Product>> getProductById(String id) =>
      guardApi(() => _product(id));

  Future<Product> _product(String id) async =>
      ProductApiMappers.product(await _client.get('/products/$id') as Json);

  @override
  Future<Result<ProductCodeMatch>> findByCode(String code) =>
      guardApi(() async {
        final Json match = await _client.get(
          '/products/lookup',
          query: <String, Object?>{'code': code},
        ) as Json;
        final Product product = ProductApiMappers.product(match.obj('product'));
        final String? variantId = match.strOrNull('variantId');
        return ProductCodeMatch(
          product: product,
          variant: variantId == null ? null : product.variantById(variantId),
        );
      });

  @override
  Future<Result<List<Product>>> getLowStockProducts() => guardApi(() async {
    final Json data = await _client.get('/products/low-stock') as Json;
    return <Product>[
      for (final Json item in data.list('items'))
        ProductApiMappers.product(item),
    ];
  });

  @override
  Future<Result<List<ProductCategory>>> getCategories({
    bool includeArchived = false,
  }) => guardApi(() async {
    final Object? data = await _client.get(
      '/categories',
      query: <String, Object?>{'includeArchived': includeArchived.toString()},
    );
    return <ProductCategory>[
      for (final Json item in jsonList(data)) ProductApiMappers.category(item),
    ];
  });

  @override
  Future<Result<ProductCategory>> createCategory(String name) =>
      guardApi(() async {
        final Json data = await _client.post(
          '/categories',
          body: <String, Object?>{'name': name.trim()},
        ) as Json;
        return ProductApiMappers.category(data);
      });

  @override
  Future<Result<ProductCategory>> renameCategory(String id, String name) =>
      _patchCategory(id, <String, Object?>{'name': name.trim()});

  @override
  Future<Result<ProductCategory>> setCategoryArchived(
    String id, {
    required bool archived,
  }) => _patchCategory(id, <String, Object?>{'isArchived': archived});

  Future<Result<ProductCategory>> _patchCategory(String id, Json body) =>
      guardApi(() async {
        final Json data =
            await _client.patch('/categories/$id', body: body) as Json;
        return ProductApiMappers.category(data);
      });

  @override
  Future<Result<void>> reorderCategories(List<String> orderedIds) => guardApi(
    () => _client.put(
      '/categories/order',
      body: <String, Object?>{'ids': orderedIds},
    ),
  );

  @override
  Future<Result<Product>> createProduct(ProductDraft draft) =>
      guardApi(() async {
        final Map<String, String> fileIds = <String, String>{};
        for (final ProductImage image in draft.images) {
          fileIds[image.id] = image.fileId ?? await _uploadLoose(image.path);
        }
        final String id = ApiClient.newId();
        final Json body = <String, Object?>{
          'id': id,
          ...ProductApiMappers.draftBody(
            draft,
            fileIdOf: (String imageId) => fileIds[imageId],
            withStock: true,
          ),
          'imageFileIds': <String>[
            for (final ProductImage image in draft.images) fileIds[image.id]!,
          ],
        };
        final Json data = await _client.post(
          '/products',
          body: body,
          idempotencyKey: id,
        ) as Json;
        return ProductApiMappers.product(data);
      });

  @override
  Future<Result<Product>> updateProduct(String id, ProductDraft draft) =>
      guardApi(() async {
        final Product current = await _product(id);
        final Map<String, String> fileIds = await _syncImages(current, draft);
        final Json data = await _client.put(
          '/products/$id',
          body: ProductApiMappers.draftBody(
            draft,
            fileIdOf: (String imageId) => fileIds[imageId],
          ),
        ) as Json;
        return ProductApiMappers.product(data);
      });

  /// Makes the server gallery match the draft's and returns the file of
  /// each draft photo (by its id in the draft).
  Future<Map<String, String>> _syncImages(
    Product current,
    ProductDraft draft,
  ) async {
    final Set<String> kept = <String>{
      for (final ProductImage image in draft.images)
        if (image.fileId != null) image.id,
    };
    for (final ProductImage image in current.images) {
      if (!kept.contains(image.id)) {
        await _client.delete('/products/${current.id}/images/${image.id}');
      }
    }

    final Map<String, String> fileIds = <String, String>{};
    final List<String> order = <String>[];
    Set<String> known = <String>{
      for (final ProductImage image in current.images) image.id,
    };
    for (final ProductImage image in draft.images) {
      if (image.fileId != null) {
        fileIds[image.id] = image.fileId!;
        order.add(image.id);
        continue;
      }
      final Product updated = ProductApiMappers.product(
        await _client.upload(
          '/products/${current.id}/images',
          filePath: image.path,
        ) as Json,
      );
      final ProductImage added = updated.images.firstWhere(
        (ProductImage candidate) => !known.contains(candidate.id),
      );
      known = <String>{for (final ProductImage i in updated.images) i.id};
      fileIds[image.id] = added.fileId!;
      order.add(added.id);
    }
    if (order.length > 1) {
      await _client.put(
        '/products/${current.id}/images/order',
        body: <String, Object?>{'ids': order},
      );
    }
    return fileIds;
  }

  /// A photo for a product that doesn't exist yet (the create form).
  Future<String> _uploadLoose(String path) async {
    final Json file =
        await _client.upload('/products/images', filePath: path) as Json;
    return file.str('id');
  }

  @override
  Future<Result<String>> suggestSku(String categoryId) => guardApi(() async {
    final Json data = await _client.get(
      '/products/suggest-sku',
      query: <String, Object?>{'categoryId': categoryId},
    ) as Json;
    return data.str('sku');
  });

  @override
  Future<Result<Product>> setArchived(String id, {required bool archived}) =>
      guardApi(() async {
        final Json data = await _client.patch(
          '/products/$id',
          body: <String, Object?>{'isActive': !archived},
        ) as Json;
        return ProductApiMappers.product(data);
      });

  @override
  Future<Result<Product>> setBranchPrice(
    String productId, {
    String? variantId,
    double? price,
  }) => guardApi(() async {
    final String? branchId = _session.activeBranch?.id;
    await _client.put(
      '/branches/$branchId/prices',
      body: <String, Object?>{
        'items': <Json>[
          <String, Object?>{
            'productId': productId,
            'variantId': variantId,
            'price': price,
          },
        ],
      },
    );
    return _product(productId);
  });
}

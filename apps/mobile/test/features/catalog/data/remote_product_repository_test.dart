import 'dart:io';

import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/session_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/api/remote_product_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_code_match.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_draft.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_image.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_variant.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/stock_level.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/repositories/product_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/usecases/get_products.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../../helpers/fake_api.dart';

final class _Session extends Fake implements SessionRepository {
  @override
  BranchRef? get activeBranch =>
      const BranchRef(id: 'c1', name: 'Central', code: 'C1');
}

Map<String, Object?> _image(String id, String fileId) => <String, Object?>{
  'id': id,
  'url': 'https://files.test/$fileId.jpg',
  'fileId': fileId,
};

/// A `ProductDto` like the backend's, with two sizes of one color.
Map<String, Object?> productDto({
  String id = 'p1',
  List<Map<String, Object?>>? images,
  bool withCost = true,
  bool isActive = true,
  Object? stockByBranch,
}) => <String, Object?>{
  'id': id,
  'name': 'Zapatilla urbana',
  'category': <String, Object?>{
    'id': 'cat1',
    'name': 'Calzado',
    'sortOrder': 0,
    'isArchived': false,
  },
  'description': '',
  'salePrice': 250,
  'basePrice': 250,
  'costPrice': ?(withCost ? 140 : null),
  'sku': 'CAL-001',
  'showOnline': true,
  'isActive': isActive,
  'createdAt': '2026-10-01T12:00:00.000Z',
  'stock': 7,
  'stockLevel': 'low',
  'images': images ?? <Object?>[_image('i1', 'f1')],
  'options': <Object?>[
    <String, Object?>{
      'name': 'Talla',
      'values': <String>['38', '40'],
    },
  ],
  'variants': <Object?>[
    <String, Object?>{
      'id': 'v-38',
      'optionValues': <String, Object?>{'Talla': '38'},
      'stock': 3,
      'price': 250,
      'sku': 'CAL-001-38',
    },
    <String, Object?>{
      'id': 'v-40',
      'optionValues': <String, Object?>{'Talla': '40'},
      'stock': 4,
      'price': 270,
      'imageId': 'i1',
    },
  ],
  'stockByBranch': stockByBranch,
};

String _route(RequestOptions request) =>
    '${request.method} ${request.uri.path.replaceFirst('/v1', '')}';

void main() {
  late Directory photos;

  setUpAll(() => photos = Directory.systemTemp.createTempSync('cumavi-photos'));
  // Windows may still hold the uploaded file for a moment.
  tearDownAll(() {
    try {
      photos.deleteSync(recursive: true);
    } on FileSystemException {
      // The system cleans its temp folder.
    }
  });

  String localPhoto(String name) =>
      (File('${photos.path}/$name.jpg')..writeAsBytesSync(<int>[1, 2, 3])).path;

  Future<(RemoteProductRepository, FakeAdapter)> repositoryWith(
    ResponseBody Function(String route, RequestOptions request) handler,
  ) async {
    final FakeAdapter adapter = FakeAdapter(
      (RequestOptions request) => handler(_route(request), request),
    );
    return (
      RemoteProductRepository(
        client: await fakeClient(adapter),
        session: _Session(),
      ),
      adapter,
    );
  }

  test('maps a ProductDto with variants, branches and no cost', () async {
    final (RemoteProductRepository repository, _) = await repositoryWith(
      (_, _) => ok(
        productDto(
          withCost: false,
          isActive: false,
          stockByBranch: <Object?>[
            <String, Object?>{
              'branchId': 'c1',
              'branchName': 'Central',
              'stock': 7,
            },
            <String, Object?>{
              'branchId': 'c2',
              'branchName': 'Norte',
              'stock': 2,
            },
          ],
        ),
      ),
    );

    final Product product = (await repository.getProductById('p1'))
        .valueOrNull!;

    expect(product.category.name, 'Calzado');
    expect(product.costPrice, 0);
    expect(product.isArchived, isTrue);
    expect(product.stockLevel, StockLevel.low);
    expect(product.images.single.fileId, 'f1');
    expect(product.images.single.path, 'https://files.test/f1.jpg');
    // The same price as the product is not an own price.
    expect(product.variantById('v-38')!.price, isNull);
    expect(product.variantById('v-40')!.price, 270);
    expect(product.variantById('v-40')!.key, '40');
    expect(product.variantById('v-40')!.imageId, 'i1');
    expect(
      product.stockByBranch!.map((BranchStock branch) => branch.stock),
      <int>[7, 2],
    );
  });

  test('pages the search on the server', () async {
    final (
      RemoteProductRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (_, _) => ok(<String, Object?>{
        'items': <Object?>[productDto()],
        'total': 51,
        'page': 1,
        'limit': 50,
      }),
    );

    final ProductPage page = (await repository.getProductPage(
      const ProductQuery(query: ' rojo ', categoryId: 'cat1'),
    )).valueOrNull!;

    expect(page.items.single.id, 'p1');
    expect(page.hasMore, isTrue);
    expect(adapter.requests.single.uri.queryParameters, <String, String>{
      'q': 'rojo',
      'categoryId': 'cat1',
      'page': '1',
      'limit': '50',
    });
  });

  test('looks a code up and returns its variant', () async {
    final (
      RemoteProductRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (_, _) =>
          ok(<String, Object?>{'product': productDto(), 'variantId': 'v-40'}),
    );

    final ProductCodeMatch match = (await repository.findByCode('CAL-001-40'))
        .valueOrNull!;

    expect(match.variant?.id, 'v-40');
    expect(adapter.requests.single.uri.path, '/v1/products/lookup');
    expect(adapter.requests.single.uri.queryParameters['code'], 'CAL-001-40');
  });

  test('uploads the local photos before creating the product', () async {
    int uploads = 0;
    final (
      RemoteProductRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith((String route, _) {
      if (route == 'POST /products/images') {
        uploads++;
        return ok(<String, Object?>{'id': 'f$uploads'}, status: 201);
      }
      return ok(productDto(), status: 201);
    });
    final ProductDraft draft = ProductDraft(
      name: ' Zapatilla urbana ',
      categoryId: 'cat1',
      salePrice: 250,
      costPrice: 140,
      images: <ProductImage>[
        ProductImage(id: 'local-a', path: localPhoto('a')),
        ProductImage(id: 'local-b', path: localPhoto('b')),
      ],
      options: const <VariantOption>[
        VariantOption(name: 'Talla', values: <String>['38', '40']),
      ],
      variants: const <ProductVariant>[
        ProductVariant(
          id: '38',
          optionValues: <String, String>{'Talla': '38'},
          stockQuantity: 3,
        ),
        ProductVariant(
          id: '40',
          optionValues: <String, String>{'Talla': '40'},
          stockQuantity: 4,
          imageId: 'local-b',
          price: 270,
        ),
      ],
    );

    final Result<Product> result = await repository.createProduct(draft);

    expect(result.valueOrNull?.id, 'p1');
    expect(adapter.requests.map(_route), <String>[
      'POST /products/images',
      'POST /products/images',
      'POST /products',
    ]);
    expect(adapter.requests.first.data, isA<FormData>());
    final RequestOptions create = adapter.requests.last;
    final Map<String, Object?> body = create.data as Map<String, Object?>;
    expect(body['name'], 'Zapatilla urbana');
    expect(body['imageFileIds'], <String>['f1', 'f2']);
    expect(create.headers['Idempotency-Key'], body['id']);
    final List<Object?> variants = body['variants']! as List<Object?>;
    expect(variants.last, <String, Object?>{
      'optionValues': <String, String>{'Talla': '40'},
      'price': 270.0,
      'imageFileId': 'f2',
      'stock': 4,
    });
  });

  test('syncs the gallery, then saves the product by option values', () async {
    final (
      RemoteProductRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith((String route, _) {
      return switch (route) {
        'GET /products/p1' => ok(
          productDto(
            images: <Map<String, Object?>>[
              _image('i1', 'f1'),
              _image('i2', 'f2'),
            ],
          ),
        ),
        'POST /products/p1/images' => ok(
          productDto(
            images: <Map<String, Object?>>[
              _image('i2', 'f2'),
              _image('i3', 'f3'),
            ],
          ),
          status: 201,
        ),
        _ => ok(productDto()),
      };
    });
    final ProductDraft draft = ProductDraft(
      name: 'Zapatilla urbana',
      categoryId: 'cat1',
      salePrice: 250,
      costPrice: 140,
      images: <ProductImage>[
        const ProductImage(
          id: 'i2',
          path: 'https://files.test/f2.jpg',
          fileId: 'f2',
        ),
        ProductImage(id: 'local-c', path: localPhoto('c')),
      ],
      options: const <VariantOption>[
        VariantOption(name: 'Talla', values: <String>['40', '42']),
      ],
      variants: const <ProductVariant>[
        ProductVariant(
          id: 'v-40',
          optionValues: <String, String>{'Talla': '40'},
          stockQuantity: 4,
          imageId: 'local-c',
        ),
        ProductVariant(
          id: '42',
          optionValues: <String, String>{'Talla': '42'},
          stockQuantity: 0,
        ),
      ],
    );

    final Result<Product> result = await repository.updateProduct('p1', draft);

    expect(result, isA<Success<Product>>());
    expect(adapter.requests.map(_route), <String>[
      'GET /products/p1',
      'DELETE /products/p1/images/i1',
      'POST /products/p1/images',
      'PUT /products/p1/images/order',
      'PUT /products/p1',
    ]);
    expect(adapter.requests[3].data, <String, Object?>{
      'ids': <String>['i2', 'i3'],
    });
    final Map<String, Object?> body =
        adapter.requests.last.data as Map<String, Object?>;
    // The server matches variants by their values: no ids, no stock.
    expect(body['variants'], <Object?>[
      <String, Object?>{
        'optionValues': <String, String>{'Talla': '40'},
        'price': null,
        'imageFileId': 'f3',
      },
      <String, Object?>{
        'optionValues': <String, String>{'Talla': '42'},
        'price': null,
        'imageFileId': null,
      },
    ]);
  });

  test('suggests a SKU and sets the price of the active branch', () async {
    final (
      RemoteProductRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (String route, _) => route == 'GET /products/suggest-sku'
          ? ok(<String, Object?>{'sku': 'CAL-013'})
          : ok(productDto()),
    );

    expect((await repository.suggestSku('cat1')).valueOrNull, 'CAL-013');
    await repository.setBranchPrice('p1', price: 230);

    expect(adapter.requests.first.uri.queryParameters['categoryId'], 'cat1');
    expect(_route(adapter.requests[1]), 'PUT /branches/c1/prices');
    expect(adapter.requests[1].data, <String, Object?>{
      'items': <Object?>[
        <String, Object?>{'productId': 'p1', 'variantId': null, 'price': 230.0},
      ],
    });
    expect(_route(adapter.requests.last), 'GET /products/p1');
  });
}

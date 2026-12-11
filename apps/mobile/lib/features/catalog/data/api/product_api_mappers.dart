import '../../../../core/network/json.dart';
import '../../domain/entities/product.dart';
import '../../domain/entities/product_category.dart';
import '../../domain/entities/product_draft.dart';
import '../../domain/entities/product_image.dart';
import '../../domain/entities/product_variant.dart';
import '../../domain/entities/stock_level.dart';

/// JSON of the catalog API (`CategoryDto`, `ProductDto`) ↔ entities.
abstract final class ProductApiMappers {
  static ProductCategory category(Json json) => ProductCategory(
    id: json.str('id'),
    name: json.str('name'),
    sortOrder: json.integerOrNull('sortOrder') ?? 0,
    isArchived: json.flag('isArchived'),
    productCount: json.integerOrNull('productCount'),
  );

  static Product product(Json json) {
    final double salePrice = json.number('salePrice');
    final List<VariantOption> options = <VariantOption>[
      for (final Json option in json.list('options'))
        VariantOption(
          name: option.str('name'),
          values: option.strings('values'),
        ),
    ];
    return Product(
      id: json.str('id'),
      name: json.str('name'),
      category: category(json.obj('category')),
      salePrice: salePrice,
      basePrice: json.numberOrNull('basePrice'),
      // Without `product.view_cost` the server leaves it out.
      costPrice: json.numberOrNull('costPrice') ?? 0,
      images: <ProductImage>[
        for (final Json image in json.list('images'))
          ProductImage(
            id: image.str('id'),
            path: image.str('url'),
            fileId: image.strOrNull('fileId'),
          ),
      ],
      createdAt: json.date('createdAt'),
      stockQuantity: json.integerOrNull('stock') ?? 0,
      description: json.strOrNull('description') ?? '',
      options: options,
      // Simple products: the server hides the default variant.
      variants: <ProductVariant>[
        for (final Json variant in json.list('variants'))
          ProductVariant(
            id: variant.str('id'),
            optionValues: <String, String>{
              for (final MapEntry<String, Object?> entry
                  in variant.obj('optionValues').entries)
                entry.key: entry.value! as String,
            },
            stockQuantity: variant.integerOrNull('stock') ?? 0,
            imageId: variant.strOrNull('imageId'),
            sku: variant.strOrNull('sku'),
            barcode: variant.strOrNull('barcode'),
            price: _ownPrice(variant.numberOrNull('price'), salePrice),
            minStock: variant.integerOrNull('minStock'),
          ),
      ],
      sku: json.strOrNull('sku'),
      barcode: json.strOrNull('barcode'),
      showOnline: json.flag('showOnline'),
      isArchived: !json.flag('isActive'),
      stockByBranch: json['stockByBranch'] == null
          ? null
          : <BranchStock>[
              for (final Json branch in json.list('stockByBranch'))
                BranchStock(
                  branchId: branch.str('branchId'),
                  branchName: branch.str('branchName'),
                  stock: branch.integer('stock'),
                ),
            ],
      serverStockLevel: stockLevel(json.strOrNull('stockLevel')),
      minStock: json.integerOrNull('minStock'),
    );
  }

  /// The variant's price when it differs from the product's.
  static double? _ownPrice(double? price, double productPrice) =>
      price == null || price == productPrice ? null : price;

  static StockLevel? stockLevel(String? value) => switch (value) {
    'healthy' => StockLevel.healthy,
    'low' => StockLevel.low,
    'outOfStock' => StockLevel.outOfStock,
    _ => null,
  };

  /// Body of `POST /products` and `PUT /products/:id`. [fileIdOf] gives the
  /// uploaded file of each photo of the draft (variants point at photos).
  static Json draftBody(
    ProductDraft draft, {
    required String? Function(String imageId) fileIdOf,
    bool withStock = false,
  }) => <String, Object?>{
    'name': draft.name.trim(),
    'categoryId': draft.categoryId,
    'description': draft.description.trim(),
    'salePrice': draft.salePrice,
    'costPrice': draft.costPrice,
    'showOnline': draft.showOnline,
    'sku': ?_blankToNull(draft.sku),
    'barcode': ?_blankToNull(draft.barcode),
    if (withStock && !draft.hasVariants) 'stock': draft.stockQuantity,
    if (draft.hasVariants)
      'options': <Json>[
        for (final VariantOption option in draft.options)
          <String, Object?>{'name': option.name, 'values': option.values},
      ],
    if (draft.hasVariants)
      'variants': <Json>[
        for (final ProductVariant variant in draft.variants)
          <String, Object?>{
            'optionValues': variant.optionValues,
            'price': variant.price,
            'sku': ?_blankToNull(variant.sku),
            'barcode': ?_blankToNull(variant.barcode),
            'imageFileId': variant.imageId == null
                ? null
                : fileIdOf(variant.imageId!),
            if (withStock) 'stock': variant.stockQuantity,
          },
      ],
  };

  static String? _blankToNull(String? value) =>
      value == null || value.trim().isEmpty ? null : value.trim();
}

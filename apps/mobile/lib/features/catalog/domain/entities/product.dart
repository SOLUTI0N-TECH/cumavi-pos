import 'package:equatable/equatable.dart';

import 'product_category.dart';
import 'product_image.dart';
import 'product_variant.dart';
import 'stock_level.dart';

/// Stock of a product in one branch ("Otras sucursales").
final class BranchStock extends Equatable {
  const BranchStock({
    required this.branchId,
    required this.branchName,
    required this.stock,
  });

  final String branchId;
  final String branchName;
  final int stock;

  @override
  List<Object?> get props => <Object?>[branchId, branchName, stock];
}

/// A sellable item of the store.
///
/// A product either has its own stock or, when it varies (color, size...),
/// one stock per [ProductVariant]; its [stockQuantity] is then their sum.
final class Product extends Equatable {
  const Product({
    required this.id,
    required this.name,
    required this.category,
    required this.salePrice,
    required this.costPrice,
    required this.images,
    required this.createdAt,
    int stockQuantity = 0,
    this.description = '',
    this.options = const <VariantOption>[],
    this.variants = const <ProductVariant>[],
    this.sku,
    this.barcode,
    this.showOnline = true,
    this.isArchived = false,
    this.basePrice,
    this.stockByBranch,
    this.serverStockLevel,
    this.minStock,
  }) : _ownStock = stockQuantity;

  final String id;
  final String name;
  final ProductCategory category;

  /// Price in the active branch (its own price when it has one).
  final double salePrice;
  final double costPrice;

  /// Gallery; the first one is the main photo.
  final List<ProductImage> images;
  final DateTime createdAt;
  final String description;

  /// Ways the product varies (`Color`, `Talla`); empty for simple products.
  final List<VariantOption> options;
  final List<ProductVariant> variants;

  /// The seller's own code (`CAL-001`); variants may have theirs.
  final String? sku;

  /// Code on the label (EAN-13, UPC, Code 128…); variants may have theirs.
  final String? barcode;

  /// Listed in the online catalog (`products.show_online`).
  final bool showOnline;

  /// Archived products can't be sold and leave the lists.
  final bool isArchived;

  /// Price of the business before any branch price; `null` in the demo.
  final double? basePrice;

  /// Stock in every branch, only for users who may see it.
  final List<BranchStock>? stockByBranch;

  /// Level computed by the server with the business threshold.
  final StockLevel? serverStockLevel;

  /// Own minimum stock of a simple product in the active branch; `null`
  /// uses the business threshold. Variants carry theirs (INV-R10).
  final int? minStock;

  /// The active branch sells it at its own price.
  bool get hasBranchPrice => basePrice != null && basePrice != salePrice;

  /// Stock of a product without variants.
  final int _ownStock;

  bool get hasVariants => variants.isNotEmpty;

  int get stockQuantity => hasVariants
      ? variants.fold(
          0,
          (int total, ProductVariant variant) => total + variant.stockQuantity,
        )
      : _ownStock;

  /// Main photo.
  String get imagePath => images.isEmpty ? '' : images.first.path;

  /// Photo of [variant], falling back to the main one.
  String imagePathOf(ProductVariant? variant) =>
      imageById(variant?.imageId)?.path ?? imagePath;

  ProductImage? imageById(String? imageId) => imageId == null
      ? null
      : images.where((ProductImage image) => image.id == imageId).firstOrNull;

  /// Whether the product or any variant has a SKU or barcode.
  bool get hasCodes =>
      sku != null ||
      barcode != null ||
      variants.any((ProductVariant variant) => variant.hasCodes);

  ProductVariant? variantById(String variantId) => variants
      .where((ProductVariant variant) => variant.id == variantId)
      .firstOrNull;

  /// The product, or one of its variants, is at or below its own minimum.
  bool get isBelowOwnMinimum => hasVariants
      ? variants.any((ProductVariant variant) => variant.isBelowOwnMinimum)
      : minStock != null && _ownStock <= minStock!;

  StockLevel get stockLevel =>
      serverStockLevel ??
      switch (StockRules.levelFor(stockQuantity)) {
        StockLevel.healthy when isBelowOwnMinimum => StockLevel.low,
        final StockLevel level => level,
      };

  /// Same product with this own minimum (simple products).
  Product withMinStock(int? minStock) => Product(
    id: id,
    name: name,
    category: category,
    salePrice: salePrice,
    costPrice: costPrice,
    stockQuantity: _ownStock,
    images: images,
    createdAt: createdAt,
    description: description,
    options: options,
    variants: variants,
    sku: sku,
    barcode: barcode,
    showOnline: showOnline,
    isArchived: isArchived,
    basePrice: basePrice,
    stockByBranch: stockByBranch,
    minStock: minStock,
  );

  bool get isSellable => stockLevel.isSellable;

  /// Money earned per unit sold.
  double get unitProfit => salePrice - costPrice;

  /// Profit over the sale price, `0` when the price is not set yet.
  double get profitMargin => salePrice <= 0 ? 0 : unitProfit / salePrice;

  Product copyWith({
    String? name,
    ProductCategory? category,
    double? salePrice,
    double? costPrice,
    int? stockQuantity,
    List<ProductImage>? images,
    String? description,
    List<VariantOption>? options,
    List<ProductVariant>? variants,
    String? sku,
    String? barcode,
    bool? showOnline,
    bool? isArchived,
  }) {
    return Product(
      id: id,
      name: name ?? this.name,
      category: category ?? this.category,
      salePrice: salePrice ?? this.salePrice,
      costPrice: costPrice ?? this.costPrice,
      stockQuantity: stockQuantity ?? _ownStock,
      images: images ?? this.images,
      createdAt: createdAt,
      description: description ?? this.description,
      options: options ?? this.options,
      variants: variants ?? this.variants,
      sku: sku ?? this.sku,
      barcode: barcode ?? this.barcode,
      showOnline: showOnline ?? this.showOnline,
      isArchived: isArchived ?? this.isArchived,
      basePrice: basePrice,
      stockByBranch: stockByBranch,
      // Stock edited locally: the level is computed again.
      serverStockLevel: stockQuantity == null && variants == null
          ? serverStockLevel
          : null,
      minStock: minStock,
    );
  }

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    category,
    salePrice,
    costPrice,
    _ownStock,
    images,
    createdAt,
    description,
    options,
    variants,
    sku,
    barcode,
    showOnline,
    isArchived,
    basePrice,
    stockByBranch,
    serverStockLevel,
    minStock,
  ];
}

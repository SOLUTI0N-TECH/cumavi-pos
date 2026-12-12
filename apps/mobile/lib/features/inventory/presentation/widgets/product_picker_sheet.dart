import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/text_normalizer.dart';
import '../../../../core/widgets/app_bottom_sheet.dart';
import '../../../../core/widgets/app_image.dart';
import '../../../catalog/domain/entities/product.dart';
import '../../../catalog/domain/entities/product_variant.dart';
import '../../../catalog/domain/usecases/product_code_rules.dart';

/// A product and, when it varies, the variant picked.
typedef PickedProduct = ({Product product, ProductVariant? variant});

/// Searches the catalog (the server with the backend).
typedef ProductSearch = Future<List<Product>> Function(String query);

/// Picks a product (receive, transfer): search by name or code, then the
/// variant. With [search] the results come from it; otherwise [products]
/// are filtered here.
abstract final class ProductPickerSheet {
  static Future<PickedProduct?> show(
    BuildContext context, {
    List<Product> products = const <Product>[],
    ProductSearch? search,
  }) async {
    final Product? product = await AppBottomSheet.show<Product>(
      context: context,
      title: context.l10n.inventoryPickProductTitle,
      builder: (_) => _ProductSearch(products: products, search: search),
    );
    if (product == null || !context.mounted) return null;
    if (!product.hasVariants) return (product: product, variant: null);
    final ProductVariant? variant = await pickVariant(context, product);
    return variant == null ? null : (product: product, variant: variant);
  }

  /// Asks which variant of [product].
  static Future<ProductVariant?> pickVariant(
    BuildContext context,
    Product product,
  ) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<ProductVariant>(
      context: context,
      title: product.name,
      subtitle: l10n.inventoryPickVariantSubtitle,
      builder: (BuildContext sheetContext) => ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(sheetContext).height * 0.55,
        ),
        // The sheet paints its own background: the tiles' ripples need a
        // Material above it.
        child: Material(
          type: MaterialType.transparency,
          child: ListView(
            shrinkWrap: true,
            children: <Widget>[
              for (final ProductVariant variant in product.variants)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(variant.label, style: AppTextStyles.bodyStrong),
                  trailing: Text(
                    l10n.catalogStockBadgeUnits(variant.stockQuantity),
                    style: AppTextStyles.captionSmall,
                  ),
                  onTap: () => Navigator.of(sheetContext).pop(variant),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ProductSearch extends StatefulWidget {
  const _ProductSearch({required this.products, this.search});

  final List<Product> products;
  final ProductSearch? search;

  @override
  State<_ProductSearch> createState() => _ProductSearchState();
}

class _ProductSearchState extends State<_ProductSearch> {
  String _query = '';

  /// Results of [_ProductSearch.search] for the latest query.
  List<Product>? _found;
  Timer? _debounce;
  int _searchId = 0;

  @override
  void initState() {
    super.initState();
    if (widget.search != null) _runSearch('');
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  void _queryChanged(String value) {
    setState(() => _query = value);
    if (widget.search == null) return;
    _debounce?.cancel();
    _debounce = Timer(
      const Duration(milliseconds: 300),
      () => _runSearch(value),
    );
  }

  Future<void> _runSearch(String query) async {
    final int id = ++_searchId;
    final List<Product> results = await widget.search!(query);
    if (!mounted || id != _searchId) return;
    setState(() => _found = results);
  }

  List<Product> get _matches {
    if (widget.search != null) return _found ?? const <Product>[];
    final String text = TextNormalizer.normalize(_query);
    final String code = ProductCodeRules.normalize(_query);
    if (text.isEmpty) return widget.products;
    return widget.products
        .where(
          (Product product) =>
              TextNormalizer.normalize(product.name).contains(text) ||
              (product.sku?.contains(code) ?? false) ||
              (product.barcode?.contains(code) ?? false),
        )
        .toList();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final List<Product> matches = _matches;

    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          TextField(
            autofocus: true,
            onChanged: _queryChanged,
            decoration: InputDecoration(
              hintText: l10n.inventoryPickProductHint,
              prefixIcon: const Icon(Icons.search_rounded),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(context).height * 0.45,
            ),
            child: Material(
              type: MaterialType.transparency,
              child: ListView(
                shrinkWrap: true,
                children: <Widget>[
                  for (final Product product in matches)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: SizedBox.square(
                          dimension: 44,
                          child: AppImage(product.imagePath),
                        ),
                      ),
                      title: Text(
                        product.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.bodyStrong,
                      ),
                      subtitle: Text(
                        l10n.catalogStockBadgeUnits(product.stockQuantity),
                        style: AppTextStyles.captionSmall,
                      ),
                      trailing: product.hasVariants
                          ? const Icon(Icons.chevron_right_rounded)
                          : null,
                      onTap: () => Navigator.of(context).pop(product),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

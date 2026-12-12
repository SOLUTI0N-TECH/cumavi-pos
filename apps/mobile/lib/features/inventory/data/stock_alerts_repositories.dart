import '../../../core/domain/bolivian_phone_number.dart';
import '../../../core/error/exceptions.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../../auth/domain/repositories/session_repository.dart';
import '../../catalog/data/datasources/in_memory_product_data_source.dart';
import '../../catalog/domain/entities/product.dart';
import '../../catalog/domain/entities/product_variant.dart';
import '../../catalog/domain/entities/stock_level.dart';
import '../../purchases/data/purchase_order_repositories.dart';
import '../../purchases/domain/purchase_orders.dart';
import '../domain/stock_alerts.dart';

/// [StockAlertsRepository] against `/v1/stock/reorder` and `/v1/stock/min`,
/// in the active branch.
final class RemoteStockAlertsRepository implements StockAlertsRepository {
  RemoteStockAlertsRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  @override
  Future<Result<ReorderList>> getReorderList() => guardApi(() async {
    final Json data = await _client.get('/stock/reorder') as Json;
    return ReorderList(
      threshold: data.integer('threshold'),
      groups: <ReorderGroup>[
        for (final Json group in data.list('groups'))
          ReorderGroup(
            supplier: switch (group['supplier']) {
              final Json supplier => _supplier(supplier),
              _ => null,
            },
            items: <ReorderItem>[
              for (final Json item in group.list('items')) _item(item),
            ],
          ),
      ],
    );
  });

  @override
  Future<Result<void>> setMinStock(List<MinStockChange> changes) =>
      guardApi(() async {
        await _client.patch(
          '/stock/min',
          body: <String, Object?>{
            'items': <Json>[
              for (final MinStockChange change in changes)
                <String, Object?>{
                  'productId': change.productId,
                  'variantId': ?change.variantId,
                  'minStock': change.minStock,
                },
            ],
          },
        );
      });

  static PurchaseSupplierRef _supplier(Json json) {
    final String? phone = json.strOrNull('phone');
    return PurchaseSupplierRef(
      id: json.str('id'),
      name: json.str('name'),
      phone: phone == null ? null : BolivianPhoneNumber.normalize(phone),
    );
  }

  /// The server sends the default variant of a simple product without a
  /// label: the app keeps it as the product itself.
  static ReorderItem _item(Json json) {
    final String? label = json.strOrNull('variantLabel');
    final bool simple = label == null || label.isEmpty;
    return ReorderItem(
      productId: json.str('productId'),
      variantId: simple ? null : json.str('variantId'),
      productName: json.str('productName'),
      variantLabel: simple ? null : label,
      sku: json.strOrNull('sku'),
      quantity: json.integer('quantity'),
      minStock: json.integer('minStock'),
      minFromBusiness: json.strOrNull('minSource') == 'business',
      incoming: json.integerOrNull('incoming') ?? 0,
      suggestedQuantity: json.integer('suggestedQuantity'),
      lastUnitCost: json.numberOrNull('lastUnitCost'),
      lastPurchasedAt: json.dateOrNull('lastPurchasedAt'),
    );
  }
}

/// Demo reorder list over the demo catalog (one stock) and the demo
/// purchase orders, with the backend's rules: an own minimum or the
/// business threshold, what is coming, and up to twice the minimum.
final class InMemoryStockAlertsRepository implements StockAlertsRepository {
  InMemoryStockAlertsRepository({
    required InMemoryProductDataSource products,
    required SessionRepository session,
    InMemoryPurchaseOrderRepository? purchases,
    Duration? latency,
  }) : _products = products,
       _session = session,
       _purchases = purchases,
       _latency = latency ?? const Duration(milliseconds: 240);

  final InMemoryProductDataSource _products;
  final SessionRepository _session;
  final InMemoryPurchaseOrderRepository? _purchases;
  final Duration _latency;

  /// The demo's branch when there is no session.
  static const String _demoBranchId = 'branch-1';

  @override
  Future<Result<ReorderList>> getReorderList() => guardApi(() async {
    await Future<void>.delayed(_latency);
    final int threshold = StockRules.lowStockThreshold;
    final Map<String, PurchaseHint> hints =
        _purchases?.purchaseHints(_session.activeBranch?.id ?? _demoBranchId) ??
        const <String, PurchaseHint>{};

    ReorderItem? itemOf(
      Product product,
      int quantity,
      int? ownMin, {
      ProductVariant? variant,
    }) {
      final int min = ownMin ?? threshold;
      if (quantity > min) return null;
      final PurchaseHint? hint = hints['${product.id}:${variant?.id ?? ''}'];
      final int incoming = hint?.incoming ?? 0;
      return ReorderItem(
        productId: product.id,
        variantId: variant?.id,
        productName: product.name,
        variantLabel: variant?.label,
        sku: variant?.sku ?? product.sku,
        quantity: quantity,
        minStock: min,
        minFromBusiness: ownMin == null,
        incoming: incoming,
        suggestedQuantity: _suggested(quantity, min, incoming),
        lastUnitCost: hint?.unitCost,
        lastPurchasedAt: hint?.purchasedAt,
      );
    }

    final Map<String?, List<ReorderItem>> bySupplier =
        <String?, List<ReorderItem>>{};
    final Map<String, PurchaseSupplierRef> suppliers =
        <String, PurchaseSupplierRef>{};
    for (final Product product in await _products.fetchProducts()) {
      if (product.isArchived) continue;
      final List<(ReorderItem?, ProductVariant?)> found = product.hasVariants
          ? <(ReorderItem?, ProductVariant?)>[
              for (final ProductVariant variant in product.variants)
                (
                  itemOf(
                    product,
                    variant.stockQuantity,
                    variant.minStock,
                    variant: variant,
                  ),
                  variant,
                ),
            ]
          : <(ReorderItem?, ProductVariant?)>[
              (itemOf(product, product.stockQuantity, product.minStock), null),
            ];
      for (final (ReorderItem? item, ProductVariant? variant) in found) {
        if (item == null) continue;
        final PurchaseSupplierRef? supplier =
            hints['${product.id}:${variant?.id ?? ''}']?.supplier;
        if (supplier != null) suppliers[supplier.id] = supplier;
        (bySupplier[supplier?.id] ??= <ReorderItem>[]).add(item);
      }
    }

    final List<ReorderGroup> groups =
        <ReorderGroup>[
          for (final MapEntry<String?, List<ReorderItem>> entry
              in bySupplier.entries)
            ReorderGroup(
              supplier: entry.key == null ? null : suppliers[entry.key],
              items: entry.value..sort(_byUrgency),
            ),
        ]..sort((ReorderGroup a, ReorderGroup b) {
          final PurchaseSupplierRef? sa = a.supplier;
          final PurchaseSupplierRef? sb = b.supplier;
          if (sa == null) return sb == null ? 0 : 1;
          if (sb == null) return -1;
          return sa.name.toLowerCase().compareTo(sb.name.toLowerCase());
        });
    return ReorderList(threshold: threshold, groups: groups);
  });

  @override
  Future<Result<void>> setMinStock(List<MinStockChange> changes) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        for (final MinStockChange change in changes) {
          final Product product = (await _products.fetchProducts()).firstWhere(
            (Product p) => p.id == change.productId,
            orElse: () =>
                throw const DataSourceException(FailureCode.productNotFound),
          );
          if (product.hasVariants && change.variantId == null) {
            throw DataSourceException(
              FailureCode.variantNotFound,
              detail: product.name,
            );
          }
          await _products.setMinStock(
            change.productId,
            minStock: change.minStock,
            variantId: change.variantId,
          );
        }
      });

  /// Out of stock first, then the furthest below its minimum.
  static int _byUrgency(ReorderItem a, ReorderItem b) {
    if (a.isOut != b.isOut) return a.isOut ? -1 : 1;
    final double ra = a.minStock == 0 ? 0 : a.quantity / a.minStock;
    final double rb = b.minStock == 0 ? 0 : b.quantity / b.minStock;
    return ra.compareTo(rb);
  }

  /// Same as the backend's `suggestedQuantity` (`stock-rules.ts`).
  static int _suggested(int quantity, int min, int incoming) {
    final int value = 2 * min - quantity - incoming;
    return value < 1 ? 1 : value;
  }
}

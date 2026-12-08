import 'package:intl/intl.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/network/json.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/cart.dart';
import '../../domain/entities/cart_line.dart';
import '../../domain/entities/daily_sales_summary.dart';
import '../../domain/entities/receipt.dart';
import '../../domain/entities/sale.dart';
import '../../domain/entities/sale_draft.dart';
import '../../domain/entities/sale_payment.dart';
import '../../domain/entities/sale_query.dart';
import '../../domain/entities/sale_quote.dart';
import '../../domain/entities/sale_return.dart';
import '../../domain/repositories/sales_repository.dart';
import 'sales_api_mappers.dart';

/// [SalesRepository] against `/v1/sales`, in the active branch. The server
/// prices, numbers, prorates and moves the stock; without `sale.view_all`
/// it only shows one's own sales.
final class RemoteSalesRepository implements SalesRepository {
  RemoteSalesRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  /// Sales per history page.
  static const int pageSize = 50;

  static Json _line(CartLine line) => <String, Object?>{
    'productId': line.product.id,
    // Simple products sell their default variant.
    'variantId': ?(line.product.hasVariants ? line.variant?.id : null),
    'quantity': line.quantity,
  };

  @override
  Future<Result<SaleQuote>> quote(Cart cart) => guardApi(() async {
    final Json data = await _client.post(
      '/sales/quote',
      body: <String, Object?>{
        if (cart.discount > 0) 'discount': cart.discount,
        'lines': <Json>[for (final CartLine line in cart.lines) _line(line)],
      },
    ) as Json;
    return SaleQuote(
      subtotal: data.number('subtotal'),
      discount: data.numberOrNull('discount') ?? 0,
      total: data.number('total'),
      lines: <QuotedLine>[
        for (final Json line in data.list('lines'))
          QuotedLine(
            productId: line.str('productId'),
            variantId: line.strOrNull('variantId'),
            unitPrice: line.number('unitPrice'),
            stock: line.integerOrNull('stock'),
          ),
      ],
    );
  });

  @override
  Future<Result<Sale>> registerSale(SaleDraft draft) => guardApi(() async {
    final String id = ApiClient.newId();
    final Json data = await _client.post(
      '/sales',
      body: <String, Object?>{
        'id': id,
        'cashSessionId': draft.cashSessionId,
        'customerId': ?draft.customer?.id,
        'soldAt': (draft.soldAt ?? DateTime.now()).toUtc().toIso8601String(),
        if (draft.cart.discount > 0) 'discount': draft.cart.discount,
        'lines': <Json>[
          for (final CartLine line in draft.cart.lines)
            <String, Object?>{
              ..._line(line),
              // The price seen: if it moved, `priceChanged`.
              'expectedUnitPrice': line.unitPrice,
            },
        ],
        'payments': <Json>[
          for (final SalePayment payment in draft.payments)
            <String, Object?>{
              'paymentMethodId': payment.method.id,
              'amount': payment.amount,
              'tendered': ?payment.tendered,
              'reference': ?payment.reference,
            },
        ],
      },
      idempotencyKey: id,
    ) as Json;
    return SalesApiMappers.sale(data);
  });

  @override
  Future<Result<Sale>> getSaleById(String id) => guardApi(
    () async => SalesApiMappers.sale(await _client.get('/sales/$id') as Json),
  );

  @override
  Future<Result<List<Sale>>> getSales(SaleQuery query) =>
      guardApi(() async => (await _page(query, null)).items);

  @override
  Future<Result<SalePage>> getSalePage(SaleQuery query, {String? cursor}) =>
      guardApi(() => _page(query, cursor));

  Future<SalePage> _page(SaleQuery query, String? cursor) async {
    final PaymentMethod? method = query.paymentMethod;
    final Json data = await _client.get(
      '/sales',
      query: <String, Object?>{
        'from': query.from?.toUtc().toIso8601String(),
        'to': query.to?.toUtc().toIso8601String(),
        'paymentMethodId': method?.id,
        'number': query.number,
        'cursor': cursor,
        'limit': pageSize,
      },
    ) as Json;
    return SalePage(
      items: <Sale>[
        for (final Json item in data.list('items')) SalesApiMappers.sale(item),
      ],
      nextCursor: data.strOrNull('nextCursor'),
    );
  }

  @override
  Future<Result<Sale>> cancelSale(String saleId, {required String reason}) =>
      guardApi(() async {
        final Json data = await _client.post(
          '/sales/$saleId/cancel',
          body: <String, Object?>{'reason': reason},
          idempotencyKey: ApiClient.newId(),
        ) as Json;
        return SalesApiMappers.sale(data);
      });

  @override
  Future<Result<SaleReturn>> registerReturn(SaleReturnDraft draft) =>
      guardApi(() async {
        final String id = ApiClient.newId();
        final Json data = await _client.post(
          '/sales/${draft.saleId}/returns',
          body: <String, Object?>{
            'id': id,
            'cashSessionId': draft.cashSessionId,
            'refundPaymentMethodId': draft.refundMethod.id,
            'reason': draft.reason,
            'lines': <Json>[
              for (final SaleReturnLine line in draft.lines)
                <String, Object?>{
                  'saleLineId': line.saleLineId,
                  'quantity': line.quantity,
                  'restock': line.restock,
                },
            ],
          },
          idempotencyKey: id,
        ) as Json;
        // The server answers `{return, sale}`; the amounts are its own.
        return SalesApiMappers.refund(data.obj('return'));
      });

  @override
  Future<Result<ReceiptBranch?>> getReceiptBranch(String saleId) =>
      guardApi(() async {
        final Json data = await _client.get('/sales/$saleId/receipt') as Json;
        final Json? branch = data.objOrNull('branch');
        return branch == null
            ? null
            : ReceiptBranch(
                name: branch.str('name'),
                address: branch.strOrNull('address'),
                phone: branch.strOrNull('phone'),
              );
      });

  @override
  Future<Result<DailySalesSummary>> getDailySummary(DateTime date) => guardApi(
    () async {
      final Json data = await _client.get(
        '/sales/summary',
        query: <String, Object?>{'date': DateFormat('yyyy-MM-dd').format(date)},
      ) as Json;
      return SalesApiMappers.summary(data, date: date);
    },
  );

  @override
  Future<Result<DailySalesSummary>> getSummarySince(DateTime moment) =>
      guardApi(() async {
        final Json data = await _client.get(
          '/sales/summary',
          query: <String, Object?>{'since': moment.toUtc().toIso8601String()},
        ) as Json;
        return SalesApiMappers.summary(data, date: moment);
      });
}

import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_category.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_image.dart';
import 'package:cumavi_pos_mobile/features/sales/data/api/remote_sales_repository.dart';
import 'package:cumavi_pos_mobile/features/sales/data/api/sales_api_mappers.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/cart.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/daily_sales_summary.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/receipt.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_draft.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_payment.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_query.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_quote.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_return.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/usecases/get_sales.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../../helpers/fake_api.dart';

const PaymentMethod _cash = PaymentMethod(
  id: 'm-cash',
  name: 'Efectivo',
  type: PaymentMethodType.cash,
);
const PaymentMethod _qr = PaymentMethod(
  id: 'm-qr',
  name: 'QR',
  type: PaymentMethodType.qr,
  requiresReference: true,
);

final Product _cap = Product(
  id: 'p-cap',
  name: 'Gorra',
  category: const ProductCategory(id: 'c', name: 'Accesorios'),
  salePrice: 84,
  costPrice: 40,
  stockQuantity: 9,
  images: const <ProductImage>[],
  createdAt: DateTime(2026),
);

Map<String, Object?> methodRef(PaymentMethod m) => <String, Object?>{
  'id': m.id,
  'name': m.name,
  'type': m.type.name,
  'isCash': m.isCash,
};

/// A `SaleDto` like the backend's: two caps paid in cash and QR, one
/// returned.
Map<String, Object?> saleDto() => <String, Object?>{
  'id': 's1',
  'number': 19,
  'displayNumber': '#0019',
  'branchId': 'c1',
  'cashRegisterId': 'r1',
  'cashSessionId': 'cs1',
  'channel': 'pos',
  'status': 'partiallyReturned',
  'soldAt': '2026-10-16T15:20:00.000Z',
  'createdAt': '2026-10-16T15:20:01.000Z',
  'cashier': <String, Object?>{'id': 'u1', 'name': 'Ana Choque'},
  'orderId': null,
  'itemCount': 2,
  'subtotal': 168,
  'discount': 0,
  'deliveryFee': 0,
  'total': 168,
  'amountReceived': 188,
  'change': 20,
  'refundedTotal': 84,
  'note': null,
  'lines': <Object?>[
    <String, Object?>{
      'id': 'sl1',
      'position': 0,
      'productId': 'p-cap',
      'variantId': null,
      'productName': 'Gorra',
      'variantLabel': null,
      'unitPrice': 84,
      'quantity': 2,
      'lineSubtotal': 168,
      'discountAmount': 0,
      'lineTotal': 168,
      'returnedQuantity': 1,
      'returnableQuantity': 1,
    },
  ],
  'payments': <Object?>[
    <String, Object?>{
      'id': 'pay1',
      'method': methodRef(_cash),
      'amount': 100,
      'tendered': 120,
      'change': 20,
      'reference': null,
    },
    <String, Object?>{
      'id': 'pay2',
      'method': methodRef(_qr),
      'amount': 68,
      'tendered': null,
      'change': null,
      'reference': 'QR-8812',
    },
  ],
  'cancellation': null,
  'returns': <Object?>[returnDto()],
};

Map<String, Object?> returnDto() => <String, Object?>{
  'id': 'r1',
  'number': 1,
  'displayNumber': 'D-0001',
  'saleId': 's1',
  'cashSessionId': 'cs1',
  'refundMethod': methodRef(_cash),
  'amount': 84,
  'units': 1,
  'reason': 'Talla',
  'user': <String, Object?>{'id': 'u1', 'name': 'Ana Choque'},
  'createdAt': '2026-10-16T16:00:00.000Z',
  'lines': <Object?>[
    <String, Object?>{
      'saleLineId': 'sl1',
      'productId': 'p-cap',
      'variantId': null,
      'productName': 'Gorra',
      'variantLabel': null,
      'quantity': 1,
      'amount': 84,
      'restock': true,
    },
  ],
};

String _route(RequestOptions request) =>
    '${request.method} ${request.uri.path.replaceFirst('/v1', '')}';

void main() {
  Future<(RemoteSalesRepository, FakeAdapter)> repositoryWith(
    ResponseBody Function(String route) answer,
  ) async {
    final FakeAdapter adapter = FakeAdapter(
      (RequestOptions request) => answer(_route(request)),
    );
    return (RemoteSalesRepository(client: await fakeClient(adapter)), adapter);
  }

  test('a sale goes with the prices seen, its payments and session', () async {
    final (RemoteSalesRepository repository, FakeAdapter adapter) =
        await repositoryWith((_) => ok(saleDto(), status: 201));

    final Sale sale = (await repository.registerSale(
      SaleDraft(
        cart: const Cart.empty().addProduct(_cap, quantity: 2),
        payments: const <SalePayment>[
          SalePayment(method: _cash, amount: 100, tendered: 120),
          SalePayment(method: _qr, amount: 68, reference: 'QR-8812'),
        ],
        cashSessionId: 'cs1',
        soldAt: DateTime.utc(2026, 10, 16, 15, 20),
      ),
    )).valueOrNull!;

    final RequestOptions request = adapter.requests.single;
    final Map<String, Object?> body = request.data as Map<String, Object?>;
    expect(_route(request), 'POST /sales');
    expect(request.headers['Idempotency-Key'], body['id']);
    expect(body['cashSessionId'], 'cs1');
    expect(body['soldAt'], '2026-10-16T15:20:00.000Z');
    expect(body['lines'], <Object?>[
      <String, Object?>{
        'productId': 'p-cap',
        'quantity': 2,
        'expectedUnitPrice': 84.0,
      },
    ]);
    expect(body['payments'], <Object?>[
      <String, Object?>{
        'paymentMethodId': 'm-cash',
        'amount': 100.0,
        'tendered': 120.0,
      },
      <String, Object?>{
        'paymentMethodId': 'm-qr',
        'amount': 68.0,
        'reference': 'QR-8812',
      },
    ]);

    expect(sale.formattedNumber, '#0019');
    expect(sale.status, SaleStatus.partiallyReturned);
    expect(sale.cashierName, 'Ana Choque');
    expect(sale.isSplit, isTrue);
    expect(sale.change, 20);
    expect(sale.lines.single.id, 'sl1');
    expect(sale.returnableQuantity(0), 1);
    expect(sale.lineNetTotal(0), 168);
    expect(sale.returns.single.lines.single.saleLineId, 'sl1');
    expect(sale.returns.single.formattedNumber, 'D-0001');
  });

  test('priceChanged brings the current prices', () async {
    final (RemoteSalesRepository repository, _) = await repositoryWith(
      (_) => json(409, <String, Object?>{
        'ok': false,
        'statusCode': 409,
        'code': 'priceChanged',
        'message': 'Prices changed',
        'details': <String, Object?>{
          'lines': <Object?>[
            <String, Object?>{
              'productId': 'p-cap',
              'variantId': null,
              'expected': 84,
              'current': 90,
            },
          ],
        },
      }),
    );

    final Result<Sale> result = await repository.registerSale(
      SaleDraft(
        cart: const Cart.empty().addProduct(_cap),
        payments: const <SalePayment>[SalePayment(method: _cash, amount: 84)],
      ),
    );

    final Failure failure = result.failureOrNull!;
    expect(failure.code, FailureCode.priceChanged);
    expect(SaleQuote.pricesFromDetails(failure.details), <String, double>{
      'p-cap': 90,
    });
  });

  test('insufficientStock names the product that ran out', () async {
    final (RemoteSalesRepository repository, _) = await repositoryWith(
      (_) => json(409, <String, Object?>{
        'ok': false,
        'statusCode': 409,
        'code': 'insufficientStock',
        'message': 'No stock',
        'details': <String, Object?>{
          'lines': <Object?>[
            <String, Object?>{
              'productName': 'Polera básica',
              'variantLabel': 'Negra · M',
              'available': 1,
              'requested': 3,
            },
          ],
        },
      }),
    );

    final Result<Sale> result = await repository.registerSale(
      SaleDraft(
        cart: const Cart.empty().addProduct(_cap),
        payments: const <SalePayment>[SalePayment(method: _cash, amount: 84)],
      ),
    );

    expect(result.failureOrNull?.detail, 'Polera básica · Negra · M');
  });

  test('the quote prices the cart without saving it', () async {
    final (
      RemoteSalesRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (_) => ok(<String, Object?>{
        'subtotal': 180,
        'discount': 0,
        'total': 180,
        'lines': <Object?>[
          <String, Object?>{
            'productId': 'p-cap',
            'variantId': null,
            'unitPrice': 90,
            'quantity': 2,
            'lineTotal': 180,
            'discountAmount': 0,
            'stock': 7,
          },
        ],
      }),
    );
    final Cart cart = const Cart.empty().addProduct(_cap, quantity: 2);

    final SaleQuote quote = (await repository.quote(cart)).valueOrNull!;
    final (Cart repriced, int changed) = cart.withPrices(quote.prices);

    expect(_route(adapter.requests.single), 'POST /sales/quote');
    expect(changed, 1);
    expect(repriced.total, 180);
  });

  test('the history pages by cursor with its filters', () async {
    final (
      RemoteSalesRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (_) => ok(<String, Object?>{
        'items': <Object?>[saleDto()],
        'nextCursor': 'next',
      }),
    );

    final SalePage page = (await repository.getSalePage(
      SaleQuery(
        from: DateTime.utc(2026, 10, 16),
        to: DateTime.utc(2026, 10, 17),
        paymentMethod: _qr,
      ),
      cursor: 'abc',
    )).valueOrNull!;

    expect(page.items.single.id, 's1');
    expect(page.hasMore, isTrue);
    expect(adapter.requests.single.uri.queryParameters, <String, String>{
      'from': '2026-10-16T00:00:00.000Z',
      'to': '2026-10-17T00:00:00.000Z',
      'paymentMethodId': 'm-qr',
      'cursor': 'abc',
      'limit': '50',
    });
  });

  test('the day summary comes from the server, by date or since', () async {
    final (
      RemoteSalesRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (_) => ok(<String, Object?>{
        'date': '2026-10-16',
        'saleCount': 3,
        'soldUnits': 5,
        'total': 400,
        'cashTotal': 250,
        'totalsByMethod': <Object?>[
          <String, Object?>{...methodRef(_cash), 'amount': 250},
          <String, Object?>{...methodRef(_qr), 'amount': 150},
        ],
        'refundCount': 1,
        'refundTotal': 30,
        'refundsByMethod': <Object?>[
          <String, Object?>{...methodRef(_cash), 'amount': 30},
        ],
      }),
    );

    final DailySalesSummary day = (await repository.getDailySummary(
      DateTime(2026, 10, 16, 10),
    )).valueOrNull!;
    await repository.getSummarySince(DateTime.utc(2026, 10, 16, 12, 30));

    expect(day.saleCount, 3);
    expect(day.cashTotal, 250);
    expect(day.total, 400);
    expect(day.refundTotal, 30);
    expect(adapter.requests.first.uri.queryParameters, <String, String>{
      'date': '2026-10-16',
    });
    expect(adapter.requests.last.uri.queryParameters, <String, String>{
      'since': '2026-10-16T12:30:00.000Z',
    });
  });

  test('cancelling and returning go by id, the return by line', () async {
    final (
      RemoteSalesRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (String route) => route.endsWith('/returns')
          ? ok(<String, Object?>{
              'return': returnDto(),
              'sale': saleDto(),
            }, status: 201)
          : ok(saleDto()),
    );

    await repository.cancelSale('s1', reason: 'Se cobró dos veces');
    final SaleReturn saved = (await repository.registerReturn(
      const SaleReturnDraft(
        saleId: 's1',
        cashSessionId: 'cs1',
        refundMethod: _cash,
        reason: 'Talla',
        lines: <SaleReturnLine>[
          SaleReturnLine(
            saleLineId: 'sl1',
            productId: 'p-cap',
            productName: 'Gorra',
            quantity: 1,
            amount: 84,
            restock: false,
          ),
        ],
      ),
    )).valueOrNull!;

    expect(adapter.requests.map(_route), <String>[
      'POST /sales/s1/cancel',
      'POST /sales/s1/returns',
    ]);
    expect(adapter.requests.first.data, <String, Object?>{
      'reason': 'Se cobró dos veces',
    });
    final Map<String, Object?> body =
        adapter.requests.last.data as Map<String, Object?>;
    expect(body['cashSessionId'], 'cs1');
    expect(body['refundPaymentMethodId'], 'm-cash');
    expect(body['lines'], <Object?>[
      <String, Object?>{'saleLineId': 'sl1', 'quantity': 1, 'restock': false},
    ]);
    expect(saved.amount, 84);
  });

  test('the receipt brings the branch the sale was made in', () async {
    final (
      RemoteSalesRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (_) => ok(<String, Object?>{
        'business': <String, Object?>{'name': 'Illimani Store'},
        'branch': <String, Object?>{
          'name': 'Sopocachi',
          'address': 'Av. 20 de Octubre 2045',
          'phone': null,
        },
        'sale': saleDto(),
      }),
    );

    final Receipt prepared = await PrepareReceipt(repository)(
      Receipt(sale: SalesApiMappers.sale(saleDto())),
    );

    expect(_route(adapter.requests.single), 'GET /sales/s1/receipt');
    expect(
      prepared.branch,
      const ReceiptBranch(name: 'Sopocachi', address: 'Av. 20 de Octubre 2045'),
    );
  });
}

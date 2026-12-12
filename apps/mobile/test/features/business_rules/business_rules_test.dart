import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/business_rules/data/business_rules_repositories.dart';
import 'package:cumavi_pos_mobile/features/business_rules/domain/business_rules.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_session.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/repositories/cash_register_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_category.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_image.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/stock_level.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/cart.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_draft.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_line.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_payment.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/repositories/sales_repository.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/usecases/cancel_and_return.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/usecases/register_sale.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

final class _NoDrawer extends Fake implements CashRegisterRepository {
  @override
  Future<Result<CashSession?>> getCurrentSession() async =>
      const Success<CashSession?>(null);
}

final class _Sales extends Fake implements SalesRepository {
  SaleDraft? draft;

  @override
  Future<Result<Sale>> registerSale(SaleDraft draft) async {
    this.draft = draft;
    return Success<Sale>(
      Sale(
        id: 's',
        number: 1,
        createdAt: DateTime(2026),
        lines: const <SaleLine>[],
        discount: 0,
        payments: draft.payments,
        cashierName: 'Carla',
      ),
    );
  }
}

Sale saleAt(DateTime at, {String? cashSessionId}) => Sale(
  id: 's',
  number: 1,
  createdAt: at,
  lines: const <SaleLine>[
    SaleLine(
      id: 'l',
      productId: 'p',
      productName: 'P',
      unitPrice: 10,
      quantity: 1,
    ),
  ],
  discount: 0,
  payments: const <SalePayment>[
    SalePayment(method: DemoPaymentMethods.cash, amount: 10),
  ],
  cashierName: 'Carla',
  cashSessionId: cashSessionId,
);

void main() {
  tearDown(BusinessRules.defaults.apply);

  test('saving checks the ranges like the backend', () async {
    final SaveBusinessRules save = SaveBusinessRules(
      InMemoryBusinessRulesRepository(latency: Duration.zero),
    );

    expect(
      (await save(const BusinessRules(returnWindowDays: 400)))
          .failureOrNull
          ?.code,
      FailureCode.invalidSettingValue,
    );
    expect(
      (await save(const BusinessRules(lowStockThreshold: -1)))
          .failureOrNull
          ?.code,
      FailureCode.invalidSettingValue,
    );
    expect(
      (await save(const BusinessRules(returnWindowDays: 7)))
          .valueOrNull
          ?.returnWindowDays,
      7,
    );
  });

  test('the low stock threshold is the business one', () async {
    final Product shirt = Product(
      id: 'p',
      name: 'Polera',
      category: const ProductCategory(id: 'c', name: 'Ropa'),
      salePrice: 75,
      costPrice: 40,
      stockQuantity: 8,
      images: const <ProductImage>[],
      createdAt: DateTime(2026),
    );
    expect(shirt.stockLevel, StockLevel.healthy);

    await InMemoryBusinessRulesRepository(latency: Duration.zero)
        .save(const BusinessRules(lowStockThreshold: 10));

    expect(StockRules.levelFor(10), StockLevel.low);
    expect(shirt.stockLevel, StockLevel.low);
  });

  test('the return window is the business one', () {
    final DateTime soldAt = DateTime(2026, 10, 1, 15);

    expect(
      SaleCorrectionRules.returnBlocker(
        saleAt(soldAt),
        DateTime(2026, 10, 1, 20),
        windowDays: 0,
      ),
      isNull,
    );
    expect(
      SaleCorrectionRules.returnBlocker(
        saleAt(soldAt),
        DateTime(2026, 10, 2, 9),
        windowDays: 0,
      )?.code,
      FailureCode.returnWindowClosed,
    );
    expect(
      SaleCorrectionRules.returnBlocker(
        saleAt(soldAt),
        DateTime(2026, 10, 8, 23),
        windowDays: 7,
      ),
      isNull,
    );
  });

  test('without a drawer it sells only when the business allows it', () async {
    final Product cap = Product(
      id: 'p',
      name: 'Gorra',
      category: const ProductCategory(id: 'c', name: 'Accesorios'),
      salePrice: 65,
      costPrice: 30,
      stockQuantity: 3,
      images: const <ProductImage>[],
      createdAt: DateTime(2026),
    );
    final SaleDraft draft = SaleDraft(
      cart: const Cart.empty().addProduct(cap),
      payments: const <SalePayment>[
        SalePayment(method: DemoPaymentMethods.cash, amount: 65),
      ],
    );
    bool allowed = false;
    final _Sales sales = _Sales();
    final RegisterSale register = RegisterSale(
      salesRepository: sales,
      cashRegisterRepository: _NoDrawer(),
      allowSaleWithoutSession: () => allowed,
    );

    expect(
      (await register(draft)).failureOrNull?.code,
      FailureCode.cashSessionRequired,
    );
    allowed = true;
    expect(await register(draft), isA<Success<Sale>>());
    expect(sales.draft?.cashSessionId, isNull);
  });

  test('a sale without a drawer is cancelled only the same day', () {
    final DateTime soldAt = DateTime(2026, 10, 1, 10);

    expect(
      SaleCorrectionRules.cancelBlocker(
        saleAt(soldAt),
        null,
        now: DateTime(2026, 10, 1, 21),
      ),
      isNull,
    );
    expect(
      SaleCorrectionRules.cancelBlocker(
        saleAt(soldAt),
        null,
        now: DateTime(2026, 10, 2, 8),
      )?.code,
      FailureCode.saleCancelWindowClosed,
    );
  });

  test('against the API: reads and saves /business/settings', () async {
    final FakeAdapter adapter = FakeAdapter(
      (RequestOptions request) => ok(<String, Object?>{
        'costUpdateMode': 'average',
        'returnWindowDays': 15,
        'lowStockThreshold': 3,
        'allowSaleWithoutSession': true,
      }),
    );
    final RemoteBusinessRulesRepository repository =
        RemoteBusinessRulesRepository(client: await fakeClient(adapter));

    final BusinessRules loaded = (await repository.load()).valueOrNull!;
    await repository.save(loaded.copyWith(returnWindowDays: 15));

    expect(loaded.costUpdateMode, CostUpdateMode.average);
    expect(loaded.allowSaleWithoutSession, isTrue);
    expect(repository.current, loaded);
    expect(StockRules.lowStockThreshold, 3);
    expect(adapter.requests.map((RequestOptions r) => r.method), <String>[
      'GET',
      'PATCH',
    ]);
    expect(adapter.requests.last.uri.path, '/v1/business/settings');
    expect(adapter.requests.last.data, <String, Object?>{
      'costUpdateMode': 'average',
      'returnWindowDays': 15,
      'lowStockThreshold': 3,
      'allowSaleWithoutSession': true,
    });
  });
}

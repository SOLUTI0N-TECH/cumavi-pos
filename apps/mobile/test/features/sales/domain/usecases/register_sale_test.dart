import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_session.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/repositories/cash_register_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_category.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_image.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_variant.dart';
import 'package:cumavi_pos_mobile/features/inventory/domain/entities/stock_movement.dart';
import 'package:cumavi_pos_mobile/features/sales/data/datasources/in_memory_sales_data_source.dart';
import 'package:cumavi_pos_mobile/features/sales/data/repositories/sales_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/cart.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_draft.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_payment.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_query.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/repositories/sales_repository.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/usecases/payment_rules.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/usecases/register_sale.dart';
import 'package:flutter_test/flutter_test.dart';

final Product _product = Product(
  id: 'p-1',
  name: 'Billetera de cuero',
  category: const ProductCategory(id: 'accessories', name: 'Accesorios'),
  salePrice: 450,
  costPrice: 290,
  stockQuantity: 5,
  images: const <ProductImage>[
    ProductImage(id: 'img-1', path: 'assets/images/products/wallet.jpg'),
  ],
  createdAt: DateTime(2026, 9, 2),
);

/// QR that asks for the transfer number.
const PaymentMethod _qrWithReference = PaymentMethod(
  id: 'pm-qr-ref',
  name: 'QR Banco Unión',
  type: PaymentMethodType.qr,
  requiresReference: true,
);

/// Keeps the draft it was given.
class FakeSalesRepository extends Fake implements SalesRepository {
  SaleDraft? registered;

  @override
  Future<Result<Sale>> registerSale(SaleDraft draft) async {
    registered = draft;
    return Success<Sale>(
      Sale(
        id: 'sale-1',
        number: 1,
        createdAt: draft.soldAt!,
        lines: const [],
        discount: draft.cart.discount,
        payments: draft.payments,
        cashierName: 'Carla Mamani',
        cashSessionId: draft.cashSessionId,
      ),
    );
  }
}

class FakeCashRegisterRepository extends Fake
    implements CashRegisterRepository {
  FakeCashRegisterRepository({required this.isOpen});

  final bool isOpen;

  @override
  Future<Result<CashSession?>> getCurrentSession() async =>
      Success<CashSession?>(
        isOpen
            ? CashSession(
                id: 'cash-1',
                openedAt: DateTime(2026, 9, 17, 8, 30),
                openingAmount: 200,
                openedByName: 'Carla Mamani',
              )
            : null,
      );

  @override
  Future<Result<bool>> hasOpenSession() async => Success<bool>(isOpen);
}

RegisterSale buildUseCase(SalesRepository sales, {bool open = true}) =>
    RegisterSale(
      salesRepository: sales,
      cashRegisterRepository: FakeCashRegisterRepository(isOpen: open),
      clock: () => DateTime(2026, 9, 17, 11, 24),
    );

SaleDraft draft(List<SalePayment> payments, {Cart? cart}) => SaleDraft(
  cart: cart ?? const Cart.empty().addProduct(_product),
  payments: payments,
);

void main() {
  group('PaymentRules', () {
    FailureCode? check(List<SalePayment> payments) =>
        PaymentRules.validate(450, payments)?.code;

    test('the payments must add up to the total', () {
      expect(
        check(const <SalePayment>[
          SalePayment(method: DemoPaymentMethods.cash, amount: 400),
        ]),
        FailureCode.paymentsMismatch,
      );
      expect(
        check(const <SalePayment>[
          SalePayment(method: DemoPaymentMethods.cash, amount: 300),
          SalePayment(method: DemoPaymentMethods.qr, amount: 150),
        ]),
        isNull,
      );
    });

    test('only cash gives change, never less than it covers', () {
      expect(
        check(const <SalePayment>[
          SalePayment(
            method: DemoPaymentMethods.cash,
            amount: 450,
            tendered: 400,
          ),
        ]),
        FailureCode.insufficientPayment,
      );
      expect(
        check(const <SalePayment>[
          SalePayment(
            method: DemoPaymentMethods.card,
            amount: 450,
            tendered: 500,
          ),
        ]),
        FailureCode.changeOnNonCash,
      );
    });

    test('a method that asks for it needs the reference', () {
      final Failure? failure = PaymentRules.validate(450, const <SalePayment>[
        SalePayment(method: DemoPaymentMethods.cash, amount: 200),
        SalePayment(method: _qrWithReference, amount: 250, reference: ' '),
      ]);
      expect(failure?.code, FailureCode.paymentReferenceRequired);
      expect(failure?.detail, '1');
    });
  });

  group('RegisterSale', () {
    test('a split payment goes in the open session', () async {
      final FakeSalesRepository sales = FakeSalesRepository();

      final Sale sale = (await buildUseCase(sales)(
        draft(const <SalePayment>[
          SalePayment(
            method: DemoPaymentMethods.cash,
            amount: 200,
            tendered: 250,
          ),
          SalePayment(method: _qrWithReference, amount: 250, reference: '8812'),
        ]),
      )).valueOrNull!;

      expect(sales.registered?.cashSessionId, 'cash-1');
      expect(sales.registered?.soldAt, DateTime(2026, 9, 17, 11, 24));
      expect(sale.isSplit, isTrue);
      expect(sale.change, 50);
      expect(sale.amountReceived, 500);
    });

    test('rejects the sale when the cash drawer is closed', () async {
      final FakeSalesRepository sales = FakeSalesRepository();

      final Result<Sale> result = await buildUseCase(sales, open: false)(
        draft(const <SalePayment>[
          SalePayment(method: DemoPaymentMethods.cash, amount: 450),
        ]),
      );

      expect(result.failureOrNull?.code, FailureCode.cashSessionRequired);
      expect(sales.registered, isNull);
    });

    test('rejects an empty cart and payments that do not add up', () async {
      final RegisterSale useCase = buildUseCase(FakeSalesRepository());

      expect(
        (await useCase(draft(const <SalePayment>[], cart: const Cart.empty())))
            .failureOrNull
            ?.code,
        FailureCode.emptyCart,
      );
      expect(
        (await useCase(
          draft(const <SalePayment>[
            SalePayment(method: DemoPaymentMethods.cash, amount: 100),
          ]),
        )).failureOrNull?.code,
        FailureCode.paymentsMismatch,
      );
    });
  });

  group('the demo store', () {
    late List<StockMovementDraft> moved;
    late Result<List<StockMovement>> stockAnswer;
    late SalesRepository repository;

    setUp(() {
      moved = <StockMovementDraft>[];
      stockAnswer = const Success<List<StockMovement>>(<StockMovement>[]);
      repository = SalesRepositoryImpl(
        dataSource: InMemorySalesDataSource(latency: Duration.zero),
        sessionRepository: InMemorySessionStore(),
        recordStock: (List<StockMovementDraft> drafts) async {
          moved = drafts;
          return stockAnswer;
        },
      );
    });

    test('a sale takes its units out of the stock', () async {
      final ProductVariant blackM = ProductVariant.fromValues(
        optionValues: const <String, String>{'Color': 'Negra', 'Talla': 'M'},
        stockQuantity: 4,
      );
      final Product tee = _product.copyWith(
        options: const <VariantOption>[
          VariantOption(name: 'Color', values: <String>['Negra']),
          VariantOption(name: 'Talla', values: <String>['M']),
        ],
        variants: <ProductVariant>[blackM],
      );

      final Sale sale = (await buildUseCase(repository)(
        draft(
          const <SalePayment>[
            SalePayment(method: DemoPaymentMethods.qr, amount: 900),
          ],
          cart: const Cart.empty().addProduct(
            tee,
            variant: blackM,
            quantity: 2,
          ),
        ),
      )).valueOrNull!;

      expect(moved.single.variantId, blackM.id);
      expect(moved.single.delta, -2);
      expect(moved.single.type, StockMovementType.sale);
      expect(moved.single.saleId, sale.id);
      expect(sale.cashSessionId, 'cash-1');
      expect(sale.lines.single.id, '${sale.id}-0');
    });

    test('without the stock, the sale is not saved', () async {
      stockAnswer = const Failed<List<StockMovement>>(
        ConflictFailure(FailureCode.insufficientStock, detail: 'Billetera'),
      );
      final int before = (await repository.getSales(const SaleQuery()))
          .valueOrNull!
          .length;

      final Result<Sale> result = await buildUseCase(repository)(
        draft(const <SalePayment>[
          SalePayment(method: DemoPaymentMethods.cash, amount: 450),
        ]),
      );

      expect(result.failureOrNull?.code, FailureCode.insufficientStock);
      expect(result.failureOrNull?.detail, 'Billetera');
      expect(
        (await repository.getSales(const SaleQuery())).valueOrNull,
        hasLength(before),
      );
    });

    test('the summary splits a sale among its methods', () async {
      final DateTime since = DateTime(2026, 9, 17, 11);
      final before = (await repository.getSummarySince(since)).valueOrNull!;

      await buildUseCase(repository)(
        draft(const <SalePayment>[
          SalePayment(method: DemoPaymentMethods.cash, amount: 300),
          SalePayment(method: DemoPaymentMethods.card, amount: 150),
        ]),
      );

      final after = (await repository.getSummarySince(since)).valueOrNull!;
      expect(after.cashTotal - before.cashTotal, 300);
      expect(
        after.totalFor(DemoPaymentMethods.card) -
            before.totalFor(DemoPaymentMethods.card),
        150,
      );
      expect(after.saleCount - before.saleCount, 1);
    });
  });
}

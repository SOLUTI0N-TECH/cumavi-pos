import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/usecases/use_case.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_category.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_image.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/data/in_memory_payment_method_repository.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/domain/usecases/payment_method_usecases.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/cart.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_draft.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_payment.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_quote.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/repositories/sales_repository.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/usecases/get_sales.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/cubit/checkout_cubit.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/cubit/checkout_state.dart';
import 'package:flutter_test/flutter_test.dart';

/// Keeps the draft and answers with a sale.
final class _Register implements UseCase<Sale, SaleDraft> {
  SaleDraft? draft;

  @override
  Future<Result<Sale>> call(SaleDraft input) async {
    draft = input;
    return Success<Sale>(
      Sale(
        id: 's',
        number: 1,
        createdAt: DateTime(2026),
        lines: const [],
        discount: 0,
        payments: input.payments,
        cashierName: 'Carla',
      ),
    );
  }
}

/// Quotes every line at [price].
final class _QuotingRepository extends Fake implements SalesRepository {
  _QuotingRepository(this.price);

  final double price;

  @override
  Future<Result<SaleQuote>> quote(Cart cart) async => Success<SaleQuote>(
    SaleQuote(
      subtotal: 0,
      discount: 0,
      total: 0,
      lines: <QuotedLine>[
        for (final line in cart.lines)
          QuotedLine(productId: line.product.id, unitPrice: price),
      ],
    ),
  );
}

/// Refuses the first sale with `priceChanged` at [current].
final class _PriceMoved implements UseCase<Sale, SaleDraft> {
  _PriceMoved(this.current);

  final double current;
  int calls = 0;

  @override
  Future<Result<Sale>> call(SaleDraft input) async {
    calls++;
    return Failed<Sale>(
      ConflictFailure(
        FailureCode.priceChanged,
        details: <String, Object?>{
          'lines': <Object?>[
            <String, Object?>{
              'productId': 'p',
              'expected': 168,
              'current': current,
            },
          ],
        },
      ),
    );
  }
}

final Product _shoes = Product(
  id: 'p',
  name: 'Zapatillas',
  category: const ProductCategory(id: 'c', name: 'Calzado'),
  salePrice: 168,
  costPrice: 90,
  stockQuantity: 5,
  images: const <ProductImage>[],
  createdAt: DateTime(2026),
);

void main() {
  late _Register register;
  late CheckoutCubit cubit;

  setUp(() async {
    register = _Register();
    cubit = CheckoutCubit(
      registerSale: register,
      getPaymentMethods: GetPaymentMethods(
        InMemoryPaymentMethodRepository(latency: Duration.zero),
      ),
      cart: const Cart.empty().addProduct(_shoes),
    );
    await cubit.load();
  });

  tearDown(() => cubit.close());

  test('a counter sale takes the customer picked', () async {
    final CheckoutCubit counter = CheckoutCubit(
      registerSale: register,
      getPaymentMethods: GetPaymentMethods(
        InMemoryPaymentMethodRepository(latency: Duration.zero),
      ),
      cart: const Cart.empty().addProduct(_shoes),
      allowCustomer: true,
    );
    addTearDown(counter.close);
    await counter.load();
    const SaleCustomer maria = SaleCustomer(id: 'cu1', name: 'María Flores');

    counter.customerSelected(maria);
    await counter.confirm();
    expect(register.draft?.customer, maria);

    counter.customerSelected(null);
    expect(counter.state.customer, isNull);
  });

  test('an online order keeps its own customer', () {
    cubit.customerSelected(const SaleCustomer(id: 'cu1', name: 'María Flores'));
    expect(cubit.state.customer, isNull);
  });

  test('one payment in cash covers it all, with change', () async {
    cubit.amountReceivedChanged(200);

    expect(cubit.state.isSplit, isFalse);
    expect(cubit.state.change, 32);
    expect(cubit.state.canConfirm, isTrue);
    await cubit.confirm();
    expect(register.draft?.payments, const <SalePayment>[
      SalePayment(method: DemoPaymentMethods.cash, amount: 168, tendered: 200),
    ]);
  });

  test('a second payment splits it, and the last takes what is left', () {
    cubit.addPayment();
    expect(cubit.state.isSplit, isTrue);
    expect(cubit.state.payments.map((PaymentEntry e) => e.amount), <double>[
      84,
      84,
    ]);
    // QR is the next method of the business.
    expect(cubit.state.payments.last.method, DemoPaymentMethods.qr);

    cubit.amountChanged(0, 100);
    expect(cubit.state.payments.last.amount, 68);
    expect(cubit.state.remaining, 0);
    expect(cubit.state.canConfirm, isTrue);

    cubit.amountChanged(1, 50);
    expect(cubit.state.remaining, 18);
    expect(cubit.state.paymentProblem?.code, FailureCode.paymentsMismatch);
    expect(cubit.state.canConfirm, isFalse);
  });

  test('a method that asks for it waits for the reference', () async {
    cubit
      ..addPayment()
      ..methodChanged(1, DemoPaymentMethods.bankTransfer);
    expect(
      cubit.state.paymentProblem?.code,
      FailureCode.paymentReferenceRequired,
    );

    cubit.referenceChanged(1, ' TRX-0042 ');
    expect(cubit.state.canConfirm, isTrue);
    await cubit.confirm();
    expect(register.draft?.payments.last.reference, 'TRX-0042');
    expect(register.draft?.payments.first.tendered, isNull);
  });

  test('removing a payment leaves one for the total', () {
    cubit
      ..addPayment()
      ..amountChanged(0, 100)
      ..removePayment(1);

    expect(cubit.state.isSplit, isFalse);
    expect(cubit.state.payments.single.amount, 168);
  });

  test('opening it takes the store prices and tells it', () async {
    final CheckoutCubit quoted = CheckoutCubit(
      registerSale: register,
      getPaymentMethods: GetPaymentMethods(
        InMemoryPaymentMethodRepository(latency: Duration.zero),
      ),
      quoteSale: QuoteSale(_QuotingRepository(180)),
      cart: const Cart.empty().addProduct(_shoes),
    );
    await quoted.load();

    expect(quoted.state.updatedPrices, 1);
    expect(quoted.state.total, 180);
    expect(quoted.state.payments.single.amount, 180);
    await quoted.close();
  });

  test('a price that moved at confirming is shown to confirm again', () async {
    final _PriceMoved moved = _PriceMoved(175);
    final CheckoutCubit refused = CheckoutCubit(
      registerSale: moved,
      getPaymentMethods: GetPaymentMethods(
        InMemoryPaymentMethodRepository(latency: Duration.zero),
      ),
      cart: const Cart.empty().addProduct(_shoes),
    );
    await refused.load();

    await refused.confirm();

    expect(moved.calls, 1);
    expect(refused.state.status, CheckoutStatus.failure);
    expect(refused.state.failure?.code, FailureCode.priceChanged);
    expect(refused.state.total, 175);
    expect(refused.state.updatedPrices, 1);
    expect(refused.state.canConfirm, isTrue);
    await refused.close();
  });
}

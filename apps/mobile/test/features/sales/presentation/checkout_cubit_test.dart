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
}

import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../../payment_methods/domain/usecases/payment_method_usecases.dart';
import '../../domain/entities/cart.dart';
import '../../domain/entities/sale.dart';
import '../../domain/entities/sale_draft.dart';
import 'checkout_state.dart';

/// Payment step: one or several payments, the cash received and the
/// confirmation. [registerSale] stores a counter sale, or charges an online
/// order.
class CheckoutCubit extends Cubit<CheckoutState> {
  CheckoutCubit({
    required UseCase<Sale, SaleDraft> registerSale,
    required GetPaymentMethods getPaymentMethods,
    required Cart cart,
    PaymentMethod? paymentMethod,
  }) : _registerSale = registerSale,
       _getPaymentMethods = getPaymentMethods,
       _initialMethod = paymentMethod,
       super(
         CheckoutState(
           cart: cart,
           payments: <PaymentEntry>[
             PaymentEntry(
               key: 0,
               method: paymentMethod ?? DemoPaymentMethods.cash,
               amount: cart.total,
             ),
           ],
         ),
       );

  final UseCase<Sale, SaleDraft> _registerSale;
  final GetPaymentMethods _getPaymentMethods;

  /// The order's method, kept when the business still has it.
  final PaymentMethod? _initialMethod;
  int _nextKey = 1;

  /// Loads the business's methods; it starts with the order's, or cash.
  Future<void> load() async {
    final List<PaymentMethod> methods =
        (await _getPaymentMethods(false)).valueOrNull ??
        const <PaymentMethod>[];
    if (isClosed || methods.isEmpty) return;
    final PaymentMethod selected =
        methods
            .where((PaymentMethod m) => m.id == _initialMethod?.id)
            .firstOrNull ??
        methods.where((PaymentMethod m) => m.isCash).firstOrNull ??
        methods.first;
    emit(
      state.copyWith(
        methods: methods,
        payments: <PaymentEntry>[
          state.payments.first.copyWith(method: selected, tendered: () => null),
        ],
      ),
    );
  }

  /// Single payment: pays it all with [method].
  void paymentMethodSelected(PaymentMethod method) => methodChanged(0, method);

  /// Single payment: the cash handed over (`null` means exact).
  void amountReceivedChanged(double? amount) => tenderedChanged(0, amount);

  void methodChanged(int index, PaymentMethod method) => _replace(
    index,
    state.payments[index].copyWith(
      method: method,
      // Only cash is handed over with change.
      tendered: method.isCash ? null : () => null,
    ),
  );

  /// What payment [index] covers. While another payment follows, the last
  /// one takes what is left.
  void amountChanged(int index, double amount) {
    final List<PaymentEntry> payments = List<PaymentEntry>.of(state.payments);
    payments[index] = payments[index].copyWith(amount: amount);
    final int last = payments.length - 1;
    if (index != last) {
      final double others = payments
          .take(last)
          .fold(0, (double sum, PaymentEntry entry) => sum + entry.amount);
      payments[last] = payments[last].copyWith(
        amount: _round((state.total - others).clamp(0, double.infinity)),
      );
    }
    _emitPayments(payments);
  }

  void tenderedChanged(int index, double? tendered) =>
      _replace(index, state.payments[index].copyWith(tendered: () => tendered));

  void referenceChanged(int index, String reference) =>
      _replace(index, state.payments[index].copyWith(reference: reference));

  /// "Agregar otro pago": another method for what is still to cover.
  void addPayment() {
    if (!state.canAddPayment) return;
    final Set<String> used = <String>{
      for (final PaymentEntry entry in state.payments) entry.method.id,
    };
    final PaymentMethod method = state.methods.firstWhere(
      (PaymentMethod m) => !used.contains(m.id),
      orElse: () => state.methods.first,
    );
    final double remaining = state.remaining;
    final List<PaymentEntry> payments = <PaymentEntry>[...state.payments];
    double amount = remaining > 0 ? remaining : 0;
    if (payments.length == 1 && remaining <= 0) {
      // Splitting a payment that covered it all: half and half.
      final double half = _round(state.total / 2);
      payments[0] = payments[0].copyWith(amount: half);
      amount = _round(state.total - half);
    }
    payments.add(PaymentEntry(key: _nextKey++, method: method, amount: amount));
    _emitPayments(payments);
  }

  void removePayment(int index) {
    if (state.payments.length == 1) return;
    final List<PaymentEntry> payments = <PaymentEntry>[...state.payments]
      ..removeAt(index);
    if (payments.length == 1) {
      payments[0] = payments[0].copyWith(amount: state.total);
    }
    _emitPayments(payments);
  }

  Future<void> confirm() async {
    if (!state.canConfirm) return;
    emit(state.copyWith(status: CheckoutStatus.submitting));

    final Result<Sale> result = await _registerSale(
      SaleDraft(cart: state.cart, payments: state.salePayments),
    );

    switch (result) {
      case Success<Sale>(:final Sale value):
        emit(state.copyWith(status: CheckoutStatus.completed, sale: value));
      case Failed<Sale>(:final failure):
        emit(state.copyWith(status: CheckoutStatus.failure, failure: failure));
    }
  }

  void _replace(int index, PaymentEntry entry) => _emitPayments(<PaymentEntry>[
    for (int i = 0; i < state.payments.length; i++)
      i == index ? entry : state.payments[i],
  ]);

  void _emitPayments(List<PaymentEntry> payments) =>
      emit(state.copyWith(payments: payments, status: CheckoutStatus.editing));

  static double _round(double amount) => (amount * 100).roundToDouble() / 100;
}

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/domain/payment_method.dart';
import '../../../core/error/failure.dart';
import '../../../core/services/external_launcher.dart';
import '../../../core/utils/result.dart';
import '../../payment_methods/domain/usecases/payment_method_usecases.dart';
import '../domain/purchase_orders.dart';

enum PurchaseDetailStatus { loading, ready, failure }

final class PurchaseDetailState extends Equatable {
  const PurchaseDetailState({
    this.status = PurchaseDetailStatus.loading,
    this.order,
    this.isBusy = false,
    this.failure,
  });

  final PurchaseDetailStatus status;
  final PurchaseOrder? order;

  /// Confirming, cancelling or paying.
  final bool isBusy;
  final Failure? failure;

  @override
  List<Object?> get props => <Object?>[status, order, isBusy, failure];
}

/// One purchase order: confirm, cancel or close it, and send it to the
/// supplier.
class PurchaseDetailCubit extends Cubit<PurchaseDetailState> {
  PurchaseDetailCubit({
    required this.orderId,
    required GetPurchaseOrder getPurchaseOrder,
    required ConfirmPurchaseOrder confirmPurchaseOrder,
    required CancelPurchaseOrder cancelPurchaseOrder,
    required PayPurchase payPurchase,
    required GetPaymentMethods getPaymentMethods,
    required ExternalLauncher launcher,
  }) : _getPurchaseOrder = getPurchaseOrder,
       _confirmPurchaseOrder = confirmPurchaseOrder,
       _cancelPurchaseOrder = cancelPurchaseOrder,
       _payPurchase = payPurchase,
       _getPaymentMethods = getPaymentMethods,
       _launcher = launcher,
       super(const PurchaseDetailState());

  final String orderId;
  final GetPurchaseOrder _getPurchaseOrder;
  final ConfirmPurchaseOrder _confirmPurchaseOrder;
  final CancelPurchaseOrder _cancelPurchaseOrder;
  final PayPurchase _payPurchase;
  final GetPaymentMethods _getPaymentMethods;
  final ExternalLauncher _launcher;

  Future<void> load() async {
    final Result<PurchaseOrder> result = await _getPurchaseOrder(orderId);
    if (isClosed) return;
    switch (result) {
      case Success<PurchaseOrder>(:final PurchaseOrder value):
        emit(
          PurchaseDetailState(status: PurchaseDetailStatus.ready, order: value),
        );
      case Failed<PurchaseOrder>(:final Failure failure):
        emit(
          PurchaseDetailState(
            status: state.order == null
                ? PurchaseDetailStatus.failure
                : PurchaseDetailStatus.ready,
            order: state.order,
            failure: failure,
          ),
        );
    }
  }

  Future<bool> confirm() => _run(() => _confirmPurchaseOrder(orderId));

  Future<bool> cancel({String? reason}) =>
      _run(() => _cancelPurchaseOrder((id: orderId, reason: reason)));

  /// The active methods, for "Registrar pago".
  Future<Result<List<PaymentMethod>>> paymentMethods() =>
      _getPaymentMethods(false);

  /// Records a payment to the supplier (from the drawer when the draft says
  /// so).
  Future<bool> pay(PurchasePaymentDraft draft) {
    final PurchaseOrder? order = state.order;
    if (order == null) return Future<bool>.value(false);
    return _run(() => _payPurchase((order: order, draft: draft)));
  }

  /// Sends [message] to the supplier: their WhatsApp chat when they have a
  /// phone, the share sheet otherwise.
  Future<Failure?> share(String message) async {
    final String? phone = state.order?.supplier.phone;
    final Result<void> result = phone == null
        ? await _launcher.shareText(message)
        : await _launcher.openWhatsApp(phone: phone, message: message);
    return result.failureOrNull;
  }

  Future<bool> _run(Future<Result<PurchaseOrder>> Function() action) async {
    if (state.isBusy || state.order == null) return false;
    emit(
      PurchaseDetailState(
        status: state.status,
        order: state.order,
        isBusy: true,
      ),
    );
    final Result<PurchaseOrder> result = await action();
    if (isClosed) return result is Success<PurchaseOrder>;
    emit(
      PurchaseDetailState(
        status: PurchaseDetailStatus.ready,
        order: result.valueOrNull ?? state.order,
        failure: result.failureOrNull,
      ),
    );
    return result is Success<PurchaseOrder>;
  }
}

enum ReceivePurchaseStatus { loading, editing, saving, saved, failure }

final class ReceivePurchaseState extends Equatable {
  const ReceivePurchaseState({
    this.status = ReceivePurchaseStatus.loading,
    this.order,
    this.quantities = const <String, int>{},
    this.note = '',
    this.failure,
  });

  final ReceivePurchaseStatus status;
  final PurchaseOrder? order;

  /// Units arriving now, by order line; they start at what is pending.
  final Map<String, int> quantities;
  final String note;
  final Failure? failure;

  int get totalUnits => quantities.values.fold(0, (int sum, int q) => sum + q);

  /// The lines still waiting for units.
  List<PurchaseOrderLine> get pendingLines => <PurchaseOrderLine>[
    for (final PurchaseOrderLine line
        in order?.lines ?? const <PurchaseOrderLine>[])
      if (line.quantityPending > 0) line,
  ];

  bool get canSubmit =>
      status == ReceivePurchaseStatus.editing && totalUnits > 0;

  ReceivePurchaseState copyWith({
    ReceivePurchaseStatus? status,
    PurchaseOrder? order,
    Map<String, int>? quantities,
    String? note,
    Failure? failure,
  }) => ReceivePurchaseState(
    status: status ?? this.status,
    order: order ?? this.order,
    quantities: quantities ?? this.quantities,
    note: note ?? this.note,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    order,
    quantities,
    note,
    failure,
  ];
}

/// "Recibir mercadería" of an order: how many units of each line arrived.
class ReceivePurchaseCubit extends Cubit<ReceivePurchaseState> {
  ReceivePurchaseCubit({
    required this.orderId,
    required GetPurchaseOrder getPurchaseOrder,
    required ReceivePurchase receivePurchase,
  }) : _getPurchaseOrder = getPurchaseOrder,
       _receivePurchase = receivePurchase,
       super(const ReceivePurchaseState());

  final String orderId;
  final GetPurchaseOrder _getPurchaseOrder;
  final ReceivePurchase _receivePurchase;

  Future<void> load() async {
    switch (await _getPurchaseOrder(orderId)) {
      case Success<PurchaseOrder>(:final PurchaseOrder value):
        emit(
          ReceivePurchaseState(
            status: ReceivePurchaseStatus.editing,
            order: value,
            quantities: <String, int>{
              for (final PurchaseOrderLine line in value.lines)
                if (line.quantityPending > 0) line.id: line.quantityPending,
            },
          ),
        );
      case Failed<PurchaseOrder>(:final Failure failure):
        emit(
          ReceivePurchaseState(
            status: ReceivePurchaseStatus.failure,
            failure: failure,
          ),
        );
    }
  }

  /// Between 0 and what is pending of the line.
  void quantityChanged(String lineId, int quantity) {
    final PurchaseOrderLine? line = state.order?.lines
        .where((PurchaseOrderLine l) => l.id == lineId)
        .firstOrNull;
    if (line == null || quantity < 0 || quantity > line.quantityPending) {
      return;
    }
    emit(
      state.copyWith(
        quantities: <String, int>{...state.quantities, lineId: quantity},
      ),
    );
  }

  void noteChanged(String note) => emit(state.copyWith(note: note));

  Future<void> submit() async {
    final PurchaseOrder? order = state.order;
    if (!state.canSubmit || order == null) return;
    emit(state.copyWith(status: ReceivePurchaseStatus.saving));
    final Result<PurchaseOrder> result = await _receivePurchase((
      order: order,
      quantities: state.quantities,
      note: state.note,
    ));
    switch (result) {
      case Success<PurchaseOrder>(:final PurchaseOrder value):
        emit(state.copyWith(status: ReceivePurchaseStatus.saved, order: value));
      case Failed<PurchaseOrder>(:final Failure failure):
        emit(
          state.copyWith(
            status: ReceivePurchaseStatus.editing,
            failure: failure,
          ),
        );
    }
  }
}

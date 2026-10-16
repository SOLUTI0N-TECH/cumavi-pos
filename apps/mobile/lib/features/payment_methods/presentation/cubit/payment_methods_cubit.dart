import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../../catalog/domain/services/photo_capturer.dart';
import '../../domain/repositories/payment_method_repository.dart';
import '../../domain/usecases/payment_method_usecases.dart';

/// Takes or picks a photo; resolves with its path, or `null` if cancelled.
typedef PickImage = Future<Result<String?>> Function(PhotoSource source);

enum PaymentMethodsStatus { loading, ready, failure }

final class PaymentMethodsState extends Equatable {
  const PaymentMethodsState({
    this.status = PaymentMethodsStatus.loading,
    this.methods = const <PaymentMethod>[],
    this.isBusy = false,
    this.failure,
  });

  final PaymentMethodsStatus status;

  /// Every method, in order; the inactive ones too.
  final List<PaymentMethod> methods;

  /// Saving a change.
  final bool isBusy;
  final Failure? failure;

  List<PaymentMethod> get active =>
      methods.where((PaymentMethod m) => m.isActive).toList();

  List<PaymentMethod> get inactive =>
      methods.where((PaymentMethod m) => !m.isActive).toList();

  PaymentMethodsState copyWith({
    PaymentMethodsStatus? status,
    List<PaymentMethod>? methods,
    bool? isBusy,
    Failure? failure,
  }) => PaymentMethodsState(
    status: status ?? this.status,
    methods: methods ?? this.methods,
    isBusy: isBusy ?? this.isBusy,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[status, methods, isBusy, failure];
}

/// "Métodos de pago": how the business takes payments, in the order the
/// checkout offers them.
class PaymentMethodsCubit extends Cubit<PaymentMethodsState> {
  PaymentMethodsCubit({
    required GetPaymentMethods getPaymentMethods,
    required CreatePaymentMethod createPaymentMethod,
    required UpdatePaymentMethod updatePaymentMethod,
    required ReorderPaymentMethods reorderPaymentMethods,
    required UploadPaymentMethodQr uploadQr,
    required PickImage pickImage,
  }) : _getPaymentMethods = getPaymentMethods,
       _createPaymentMethod = createPaymentMethod,
       _updatePaymentMethod = updatePaymentMethod,
       _reorderPaymentMethods = reorderPaymentMethods,
       _uploadQr = uploadQr,
       _pickImage = pickImage,
       super(const PaymentMethodsState());

  final GetPaymentMethods _getPaymentMethods;
  final CreatePaymentMethod _createPaymentMethod;
  final UpdatePaymentMethod _updatePaymentMethod;
  final ReorderPaymentMethods _reorderPaymentMethods;
  final UploadPaymentMethodQr _uploadQr;
  final PickImage _pickImage;

  Future<void> load() async {
    switch (await _getPaymentMethods(true)) {
      case Success<List<PaymentMethod>>(:final List<PaymentMethod> value):
        emit(
          state.copyWith(status: PaymentMethodsStatus.ready, methods: value),
        );
      case Failed<List<PaymentMethod>>(:final failure):
        emit(
          state.copyWith(
            status: PaymentMethodsStatus.failure,
            failure: failure,
          ),
        );
    }
  }

  Future<bool> create(PaymentMethodDraft draft) =>
      _run(() => _createPaymentMethod(draft));

  Future<bool> update(PaymentMethod method, PaymentMethodChanges changes) =>
      _run(() => _updatePaymentMethod((id: method.id, changes: changes)));

  Future<bool> activeChanged(PaymentMethod method, {required bool active}) =>
      update(method, PaymentMethodChanges(isActive: active));

  /// Photo of the QR customers scan, from the camera or the gallery.
  Future<bool> uploadQr(PaymentMethod method, PhotoSource source) async {
    final Result<String?> picked = await _pickImage(source);
    if (picked case Failed<String?>(:final failure)) {
      emit(state.copyWith(failure: failure));
      return false;
    }
    final String? path = picked.valueOrNull;
    if (path == null) return false;
    return _run(() => _uploadQr((id: method.id, path: path)));
  }

  /// Moves an active method from [oldIndex] to [target] (positions in
  /// [PaymentMethodsState.active], once it is taken out).
  Future<void> reorder(int oldIndex, int target) async {
    final List<PaymentMethod> active = state.active;
    if (target == oldIndex) return;
    final PaymentMethod moved = active.removeAt(oldIndex);
    active.insert(target, moved);
    final List<PaymentMethod> previous = state.methods;
    // Shown right away; put back if the store refuses it.
    emit(
      state.copyWith(methods: <PaymentMethod>[...active, ...state.inactive]),
    );
    final Result<void> result = await _reorderPaymentMethods(<String>[
      for (final PaymentMethod method in active) method.id,
    ]);
    if (result case Failed<void>(:final failure)) {
      emit(state.copyWith(methods: previous, failure: failure));
    }
  }

  Future<bool> _run(Future<Result<PaymentMethod>> Function() action) async {
    emit(state.copyWith(isBusy: true));
    final Result<PaymentMethod> result = await action();
    switch (result) {
      case Success<PaymentMethod>():
        final List<PaymentMethod> methods =
            (await _getPaymentMethods(true)).valueOrNull ?? state.methods;
        emit(state.copyWith(methods: methods, isBusy: false));
        return true;
      case Failed<PaymentMethod>(:final failure):
        emit(state.copyWith(isBusy: false, failure: failure));
        return false;
    }
  }
}

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/config/app_links.dart';
import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/services/external_launcher.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../../catalog/domain/repositories/product_repository.dart';
import '../../../catalog/domain/usecases/get_products.dart';
import '../../../payment_methods/domain/repositories/payment_method_repository.dart';
import '../../../payment_methods/domain/usecases/payment_method_usecases.dart';
import '../../domain/entities/store_settings.dart';
import '../../domain/usecases/store_settings_usecases.dart';

enum OnlineStoreStatus { loading, ready, saving, failure }

final class OnlineStoreState extends Equatable {
  const OnlineStoreState({
    this.status = OnlineStoreStatus.loading,
    this.saved,
    this.draft,
    this.onlineProducts = 0,
    this.totalProducts = 0,
    this.paymentMethods = const <PaymentMethod>[],
    this.failure,
  });

  final OnlineStoreStatus status;

  /// As stored.
  final StoreSettings? saved;

  /// As edited on screen.
  final StoreSettings? draft;
  final int onlineProducts;
  final int totalProducts;

  /// The business's active methods; the store offers those with
  /// [PaymentMethod.showOnline].
  final List<PaymentMethod> paymentMethods;
  final Failure? failure;

  bool get hasChanges => draft != null && draft != saved;

  OnlineStoreState copyWith({
    OnlineStoreStatus? status,
    StoreSettings? saved,
    StoreSettings? draft,
    int? onlineProducts,
    int? totalProducts,
    List<PaymentMethod>? paymentMethods,
    Failure? failure,
  }) => OnlineStoreState(
    status: status ?? this.status,
    saved: saved ?? this.saved,
    draft: draft ?? this.draft,
    onlineProducts: onlineProducts ?? this.onlineProducts,
    totalProducts: totalProducts ?? this.totalProducts,
    paymentMethods: paymentMethods ?? this.paymentMethods,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    saved,
    draft,
    onlineProducts,
    totalProducts,
    paymentMethods,
    failure,
  ];
}

/// "Tienda en línea": the settings as a form, saved together.
class OnlineStoreCubit extends Cubit<OnlineStoreState> {
  OnlineStoreCubit({
    required GetStoreSettings getStoreSettings,
    required SaveStoreSettings saveStoreSettings,
    required GetProductPage getProductPage,
    required GetPaymentMethods getPaymentMethods,
    required UpdatePaymentMethod updatePaymentMethod,
    required ExternalLauncher launcher,
  }) : _getStoreSettings = getStoreSettings,
       _getPaymentMethods = getPaymentMethods,
       _updatePaymentMethod = updatePaymentMethod,
       _launcher = launcher,
       _saveStoreSettings = saveStoreSettings,
       _getProductPage = getProductPage,
       super(const OnlineStoreState());

  final GetStoreSettings _getStoreSettings;
  final SaveStoreSettings _saveStoreSettings;
  final GetProductPage _getProductPage;
  final GetPaymentMethods _getPaymentMethods;
  final UpdatePaymentMethod _updatePaymentMethod;
  final ExternalLauncher _launcher;

  /// The store's public link, as saved.
  String? get storeUrl => switch (state.saved) {
    final StoreSettings settings => AppLinks.storeUrl(settings.slug),
    null => null,
  };

  Future<Failure?> openStore() async {
    final String? url = storeUrl;
    if (url == null) return null;
    return (await _launcher.openLink(url)).failureOrNull;
  }

  /// Shares [message] (which carries the link) with the share sheet.
  Future<Failure?> shareStore(String message) async =>
      (await _launcher.shareText(message)).failureOrNull;

  Future<void> load() async {
    final Result<StoreSettings> settings = await _getStoreSettings(
      const NoParams(),
    );
    // Only the totals: one-item pages are enough.
    final Result<ProductPage> online = await _getProductPage(
      const ProductQuery(showOnline: true, pageSize: 1),
    );
    final Result<ProductPage> all = await _getProductPage(
      const ProductQuery(pageSize: 1),
    );
    final Result<List<PaymentMethod>> methods = await _getPaymentMethods(false);
    if (isClosed) return;
    switch (settings) {
      case Success<StoreSettings>(:final StoreSettings value):
        emit(
          OnlineStoreState(
            status: OnlineStoreStatus.ready,
            saved: value,
            draft: value,
            onlineProducts: online.valueOrNull?.total ?? 0,
            totalProducts: all.valueOrNull?.total ?? 0,
            paymentMethods: methods.valueOrNull ?? const <PaymentMethod>[],
          ),
        );
      case Failed<StoreSettings>(:final failure):
        emit(
          OnlineStoreState(status: OnlineStoreStatus.failure, failure: failure),
        );
    }
  }

  void enabledChanged(bool enabled) =>
      _edit((StoreSettings s) => s.copyWith(isEnabled: enabled));

  void taglineChanged(String tagline) =>
      _edit((StoreSettings s) => s.copyWith(tagline: tagline));

  void whatsappChanged(String whatsapp) =>
      _edit((StoreSettings s) => s.copyWith(whatsapp: whatsapp));

  void deliveryNoteChanged(String note) =>
      _edit((StoreSettings s) => s.copyWith(deliveryNote: note));

  /// The online flags of one branch. A branch that starts delivering
  /// becomes the delivery one when there was none; one that stops is no
  /// longer it.
  void branchChanged(
    String branchId, {
    bool? sellsOnline,
    bool? pickupEnabled,
    bool? deliveryEnabled,
  }) => _edit((StoreSettings s) {
    final StoreBranch? branch = s.branchById(branchId);
    if (branch == null) return s;
    final StoreSettings next = s.withBranch(
      branch.copyWith(
        sellsOnline: sellsOnline,
        pickupEnabled: pickupEnabled,
        deliveryEnabled: deliveryEnabled,
      ),
    );
    if (next.deliveryBranchId != null && next.deliveryBranch == null) {
      return next.copyWith(clearDeliveryBranch: true);
    }
    if (next.deliveryBranchId == null) {
      final StoreBranch? first = next.deliveryCandidates.firstOrNull;
      if (first != null) return next.copyWith(deliveryBranchId: first.id);
    }
    return next;
  });

  void deliveryBranchChanged(String branchId) =>
      _edit((StoreSettings s) => s.copyWith(deliveryBranchId: branchId));

  void acceptOutsideHoursChanged(bool accept) =>
      _edit((StoreSettings s) => s.copyWith(acceptOutsideHours: accept));

  void showOutOfStockChanged(bool show) =>
      _edit((StoreSettings s) => s.copyWith(showOutOfStock: show));

  /// Offers [method] on the store, or stops offering it; saved at once on
  /// the method (`showOnline`). The store keeps at least one.
  Future<Failure?> paymentMethodToggled(PaymentMethod method) async {
    final bool show = !method.showOnline;
    final bool lastOne =
        !show &&
        state.paymentMethods
            .where((PaymentMethod m) => m.showOnline && m.id != method.id)
            .isEmpty;
    if (lastOne) {
      return const ValidationFailure(FailureCode.onlinePaymentMethodRequired);
    }
    final Result<PaymentMethod> result = await _updatePaymentMethod((
      id: method.id,
      changes: PaymentMethodChanges(showOnline: show),
    ));
    if (isClosed) return null;
    switch (result) {
      case Success<PaymentMethod>(:final PaymentMethod value):
        emit(
          state.copyWith(
            paymentMethods: <PaymentMethod>[
              for (final PaymentMethod m in state.paymentMethods)
                m.id == value.id ? value : m,
            ],
          ),
        );
        return null;
      case Failed<PaymentMethod>(:final failure):
        return failure;
    }
  }

  /// Replaces the ranges of [weekday] of a branch (empty = closed).
  void branchHoursChanged(
    String branchId,
    int weekday,
    List<OpeningHoursRange> ranges,
  ) => _edit((StoreSettings s) {
    final StoreBranch? branch = s.branchById(branchId);
    if (branch == null) return s;
    return s.withBranch(
      branch.copyWith(
        openingHours: <OpeningHoursRange>[
          for (final OpeningHoursRange range in branch.openingHours)
            if (range.weekday != weekday) range,
          ...ranges,
        ],
      ),
    );
  });

  /// Saves the form; returns the failure, or `null` when stored.
  Future<Failure?> save() async {
    final StoreSettings? draft = state.draft;
    if (draft == null) return null;
    emit(state.copyWith(status: OnlineStoreStatus.saving));
    final Result<StoreSettings> result = await _saveStoreSettings(draft);
    if (isClosed) return result.failureOrNull;
    switch (result) {
      case Success<StoreSettings>(:final StoreSettings value):
        emit(
          state.copyWith(
            status: OnlineStoreStatus.ready,
            saved: value,
            draft: value,
          ),
        );
        return null;
      case Failed<StoreSettings>(:final failure):
        emit(state.copyWith(status: OnlineStoreStatus.ready));
        return failure;
    }
  }

  void _edit(StoreSettings Function(StoreSettings settings) change) {
    final StoreSettings? draft = state.draft;
    if (draft == null) return;
    emit(state.copyWith(draft: change(draft)));
  }
}

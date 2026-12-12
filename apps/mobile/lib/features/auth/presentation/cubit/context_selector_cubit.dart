import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/business_profile.dart';
import '../../domain/entities/membership.dart';
import '../../domain/repositories/session_repository.dart';
import '../../domain/usecases/context_usecases.dart';

enum ContextSelectorStatus { loading, choosing, submitting, done, failure }

final class ContextSelectorState extends Equatable {
  const ContextSelectorState({
    this.status = ContextSelectorStatus.loading,
    this.memberships = const <Membership>[],
    this.businessId,
    this.branchId,
    this.failure,
  });

  final ContextSelectorStatus status;
  final List<Membership> memberships;

  /// Chosen business; `null` while it has to be picked.
  final String? businessId;
  final String? branchId;
  final Failure? failure;

  Membership? get membership => memberships
      .where((Membership m) => m.businessId == businessId)
      .firstOrNull;

  /// The business list is shown only when there is more than one.
  bool get choosesBusiness => memberships.length > 1;

  bool get isBusy =>
      status == ContextSelectorStatus.loading ||
      status == ContextSelectorStatus.submitting;

  ContextSelectorState copyWith({
    ContextSelectorStatus? status,
    List<Membership>? memberships,
    String? businessId,
    String? branchId,
    Failure? failure,
  }) => ContextSelectorState(
    status: status ?? this.status,
    memberships: memberships ?? this.memberships,
    businessId: businessId ?? this.businessId,
    branchId: branchId ?? this.branchId,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    memberships,
    businessId,
    branchId,
    failure,
  ];
}

/// "¿Dónde trabajas hoy?": business (when there are several) and branch.
class ContextSelectorCubit extends Cubit<ContextSelectorState> {
  ContextSelectorCubit({
    required LoadMemberships loadMemberships,
    required SelectBusiness selectBusiness,
    required SelectBranch selectBranch,
    required SessionRepository session,
  }) : _loadMemberships = loadMemberships,
       _selectBusiness = selectBusiness,
       _selectBranch = selectBranch,
       _session = session,
       super(const ContextSelectorState());

  final LoadMemberships _loadMemberships;
  final SelectBusiness _selectBusiness;
  final SelectBranch _selectBranch;
  final SessionRepository _session;

  Future<void> load() async {
    final Result<List<Membership>> result = await _loadMemberships(
      const NoParams(),
    );
    final List<Membership> memberships =
        result.valueOrNull ?? _session.memberships;
    final String? businessId =
        _session.activeMembership?.businessId ??
        (memberships.length == 1 ? memberships.single.businessId : null);
    emit(
      state.copyWith(
        status: ContextSelectorStatus.choosing,
        memberships: memberships,
        businessId: businessId,
        branchId: _session.activeBranch?.id,
      ),
    );
  }

  void businessChosen(String businessId) => emit(
    ContextSelectorState(
      status: ContextSelectorStatus.choosing,
      memberships: state.memberships,
      businessId: businessId,
    ),
  );

  void branchChosen(String branchId) =>
      emit(state.copyWith(branchId: branchId));

  Future<void> confirm() async {
    final String? businessId = state.businessId;
    final String? branchId = state.branchId;
    if (businessId == null || branchId == null) return;
    emit(state.copyWith(status: ContextSelectorStatus.submitting));
    if (_session.activeMembership?.businessId != businessId) {
      final Result<BusinessProfile?> business = await _selectBusiness(
        businessId,
      );
      if (business case Failed<BusinessProfile?>(:final Failure failure)) {
        return _fail(failure);
      }
    }
    switch (await _selectBranch(branchId)) {
      case Success<void>():
        emit(state.copyWith(status: ContextSelectorStatus.done));
      case Failed<void>(:final Failure failure):
        _fail(failure);
    }
  }

  void _fail(Failure failure) => emit(
    state.copyWith(status: ContextSelectorStatus.failure, failure: failure),
  );
}

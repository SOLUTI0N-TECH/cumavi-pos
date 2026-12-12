import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/cash_session.dart';
import '../../domain/usecases/cash_movement_usecases.dart';

enum CashSessionsStatus { loading, ready, failure }

final class CashSessionsState extends Equatable {
  const CashSessionsState({
    this.status = CashSessionsStatus.loading,
    this.sessions = const <CashSession>[],
    this.nextCursor,
    this.isLoadingMore = false,
    this.failure,
  });

  final CashSessionsStatus status;

  /// Newest first.
  final List<CashSession> sessions;
  final String? nextCursor;
  final bool isLoadingMore;
  final Failure? failure;

  bool get hasMore => nextCursor != null;

  @override
  List<Object?> get props => <Object?>[
    status,
    sessions,
    nextCursor,
    isLoadingMore,
    failure,
  ];
}

/// "Historial de cierres" of the branch (`cash.view_all_sessions`).
class CashSessionsCubit extends Cubit<CashSessionsState> {
  CashSessionsCubit({required GetCashSessionPage getCashSessionPage})
    : _getCashSessionPage = getCashSessionPage,
      super(const CashSessionsState());

  final GetCashSessionPage _getCashSessionPage;

  Future<void> load() async {
    switch (await _getCashSessionPage(null)) {
      case Success<CashSessionPage>(:final CashSessionPage value):
        emit(
          CashSessionsState(
            status: CashSessionsStatus.ready,
            sessions: value.items,
            nextCursor: value.nextCursor,
          ),
        );
      case Failed<CashSessionPage>(:final failure):
        emit(
          CashSessionsState(
            status: CashSessionsStatus.failure,
            failure: failure,
          ),
        );
    }
  }

  Future<void> loadMore() async {
    if (!state.hasMore || state.isLoadingMore) return;
    emit(
      CashSessionsState(
        status: state.status,
        sessions: state.sessions,
        nextCursor: state.nextCursor,
        isLoadingMore: true,
      ),
    );
    final Result<CashSessionPage> result = await _getCashSessionPage(
      state.nextCursor,
    );
    if (isClosed) return;
    emit(
      CashSessionsState(
        status: state.status,
        sessions: <CashSession>[
          ...state.sessions,
          ...?result.valueOrNull?.items,
        ],
        // The last page has no cursor; a failure keeps it to retry.
        nextCursor: result is Success<CashSessionPage>
            ? result.value.nextCursor
            : state.nextCursor,
        failure: result.failureOrNull,
      ),
    );
  }
}

enum CashSessionDetailStatus { loading, ready, failure }

/// One close of the history, with what it moved.
class CashSessionDetailCubit extends Cubit<CashSessionDetailState> {
  CashSessionDetailCubit({
    required GetCashSession getCashSession,
    required this.sessionId,
  }) : _getCashSession = getCashSession,
       super(const CashSessionDetailState());

  final GetCashSession _getCashSession;
  final String sessionId;

  Future<void> load() async {
    final Result<CashSession> result = await _getCashSession(sessionId);
    emit(
      CashSessionDetailState(
        status: result is Success<CashSession>
            ? CashSessionDetailStatus.ready
            : CashSessionDetailStatus.failure,
        session: result.valueOrNull,
        failure: result.failureOrNull,
      ),
    );
  }
}

final class CashSessionDetailState extends Equatable {
  const CashSessionDetailState({
    this.status = CashSessionDetailStatus.loading,
    this.session,
    this.failure,
  });

  final CashSessionDetailStatus status;
  final CashSession? session;
  final Failure? failure;

  @override
  List<Object?> get props => <Object?>[status, session, failure];
}

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/utils/result.dart';
import '../domain/activity.dart';

enum ActivityStatus { loading, ready, failure }

final class ActivityState extends Equatable {
  const ActivityState({
    this.status = ActivityStatus.loading,
    this.filter = ActivityFilter.all,
    this.entries = const <ActivityEntry>[],
    this.nextCursor,
    this.isLoadingMore = false,
    this.failure,
  });

  final ActivityStatus status;
  final ActivityFilter filter;

  /// Newest first.
  final List<ActivityEntry> entries;
  final String? nextCursor;
  final bool isLoadingMore;
  final Failure? failure;

  bool get hasMore => nextCursor != null;

  @override
  List<Object?> get props => <Object?>[
    status,
    filter,
    entries,
    nextCursor,
    isLoadingMore,
    failure,
  ];
}

/// "Actividad" (`audit.view`): the log of the business, by type.
class ActivityCubit extends Cubit<ActivityState> {
  ActivityCubit({required GetActivityPage getActivityPage})
    : _getActivityPage = getActivityPage,
      super(const ActivityState());

  final GetActivityPage _getActivityPage;

  /// From the newest, with [filter] (the current one if omitted).
  Future<void> load({ActivityFilter? filter}) async {
    final ActivityFilter next = filter ?? state.filter;
    emit(ActivityState(filter: next));
    final Result<ActivityPage> result = await _getActivityPage((
      filter: next,
      cursor: null,
    ));
    // A chip tapped meanwhile wins.
    if (isClosed || state.filter != next) return;
    emit(switch (result) {
      Success<ActivityPage>(:final ActivityPage value) => ActivityState(
        status: ActivityStatus.ready,
        filter: next,
        entries: value.items,
        nextCursor: value.nextCursor,
      ),
      Failed<ActivityPage>(:final Failure failure) => ActivityState(
        status: ActivityStatus.failure,
        filter: next,
        failure: failure,
      ),
    });
  }

  Future<void> loadMore() async {
    if (!state.hasMore || state.isLoadingMore) return;
    final ActivityState before = state;
    emit(
      ActivityState(
        status: before.status,
        filter: before.filter,
        entries: before.entries,
        nextCursor: before.nextCursor,
        isLoadingMore: true,
      ),
    );
    final Result<ActivityPage> result = await _getActivityPage((
      filter: before.filter,
      cursor: before.nextCursor,
    ));
    if (isClosed || state.filter != before.filter) return;
    emit(
      ActivityState(
        status: before.status,
        filter: before.filter,
        entries: <ActivityEntry>[
          ...before.entries,
          ...?result.valueOrNull?.items,
        ],
        // The last page has no cursor; a failure keeps it to retry.
        nextCursor: result is Success<ActivityPage>
            ? result.value.nextCursor
            : before.nextCursor,
        failure: result.failureOrNull,
      ),
    );
  }
}

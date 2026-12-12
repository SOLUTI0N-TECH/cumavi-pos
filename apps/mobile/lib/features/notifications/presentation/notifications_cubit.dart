import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';
import '../domain/notifications.dart';

enum NotificationsStatus { loading, ready, failure }

final class NotificationsState extends Equatable {
  const NotificationsState({
    this.status = NotificationsStatus.loading,
    this.items = const <AppNotification>[],
    this.unreadCount = 0,
    this.nextCursor,
    this.loadingMore = false,
    this.failure,
  });

  final NotificationsStatus status;

  /// Newest first.
  final List<AppNotification> items;

  /// The bell's badge.
  final int unreadCount;
  final String? nextCursor;
  final bool loadingMore;
  final Failure? failure;

  bool get hasMore => nextCursor != null;

  NotificationsState copyWith({
    NotificationsStatus? status,
    List<AppNotification>? items,
    int? unreadCount,
    String? Function()? nextCursor,
    bool? loadingMore,
    Failure? failure,
  }) => NotificationsState(
    status: status ?? this.status,
    items: items ?? this.items,
    unreadCount: unreadCount ?? this.unreadCount,
    nextCursor: nextCursor == null ? this.nextCursor : nextCursor(),
    loadingMore: loadingMore ?? this.loadingMore,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    items,
    unreadCount,
    nextCursor,
    loadingMore,
    failure,
  ];
}

/// The bell of Inicio and its inbox. It reloads when something new arrives
/// ([refreshes]: the socket, a push with the app open, another business).
class NotificationsCubit extends Cubit<NotificationsState> {
  NotificationsCubit({
    required GetNotifications getNotifications,
    required MarkNotificationRead markRead,
    required MarkAllNotificationsRead markAllRead,
    Stream<void>? refreshes,
    DateTime Function()? clock,
  }) : _getNotifications = getNotifications,
       _markRead = markRead,
       _markAllRead = markAllRead,
       _clock = clock ?? DateTime.now,
       super(const NotificationsState()) {
    _refreshes = refreshes?.listen((_) => load());
  }

  final GetNotifications _getNotifications;
  final MarkNotificationRead _markRead;
  final MarkAllNotificationsRead _markAllRead;
  final DateTime Function() _clock;
  StreamSubscription<void>? _refreshes;

  Future<void> load() async {
    final Result<NotificationPage> result = await _getNotifications(null);
    if (isClosed) return;
    switch (result) {
      case Success<NotificationPage>(:final NotificationPage value):
        emit(
          NotificationsState(
            status: NotificationsStatus.ready,
            items: value.items,
            unreadCount: value.unreadCount,
            nextCursor: value.nextCursor,
          ),
        );
      case Failed<NotificationPage>(:final Failure failure):
        // Keep what was shown; the badge stays as it was.
        emit(
          state.copyWith(
            status: state.items.isEmpty ? NotificationsStatus.failure : null,
            failure: failure,
          ),
        );
    }
  }

  Future<void> loadMore() async {
    final String? cursor = state.nextCursor;
    if (cursor == null || state.loadingMore) return;
    emit(state.copyWith(loadingMore: true));
    final Result<NotificationPage> result = await _getNotifications(cursor);
    if (isClosed) return;
    switch (result) {
      case Success<NotificationPage>(:final NotificationPage value):
        emit(
          state.copyWith(
            items: <AppNotification>[...state.items, ...value.items],
            unreadCount: value.unreadCount,
            nextCursor: () => value.nextCursor,
            loadingMore: false,
          ),
        );
      case Failed<NotificationPage>(:final Failure failure):
        emit(state.copyWith(loadingMore: false, failure: failure));
    }
  }

  /// Marks [notification] read and returns where it leads.
  Future<NotificationTarget?> open(AppNotification notification) async {
    if (notification.isUnread) {
      emit(
        state.copyWith(
          items: <AppNotification>[
            for (final AppNotification n in state.items)
              n.id == notification.id ? n.read(_clock()) : n,
          ],
          unreadCount: state.unreadCount > 0 ? state.unreadCount - 1 : 0,
        ),
      );
      await _markRead(notification.id);
    }
    return notification.target;
  }

  Future<void> markAllRead() async {
    final DateTime now = _clock();
    emit(
      state.copyWith(
        items: <AppNotification>[
          for (final AppNotification n in state.items) n.read(now),
        ],
        unreadCount: 0,
      ),
    );
    await _markAllRead(const NoParams());
  }

  @override
  Future<void> close() async {
    await _refreshes?.cancel();
    return super.close();
  }
}

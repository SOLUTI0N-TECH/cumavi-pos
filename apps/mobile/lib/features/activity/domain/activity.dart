import 'package:equatable/equatable.dart';

import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';

/// One sensitive action of the business: who cancelled a sale, adjusted
/// stock, changed a role or failed a PIN (`GET /audit-logs`).
final class ActivityEntry extends Equatable {
  const ActivityEntry({
    required this.id,
    required this.action,
    required this.entity,
    required this.createdAt,
    this.entityId,
    this.data = const <String, Object?>{},
    this.userName,
  });

  final String id;

  /// `recurso.acción`, e.g. `sale.cancelled`.
  final String action;
  final String entity;
  final String? entityId;

  /// What the server saved with it (sale number, role name, reason…).
  final Map<String, Object?> data;

  /// `null` when the system did it or the account no longer exists.
  final String? userName;
  final DateTime createdAt;

  /// The most telling value of [data], shown under the sentence.
  String? get detail {
    final Object? number = data['number'];
    if (number is num) return '#${number.toInt().toString().padLeft(4, '0')}';
    for (final String key in <String>['name', 'email', 'reason']) {
      final Object? value = data[key];
      if (value is String && value.trim().isNotEmpty) return value;
    }
    return null;
  }

  @override
  List<Object?> get props => <Object?>[
    id,
    action,
    entity,
    entityId,
    data,
    userName,
    createdAt,
  ];
}

/// The chips of "Actividad"; each asks the server for some actions
/// (`recurso.*` takes all of a resource).
enum ActivityFilter {
  all(<String>[]),
  sales(<String>['sale.*']),
  cash(<String>['cash.*', 'cash_session.*']),
  inventory(<String>['stock.*', 'product.*']),
  purchases(<String>['purchase.*', 'supplier.*']),
  team(<String>['member.*', 'role.*']),
  access(<String>['auth.*']);

  const ActivityFilter(this.actions);

  final List<String> actions;

  bool matches(String action) =>
      actions.isEmpty ||
      actions.any(
        (String pattern) => pattern.endsWith('*')
            ? action.startsWith(pattern.substring(0, pattern.length - 1))
            : action == pattern,
      );
}

/// A page of the log, newest first; [nextCursor] continues it.
final class ActivityPage extends Equatable {
  const ActivityPage({required this.items, this.nextCursor});

  final List<ActivityEntry> items;
  final String? nextCursor;

  @override
  List<Object?> get props => <Object?>[items, nextCursor];
}

abstract interface class ActivityRepository {
  /// `permissionDenied` without `audit.view`.
  Future<Result<ActivityPage>> list({
    ActivityFilter filter = ActivityFilter.all,
    String? cursor,
  });
}

typedef ActivityQuery = ({ActivityFilter filter, String? cursor});

final class GetActivityPage implements UseCase<ActivityPage, ActivityQuery> {
  const GetActivityPage(this._repository);

  final ActivityRepository _repository;

  @override
  Future<Result<ActivityPage>> call(ActivityQuery input) =>
      _repository.list(filter: input.filter, cursor: input.cursor);
}

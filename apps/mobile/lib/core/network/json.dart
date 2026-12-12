/// JSON object as decoded by dio.
typedef Json = Map<String, Object?>;

/// Typed reads for API responses (mappers stay short and fail loudly when
/// the contract changes).
extension JsonRead on Json {
  String str(String key) => this[key]! as String;

  String? strOrNull(String key) => this[key] as String?;

  int integer(String key) => (this[key]! as num).toInt();

  int? integerOrNull(String key) => (this[key] as num?)?.toInt();

  /// Money and decimals (`12.5`).
  double number(String key) => (this[key]! as num).toDouble();

  double? numberOrNull(String key) => (this[key] as num?)?.toDouble();

  bool flag(String key) => this[key] == true;

  Json obj(String key) => this[key]! as Json;

  Json? objOrNull(String key) => this[key] as Json?;

  List<Json> list(String key) => <Json>[
    for (final Object? item
        in (this[key] as List<Object?>?) ?? const <Object?>[])
      item! as Json,
  ];

  List<String> strings(String key) => <String>[
    for (final Object? item
        in (this[key] as List<Object?>?) ?? const <Object?>[])
      item! as String,
  ];

  DateTime date(String key) => DateTime.parse(str(key)).toLocal();

  DateTime? dateOrNull(String key) {
    final String? value = strOrNull(key);
    return value == null ? null : DateTime.parse(value).toLocal();
  }
}

/// `List` response (`GET /payment-methods`).
List<Json> jsonList(Object? data) => <Json>[
  for (final Object? item in (data as List<Object?>?) ?? const <Object?>[])
    item! as Json,
];

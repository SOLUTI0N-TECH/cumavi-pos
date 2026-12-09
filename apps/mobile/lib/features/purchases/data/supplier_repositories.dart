import '../../../core/domain/bolivian_phone_number.dart';
import '../../../core/error/exceptions.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../../../core/utils/text_normalizer.dart';
import '../domain/suppliers.dart';

/// The demo suppliers, kept in memory with the backend's rules: a name
/// belongs to one supplier and the list hides the inactive ones.
final class InMemorySupplierRepository implements SupplierRepository {
  InMemorySupplierRepository({Duration? latency, DateTime? now})
    : _latency = latency ?? const Duration(milliseconds: 220) {
    final DateTime today = now ?? DateTime.now();
    _suppliers.addAll(<Supplier>[
      Supplier(
        id: 'supplier-1',
        name: 'Distribuidora Andina',
        nit: '1028457023',
        contactName: 'Rosa Quispe',
        phone: '71234500',
        email: 'ventas@andina.bo',
        address: 'Av. Buenos Aires 845, El Alto',
        createdAt: today.subtract(const Duration(days: 120)),
      ),
      Supplier(
        id: 'supplier-2',
        name: 'Importadora Illimani',
        nit: '3017264015',
        contactName: 'Carlos Mamani',
        phone: '76598011',
        createdAt: today.subtract(const Duration(days: 60)),
      ),
      Supplier(
        id: 'supplier-3',
        name: 'Lácteos del Valle',
        phone: '70011223',
        note: 'Entrega martes y viernes por la mañana.',
        createdAt: today.subtract(const Duration(days: 20)),
      ),
    ]);
  }

  final Duration _latency;
  final List<Supplier> _suppliers = <Supplier>[];
  int _sequence = 0;

  /// Suppliers per page, like the backend's default.
  static const int pageSize = 30;

  /// Synchronous lookup for the other demo repositories (purchases).
  Supplier? find(String id) {
    for (final Supplier supplier in _suppliers) {
      if (supplier.id == id) return supplier;
    }
    return null;
  }

  @override
  Future<Result<SupplierPage>> search({
    String query = '',
    int page = 1,
    bool includeInactive = false,
  }) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final String name = TextNormalizer.normalize(query);
    final List<Supplier> matches =
        _suppliers
            .where(
              (Supplier s) =>
                  (includeInactive || s.isActive) &&
                  (query.isEmpty ||
                      TextNormalizer.normalize(s.name).contains(name) ||
                      (s.nit?.contains(query) ?? false)),
            )
            .toList()
          ..sort((Supplier a, Supplier b) {
            if (a.isActive != b.isActive) return a.isActive ? -1 : 1;
            return TextNormalizer.normalize(a.name)
                .compareTo(TextNormalizer.normalize(b.name));
          });
    return SupplierPage(
      items: matches.skip((page - 1) * pageSize).take(pageSize).toList(),
      total: matches.length,
      page: page,
    );
  });

  @override
  Future<Result<Supplier>> getById(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    return _find(id);
  });

  @override
  Future<Result<Supplier>> create(SupplierDraft draft) => guardApi(() async {
    await Future<void>.delayed(_latency);
    _assertNameFree(draft.name);
    final Supplier supplier = _build(
      'supplier-new-${++_sequence}',
      draft,
      createdAt: DateTime.now(),
    );
    _suppliers.add(supplier);
    return supplier;
  });

  @override
  Future<Result<Supplier>> update(String id, SupplierDraft draft) => guardApi(
    () async {
      await Future<void>.delayed(_latency);
      final Supplier current = _find(id);
      _assertNameFree(draft.name, except: id);
      final Supplier updated = _build(id, draft, createdAt: current.createdAt);
      _suppliers[_suppliers.indexOf(current)] = updated;
      return updated;
    },
  );

  Supplier _find(String id) =>
      find(id) ??
      (throw const DataSourceException(FailureCode.supplierNotFound));

  void _assertNameFree(String name, {String? except}) {
    final String normalized = TextNormalizer.normalize(name);
    if (_suppliers.any(
      (Supplier s) =>
          s.id != except && TextNormalizer.normalize(s.name) == normalized,
    )) {
      throw const DataSourceException(FailureCode.supplierNameTaken);
    }
  }

  static Supplier _build(
    String id,
    SupplierDraft draft, {
    required DateTime createdAt,
  }) => Supplier(
    id: id,
    name: draft.name,
    nit: draft.nit,
    contactName: draft.contactName,
    phone: draft.phone,
    email: draft.email,
    address: draft.address,
    note: draft.note,
    isActive: draft.isActive,
    createdAt: createdAt,
  );
}

/// [SupplierRepository] against `/v1/suppliers` (business-wide).
final class RemoteSupplierRepository implements SupplierRepository {
  RemoteSupplierRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  @override
  Future<Result<SupplierPage>> search({
    String query = '',
    int page = 1,
    bool includeInactive = false,
  }) => guardApi(() async {
    final Json data = await _client.get(
      '/suppliers',
      query: <String, Object?>{
        if (query.isNotEmpty) 'q': query,
        if (includeInactive) 'includeInactive': true,
        'page': page,
      },
    ) as Json;
    return SupplierPage(
      items: <Supplier>[
        for (final Json item in data.list('items')) supplier(item),
      ],
      total: data.integerOrNull('total') ?? 0,
      page: data.integerOrNull('page') ?? page,
    );
  });

  @override
  Future<Result<Supplier>> getById(String id) => guardApi(
    () async => supplier(await _client.get('/suppliers/$id') as Json),
  );

  @override
  Future<Result<Supplier>> create(SupplierDraft draft) => guardApi(() async {
    final String id = ApiClient.newId();
    final Json data = await _client.post(
      '/suppliers',
      body: <String, Object?>{'id': id, ..._body(draft)},
      idempotencyKey: id,
    ) as Json;
    return supplier(data);
  });

  @override
  Future<Result<Supplier>> update(String id, SupplierDraft draft) =>
      guardApi(() async {
        final Json data = await _client.patch(
          '/suppliers/$id',
          body: <String, Object?>{..._body(draft), 'isActive': draft.isActive},
        ) as Json;
        return supplier(data);
      });

  /// Every field: `null` clears it on an edit.
  static Json _body(SupplierDraft draft) => <String, Object?>{
    'name': draft.name,
    'nit': draft.nit,
    'contactName': draft.contactName,
    'phone': draft.phone,
    'email': draft.email,
    'address': draft.address,
    'note': draft.note,
  };

  /// `SupplierDto` → [Supplier]; the phone comes as the national number.
  static Supplier supplier(Json json) {
    final String? phone = json.strOrNull('phone');
    return Supplier(
      id: json.str('id'),
      name: json.str('name'),
      nit: json.strOrNull('nit'),
      contactName: json.strOrNull('contactName'),
      phone: phone == null ? null : BolivianPhoneNumber.normalize(phone),
      email: json.strOrNull('email'),
      address: json.strOrNull('address'),
      note: json.strOrNull('note'),
      isActive: json['isActive'] != false,
      createdAt: json.date('createdAt'),
    );
  }
}

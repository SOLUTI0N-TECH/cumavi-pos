import '../../../core/domain/bolivian_phone_number.dart';
import '../../../core/error/exceptions.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../../../core/utils/text_normalizer.dart';
import '../../sales/data/api/sales_api_mappers.dart';
import '../../sales/data/datasources/sales_data_source.dart';
import '../../sales/domain/entities/sale.dart';
import '../../sales/domain/entities/sale_query.dart';
import '../domain/customers.dart';

/// The demo customers, kept in memory with the backend's rules: a phone
/// belongs to one customer and the totals come from the demo sales.
final class InMemoryCustomerRepository implements CustomerRepository {
  InMemoryCustomerRepository({
    required SalesDataSource sales,
    Duration? latency,
    DateTime? now,
  }) : _sales = sales,
       _latency = latency ?? const Duration(milliseconds: 220) {
    final DateTime today = now ?? DateTime.now();
    _customers.addAll(<Customer>[
      Customer(
        id: 'customer-1',
        name: 'María Flores',
        phone: '71234567',
        docType: CustomerDocType.ci,
        docNumber: '6543210',
        address: 'Av. Ballivián 1234, Calacoto',
        createdAt: today.subtract(const Duration(days: 90)),
      ),
      Customer(
        id: 'customer-2',
        name: 'Jorge Quispe',
        phone: '76543210',
        createdAt: today.subtract(const Duration(days: 40)),
        source: CustomerSource.onlineOrder,
      ),
      Customer(
        id: 'customer-3',
        name: 'Ferretería El Sol',
        email: 'compras@elsol.bo',
        docType: CustomerDocType.nit,
        docNumber: '1023456029',
        invoiceName: 'Ferretería El Sol SRL',
        note: 'Pide factura a nombre de la empresa.',
        createdAt: today.subtract(const Duration(days: 15)),
      ),
    ]);
  }

  final SalesDataSource _sales;
  final Duration _latency;
  final List<Customer> _customers = <Customer>[];
  int _sequence = 0;

  /// Customers per page, like the backend's default.
  static const int pageSize = 30;

  @override
  Future<Result<CustomerPage>> search({
    String query = '',
    int page = 1,
  }) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final String name = TextNormalizer.normalize(query);
    final String digits = query.replaceAll(RegExp(r'\D'), '');
    final List<Customer> matches =
        _customers
            .where(
              (Customer c) =>
                  query.isEmpty ||
                  TextNormalizer.normalize(c.name).contains(name) ||
                  (c.docNumber?.contains(query) ?? false) ||
                  (digits.length >= 3 && (c.phone?.contains(digits) ?? false)),
            )
            .toList()
          ..sort(
            (Customer a, Customer b) =>
                TextNormalizer.normalize(a.name)
                    .compareTo(TextNormalizer.normalize(b.name)),
          );
    final List<Customer> slice = matches
        .skip((page - 1) * pageSize)
        .take(pageSize)
        .toList();
    return CustomerPage(
      items: <Customer>[for (final Customer c in slice) await _withTotals(c)],
      total: matches.length,
      page: page,
    );
  });

  @override
  Future<Result<Customer>> getById(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    return _withTotals(_find(id));
  });

  @override
  Future<Result<Customer>> create(CustomerDraft draft) => guardApi(() async {
    await Future<void>.delayed(_latency);
    _assertPhoneFree(draft.phone);
    final Customer customer = _build(
      'customer-new-${++_sequence}',
      draft,
      createdAt: DateTime.now(),
    );
    _customers.add(customer);
    return customer;
  });

  @override
  Future<Result<Customer>> update(String id, CustomerDraft draft) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        final Customer current = _find(id);
        _assertPhoneFree(draft.phone, except: id);
        final Customer updated = _build(
          id,
          draft,
          createdAt: current.createdAt,
          source: current.source,
        );
        _customers[_customers.indexOf(current)] = updated;
        return _withTotals(updated);
      });

  @override
  Future<Result<void>> delete(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    _customers.remove(_find(id));
  });

  @override
  Future<Result<SalePage>> getSales(String id, {String? cursor}) =>
      guardApi(() async {
        _find(id);
        final List<Sale> sales = (await _salesOf(id))
          ..sort((Sale a, Sale b) => b.createdAt.compareTo(a.createdAt));
        return SalePage(items: sales);
      });

  Future<List<Sale>> _salesOf(String id) async => <Sale>[
    for (final Sale sale in await _sales.fetchSales())
      if (sale.customer?.id == id) sale,
  ];

  Future<Customer> _withTotals(Customer customer) async => _build(
    customer.id,
    customer.toDraft(),
    createdAt: customer.createdAt,
    source: customer.source,
    totals: totalsOf(await _salesOf(customer.id)),
  );

  Customer _find(String id) => _customers.firstWhere(
    (Customer c) => c.id == id,
    orElse: () => throw const DataSourceException(FailureCode.customerNotFound),
  );

  void _assertPhoneFree(String? phone, {String? except}) {
    if (phone == null) return;
    if (_customers.any((Customer c) => c.phone == phone && c.id != except)) {
      throw const DataSourceException(FailureCode.customerPhoneTaken);
    }
  }

  static Customer _build(
    String id,
    CustomerDraft draft, {
    required DateTime createdAt,
    CustomerSource source = CustomerSource.pos,
    CustomerTotals totals = const CustomerTotals(),
  }) => Customer(
    id: id,
    name: draft.name,
    phone: draft.phone,
    email: draft.email,
    docType: draft.docType,
    docNumber: draft.docNumber,
    invoiceName: draft.invoiceName,
    address: draft.address,
    note: draft.note,
    source: source,
    totals: totals,
    createdAt: createdAt,
  );
}

/// [CustomerRepository] against `/v1/customers` (business-wide, no branch).
final class RemoteCustomerRepository implements CustomerRepository {
  RemoteCustomerRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  /// Sales per page of a customer's history.
  static const int salesPageSize = 30;

  @override
  Future<Result<CustomerPage>> search({String query = '', int page = 1}) =>
      guardApi(() async {
        final Json data = await _client.get(
          '/customers',
          query: <String, Object?>{
            if (query.isNotEmpty) 'q': query,
            'page': page,
          },
        ) as Json;
        return CustomerPage(
          items: <Customer>[
            for (final Json item in data.list('items')) customer(item),
          ],
          total: data.integerOrNull('total') ?? 0,
          page: data.integerOrNull('page') ?? page,
        );
      });

  @override
  Future<Result<Customer>> getById(String id) => guardApi(
    () async => customer(await _client.get('/customers/$id') as Json),
  );

  @override
  Future<Result<Customer>> create(CustomerDraft draft) => guardApi(() async {
    final String id = ApiClient.newId();
    final Json data = await _client.post(
      '/customers',
      body: <String, Object?>{'id': id, ..._body(draft)},
      idempotencyKey: id,
    ) as Json;
    return customer(data);
  });

  @override
  Future<Result<Customer>> update(String id, CustomerDraft draft) =>
      guardApi(() async {
        final Json data =
            await _client.patch('/customers/$id', body: _body(draft)) as Json;
        return customer(data);
      });

  @override
  Future<Result<void>> delete(String id) =>
      guardApi(() => _client.delete('/customers/$id'));

  @override
  Future<Result<SalePage>> getSales(String id, {String? cursor}) =>
      guardApi(() async {
        final Json data = await _client.get(
          '/customers/$id/sales',
          query: <String, Object?>{'cursor': cursor, 'limit': salesPageSize},
        ) as Json;
        return SalePage(
          items: <Sale>[
            for (final Json item in data.list('items'))
              SalesApiMappers.sale(item),
          ],
          nextCursor: data.strOrNull('nextCursor'),
        );
      });

  /// Every field: `null` clears it on an edit.
  static Json _body(CustomerDraft draft) => <String, Object?>{
    'name': draft.name,
    'phone': draft.phone,
    'email': draft.email,
    'docType': draft.docType?.name,
    'docNumber': draft.docNumber,
    'invoiceName': draft.invoiceName,
    'address': draft.address,
    'note': draft.note,
  };

  /// `CustomerDto` → [Customer]; the phone comes as the national number.
  static Customer customer(Json json) {
    final Json totals = json.objOrNull('totals') ?? const <String, Object?>{};
    final String? phone = json.strOrNull('phone');
    return Customer(
      id: json.str('id'),
      name: json.str('name'),
      phone: phone == null ? null : BolivianPhoneNumber.normalize(phone),
      email: json.strOrNull('email'),
      docType: CustomerDocType.values.asNameMap()[json.strOrNull('docType')],
      docNumber: json.strOrNull('docNumber'),
      invoiceName: json.strOrNull('invoiceName'),
      address: json.strOrNull('address'),
      note: json.strOrNull('note'),
      source: json.strOrNull('source') == 'onlineOrder'
          ? CustomerSource.onlineOrder
          : CustomerSource.pos,
      totals: CustomerTotals(
        purchases: totals.integerOrNull('purchases') ?? 0,
        spent: totals.numberOrNull('spent') ?? 0,
        lastPurchaseAt: totals.dateOrNull('lastPurchaseAt'),
      ),
      createdAt: json.date('createdAt'),
    );
  }
}

import 'package:equatable/equatable.dart';

import '../../../core/domain/bolivian_phone_number.dart';
import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';
import '../../sales/domain/entities/sale.dart';
import '../../sales/domain/entities/sale_query.dart';

/// Identity document of a customer: carnet or tax id.
enum CustomerDocType { ci, nit }

/// How the customer got into the list.
enum CustomerSource { pos, onlineOrder }

/// What a customer bought: sales not cancelled, net of returns (CLI-R4).
final class CustomerTotals extends Equatable {
  const CustomerTotals({
    this.purchases = 0,
    this.spent = 0,
    this.lastPurchaseAt,
  });

  final int purchases;
  final double spent;
  final DateTime? lastPurchaseAt;

  @override
  List<Object?> get props => <Object?>[purchases, spent, lastPurchaseAt];
}

/// A customer of the business, shared by all its branches.
final class Customer extends Equatable {
  const Customer({
    required this.id,
    required this.name,
    required this.createdAt,
    this.phone,
    this.email,
    this.docType,
    this.docNumber,
    this.invoiceName,
    this.address,
    this.note,
    this.source = CustomerSource.pos,
    this.totals = const CustomerTotals(),
  });

  final String id;
  final String name;

  /// National number (`71234567`).
  final String? phone;
  final String? email;
  final CustomerDocType? docType;
  final String? docNumber;

  /// Business name for the receipt ("razón social").
  final String? invoiceName;
  final String? address;
  final String? note;
  final CustomerSource source;
  final CustomerTotals totals;
  final DateTime createdAt;

  /// "MF" for María Flores.
  String get initials => name
      .trim()
      .split(RegExp(r'\s+'))
      .where((String part) => part.isNotEmpty)
      .take(2)
      .map((String part) => part[0].toUpperCase())
      .join();

  /// What a sale keeps of them.
  SaleCustomer toSaleCustomer() => SaleCustomer(
    id: id,
    name: name,
    phone: phone,
    docNumber: docNumber,
    isNit: docType == CustomerDocType.nit,
    invoiceName: invoiceName,
  );

  /// The fields of the form, to edit them.
  CustomerDraft toDraft() => CustomerDraft(
    name: name,
    phone: phone,
    email: email,
    docType: docType,
    docNumber: docNumber,
    invoiceName: invoiceName,
    address: address,
    note: note,
  );

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    phone,
    email,
    docType,
    docNumber,
    invoiceName,
    address,
    note,
    source,
    totals,
    createdAt,
  ];
}

/// The fields of the customer form; only the name is required.
final class CustomerDraft extends Equatable {
  const CustomerDraft({
    required this.name,
    this.phone,
    this.email,
    this.docType,
    this.docNumber,
    this.invoiceName,
    this.address,
    this.note,
  });

  final String name;
  final String? phone;
  final String? email;
  final CustomerDocType? docType;
  final String? docNumber;
  final String? invoiceName;
  final String? address;
  final String? note;

  @override
  List<Object?> get props => <Object?>[
    name,
    phone,
    email,
    docType,
    docNumber,
    invoiceName,
    address,
    note,
  ];
}

/// One page of the list, by name.
final class CustomerPage extends Equatable {
  const CustomerPage({
    required this.items,
    required this.total,
    required this.page,
  });

  final List<Customer> items;

  /// Customers matching the search, in every page.
  final int total;
  final int page;

  @override
  List<Object?> get props => <Object?>[items, total, page];
}

/// The customers of the active business: in memory for the demo, the
/// backend's `/v1/customers` otherwise.
abstract interface class CustomerRepository {
  /// By name; [query] matches the name, the phone or the document.
  Future<Result<CustomerPage>> search({String query = '', int page = 1});

  Future<Result<Customer>> getById(String id);

  Future<Result<Customer>> create(CustomerDraft draft);

  Future<Result<Customer>> update(String id, CustomerDraft draft);

  /// Soft delete: their sales keep showing them.
  Future<Result<void>> delete(String id);

  /// Their sales in every branch, newest first.
  Future<Result<SalePage>> getSales(String id, {String? cursor});
}

typedef CustomerSearch = ({String query, int page});

final class SearchCustomers implements UseCase<CustomerPage, CustomerSearch> {
  const SearchCustomers(this._repository);

  final CustomerRepository _repository;

  @override
  Future<Result<CustomerPage>> call(CustomerSearch input) =>
      _repository.search(query: input.query.trim(), page: input.page);
}

final class GetCustomer implements UseCase<Customer, String> {
  const GetCustomer(this._repository);

  final CustomerRepository _repository;

  @override
  Future<Result<Customer>> call(String input) => _repository.getById(input);
}

/// A new customer (no [id]) or changes to one.
typedef CustomerSave = ({String? id, CustomerDraft draft});

final RegExp _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

/// "Guardar cliente" with the backend's rules (CLI-R1): a name of at least
/// two letters, an optional Bolivian mobile and a well formed email.
final class SaveCustomer implements UseCase<Customer, CustomerSave> {
  const SaveCustomer(this._repository);

  final CustomerRepository _repository;

  @override
  Future<Result<Customer>> call(CustomerSave input) async {
    final CustomerDraft draft = input.draft;
    final String name = _clean(draft.name) ?? '';
    if (name.length < 2) {
      return const Failed<Customer>(
        ValidationFailure(FailureCode.customerNameTooShort),
      );
    }
    final String? phone = _clean(draft.phone);
    if (phone != null && !BolivianPhoneNumber.isValidMobile(phone)) {
      return const Failed<Customer>(
        ValidationFailure(FailureCode.invalidMobileNumber),
      );
    }
    final String? email = _clean(draft.email)?.toLowerCase();
    if (email != null && !_email.hasMatch(email)) {
      return const Failed<Customer>(
        ValidationFailure(FailureCode.invalidEmail),
      );
    }
    final String? docNumber = _clean(draft.docNumber);
    final CustomerDraft clean = CustomerDraft(
      name: name,
      phone: phone == null ? null : BolivianPhoneNumber.normalize(phone),
      email: email,
      docType: docNumber == null ? null : draft.docType,
      docNumber: docNumber,
      invoiceName: _clean(draft.invoiceName),
      address: _clean(draft.address),
      note: _clean(draft.note),
    );
    return switch (input.id) {
      final String id => _repository.update(id, clean),
      null => _repository.create(clean),
    };
  }

  static String? _clean(String? value) {
    final String text = (value ?? '').trim().replaceAll(RegExp(r'\s+'), ' ');
    return text.isEmpty ? null : text;
  }
}

final class DeleteCustomer implements UseCase<void, String> {
  const DeleteCustomer(this._repository);

  final CustomerRepository _repository;

  @override
  Future<Result<void>> call(String input) => _repository.delete(input);
}

typedef CustomerSalesPage = ({String customerId, String? cursor});

final class GetCustomerSales implements UseCase<SalePage, CustomerSalesPage> {
  const GetCustomerSales(this._repository);

  final CustomerRepository _repository;

  @override
  Future<Result<SalePage>> call(CustomerSalesPage input) =>
      _repository.getSales(input.customerId, cursor: input.cursor);
}

/// Totals of [sales] the way the backend counts them (CLI-R4).
CustomerTotals totalsOf(Iterable<Sale> sales) {
  int purchases = 0;
  double spent = 0;
  DateTime? last;
  for (final Sale sale in sales) {
    if (sale.isCancelled) continue;
    purchases++;
    spent += sale.total - sale.refundedTotal;
    if (last == null || sale.createdAt.isAfter(last)) last = sale.createdAt;
  }
  return CustomerTotals(
    purchases: purchases,
    spent: (spent * 100).roundToDouble() / 100,
    lastPurchaseAt: last,
  );
}

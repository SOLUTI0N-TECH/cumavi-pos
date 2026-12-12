import 'package:equatable/equatable.dart';

import '../../../core/domain/bolivian_phone_number.dart';
import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';

/// Who the business buys from (compras.md, COM-R9): unique name, and
/// deactivated instead of deleted.
final class Supplier extends Equatable {
  const Supplier({
    required this.id,
    required this.name,
    required this.createdAt,
    this.nit,
    this.contactName,
    this.phone,
    this.email,
    this.address,
    this.note,
    this.isActive = true,
  });

  final String id;
  final String name;
  final String? nit;

  /// The person who takes the orders.
  final String? contactName;

  /// National number (`71234567`).
  final String? phone;
  final String? email;
  final String? address;
  final String? note;
  final bool isActive;
  final DateTime createdAt;

  /// "DA" for Distribuidora Andina.
  String get initials => name
      .trim()
      .split(RegExp(r'\s+'))
      .where((String part) => part.isNotEmpty)
      .take(2)
      .map((String part) => part[0].toUpperCase())
      .join();

  /// The fields of the form, to edit them.
  SupplierDraft toDraft() => SupplierDraft(
    name: name,
    nit: nit,
    contactName: contactName,
    phone: phone,
    email: email,
    address: address,
    note: note,
    isActive: isActive,
  );

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    nit,
    contactName,
    phone,
    email,
    address,
    note,
    isActive,
    createdAt,
  ];
}

/// The fields of the supplier form; only the name is required.
final class SupplierDraft extends Equatable {
  const SupplierDraft({
    required this.name,
    this.nit,
    this.contactName,
    this.phone,
    this.email,
    this.address,
    this.note,
    this.isActive = true,
  });

  final String name;
  final String? nit;
  final String? contactName;
  final String? phone;
  final String? email;
  final String? address;
  final String? note;
  final bool isActive;

  @override
  List<Object?> get props => <Object?>[
    name,
    nit,
    contactName,
    phone,
    email,
    address,
    note,
    isActive,
  ];
}

/// One page of the list, by name (active ones first).
final class SupplierPage extends Equatable {
  const SupplierPage({
    required this.items,
    required this.total,
    required this.page,
  });

  final List<Supplier> items;

  /// Suppliers matching the search, in every page.
  final int total;
  final int page;

  @override
  List<Object?> get props => <Object?>[items, total, page];
}

/// The suppliers of the active business: in memory for the demo, the
/// backend's `/v1/suppliers` otherwise.
abstract interface class SupplierRepository {
  /// By name; [query] matches the name or the NIT. Without
  /// [includeInactive], only the ones that can be picked.
  Future<Result<SupplierPage>> search({
    String query = '',
    int page = 1,
    bool includeInactive = false,
  });

  Future<Result<Supplier>> getById(String id);

  Future<Result<Supplier>> create(SupplierDraft draft);

  /// Also activates or deactivates it ([SupplierDraft.isActive]).
  Future<Result<Supplier>> update(String id, SupplierDraft draft);
}

typedef SupplierSearch = ({String query, int page, bool includeInactive});

final class SearchSuppliers implements UseCase<SupplierPage, SupplierSearch> {
  const SearchSuppliers(this._repository);

  final SupplierRepository _repository;

  @override
  Future<Result<SupplierPage>> call(SupplierSearch input) => _repository.search(
    query: input.query.trim(),
    page: input.page,
    includeInactive: input.includeInactive,
  );
}

/// A new supplier (no [id]) or changes to one.
typedef SupplierSave = ({String? id, SupplierDraft draft});

final RegExp _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

/// "Guardar proveedor" with the backend's rules: a name of at least two
/// letters, an optional Bolivian mobile and a well formed email.
final class SaveSupplier implements UseCase<Supplier, SupplierSave> {
  const SaveSupplier(this._repository);

  final SupplierRepository _repository;

  @override
  Future<Result<Supplier>> call(SupplierSave input) async {
    final SupplierDraft draft = input.draft;
    final String name = _clean(draft.name) ?? '';
    if (name.length < 2) {
      return const Failed<Supplier>(
        ValidationFailure(FailureCode.supplierNameTooShort),
      );
    }
    final String? phone = _clean(draft.phone);
    if (phone != null && !BolivianPhoneNumber.isValidMobile(phone)) {
      return const Failed<Supplier>(
        ValidationFailure(FailureCode.invalidMobileNumber),
      );
    }
    final String? email = _clean(draft.email)?.toLowerCase();
    if (email != null && !_email.hasMatch(email)) {
      return const Failed<Supplier>(
        ValidationFailure(FailureCode.invalidEmail),
      );
    }
    final SupplierDraft clean = SupplierDraft(
      name: name,
      nit: _clean(draft.nit),
      contactName: _clean(draft.contactName),
      phone: phone == null ? null : BolivianPhoneNumber.normalize(phone),
      email: email,
      address: _clean(draft.address),
      note: _clean(draft.note),
      isActive: draft.isActive,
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

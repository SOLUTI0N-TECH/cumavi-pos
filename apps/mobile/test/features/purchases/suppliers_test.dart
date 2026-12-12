import 'dart:convert';

import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/purchases/data/supplier_repositories.dart';
import 'package:cumavi_pos_mobile/features/purchases/domain/suppliers.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/suppliers_cubit.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

Map<String, Object?> supplierDto({
  String id = 'su1',
  String name = 'Distribuidora Andina',
  bool isActive = true,
}) => <String, Object?>{
  'id': id,
  'name': name,
  'nit': '1028457023',
  'contactName': 'Rosa Quispe',
  'phone': '71234500',
  'email': null,
  'address': null,
  'note': null,
  'isActive': isActive,
  'createdAt': '2026-09-01T12:00:00.000Z',
};

/// Records what reaches the repository.
final class _Recorder extends Fake implements SupplierRepository {
  SupplierDraft? created;
  ({String id, SupplierDraft draft})? updated;

  @override
  Future<Result<Supplier>> create(SupplierDraft draft) async {
    created = draft;
    return Success<Supplier>(RemoteSupplierRepository.supplier(supplierDto()));
  }

  @override
  Future<Result<Supplier>> update(String id, SupplierDraft draft) async {
    updated = (id: id, draft: draft);
    return Success<Supplier>(RemoteSupplierRepository.supplier(supplierDto()));
  }
}

void main() {
  group('SaveSupplier', () {
    late _Recorder repository;
    late SaveSupplier save;

    setUp(() {
      repository = _Recorder();
      save = SaveSupplier(repository);
    });

    test(
      'asks for a name of two letters, a mobile and a valid email',
      () async {
        Future<FailureCode?> codeOf(SupplierDraft draft) async =>
            (await save((id: null, draft: draft))).failureOrNull?.code;

        expect(
          await codeOf(const SupplierDraft(name: ' D ')),
          FailureCode.supplierNameTooShort,
        );
        expect(
          await codeOf(const SupplierDraft(name: 'Andina', phone: '2245678')),
          FailureCode.invalidMobileNumber,
        );
        expect(
          await codeOf(const SupplierDraft(name: 'Andina', email: 'ventas@')),
          FailureCode.invalidEmail,
        );
        expect(repository.created, isNull);
      },
    );

    test('cleans the fields', () async {
      await save((
        id: null,
        draft: const SupplierDraft(
          name: '  Distribuidora   Andina ',
          contactName: ' Rosa ',
          phone: '+591 71234500',
          email: ' Ventas@Andina.BO ',
          nit: '  ',
        ),
      ));

      expect(
        repository.created,
        const SupplierDraft(
          name: 'Distribuidora Andina',
          contactName: 'Rosa',
          phone: '71234500',
          email: 'ventas@andina.bo',
        ),
      );
    });

    test('with an id it edits (and can deactivate) that supplier', () async {
      await save((
        id: 'su1',
        draft: const SupplierDraft(name: 'Andina', isActive: false),
      ));
      expect(repository.updated?.id, 'su1');
      expect(repository.updated?.draft.isActive, isFalse);
      expect(repository.created, isNull);
    });
  });

  group('in the demo', () {
    late InMemorySupplierRepository repository;

    setUp(() {
      repository = InMemorySupplierRepository(latency: Duration.zero);
    });

    test('finds by name without accents and by NIT', () async {
      final SupplierPage byName = (await repository.search(query: 'lacteos'))
          .valueOrNull!;
      final SupplierPage byNit = (await repository.search(query: '3017'))
          .valueOrNull!;

      expect(byName.items.single.name, 'Lácteos del Valle');
      expect(byNit.items.single.name, 'Importadora Illimani');
    });

    test('a name belongs to one supplier', () async {
      final Result<Supplier> result = await repository.create(
        const SupplierDraft(name: 'distribuidora andina'),
      );
      expect(result.failureOrNull?.code, FailureCode.supplierNameTaken);
    });

    test('a deactivated supplier only shows with the inactive', () async {
      final Supplier andina = (await repository.getById('supplier-1'))
          .valueOrNull!;
      await repository.update(
        andina.id,
        const SupplierDraft(name: 'Distribuidora Andina', isActive: false),
      );

      final SupplierPage active = (await repository.search()).valueOrNull!;
      final SupplierPage all = (await repository.search(includeInactive: true))
          .valueOrNull!;

      expect(
        active.items.map((Supplier s) => s.id),
        isNot(contains(andina.id)),
      );
      expect(all.items.last.id, andina.id);
      expect(all.items.last.isActive, isFalse);
    });
  });

  group('against the API', () {
    test('searches by text, page and inactive, and maps', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          'items': <Object?>[supplierDto(isActive: false)],
          'total': 1,
          'page': 1,
          'limit': 30,
        }),
      );
      final RemoteSupplierRepository repository = RemoteSupplierRepository(
        client: await fakeClient(adapter),
      );

      final SupplierPage page = (await repository.search(
        query: 'and',
        includeInactive: true,
      )).valueOrNull!;

      final Supplier andina = page.items.single;
      expect(andina.contactName, 'Rosa Quispe');
      expect(andina.isActive, isFalse);
      expect(adapter.requests.single.uri.path, '/v1/suppliers');
      expect(adapter.requests.single.uri.queryParameters, <String, String>{
        'q': 'and',
        'includeInactive': 'true',
        'page': '1',
      });
    });

    test('creates with its own id as the idempotency key', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(supplierDto(), status: 201),
      );
      final RemoteSupplierRepository repository = RemoteSupplierRepository(
        client: await fakeClient(adapter),
      );

      await repository.create(
        const SupplierDraft(name: 'Distribuidora Andina', phone: '71234500'),
      );

      final RequestOptions request = adapter.requests.single;
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(request.data)) as Map<String, Object?>;
      expect(body['name'], 'Distribuidora Andina');
      expect(body['phone'], '71234500');
      expect(body.containsKey('isActive'), isFalse);
      expect(request.headers['Idempotency-Key'], body['id']);
    });

    test('edits with PATCH and sends isActive', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(supplierDto(isActive: false)),
      );
      final RemoteSupplierRepository repository = RemoteSupplierRepository(
        client: await fakeClient(adapter),
      );

      await repository.update(
        'su1',
        const SupplierDraft(name: 'Distribuidora Andina', isActive: false),
      );

      final RequestOptions request = adapter.requests.single;
      expect(request.method, 'PATCH');
      expect(request.uri.path, '/v1/suppliers/su1');
      expect((request.data as Map<String, Object?>)['isActive'], isFalse);
    });

    test('a taken name and an inactive supplier are conflicts', () async {
      for (final String code in <String>[
        'supplierNameTaken',
        'supplierInactive',
      ]) {
        final FakeAdapter adapter = FakeAdapter(
          (RequestOptions request) => json(409, <String, Object?>{
            'ok': false,
            'statusCode': 409,
            'code': code,
            'message': code,
          }),
        );
        final RemoteSupplierRepository repository = RemoteSupplierRepository(
          client: await fakeClient(adapter),
        );

        final Result<Supplier> result = await repository.create(
          const SupplierDraft(name: 'Distribuidora Andina'),
        );

        expect(result.failureOrNull, isA<ConflictFailure>());
        expect(result.failureOrNull?.code.name, code);
      }
    });
  });

  group('SuppliersCubit', () {
    test('the picker hides the inactive, the list shows them', () async {
      final InMemorySupplierRepository repository = InMemorySupplierRepository(
        latency: Duration.zero,
      );
      await repository.update(
        'supplier-3',
        const SupplierDraft(name: 'Lácteos del Valle', isActive: false),
      );
      final SearchSuppliers search = SearchSuppliers(repository);
      final SuppliersCubit picker = SuppliersCubit(searchSuppliers: search);
      final SuppliersCubit list = SuppliersCubit(
        searchSuppliers: search,
        includeInactive: true,
      );

      await picker.load();
      await list.load();

      expect(picker.state.status, SuppliersStatus.ready);
      expect(picker.state.total, 2);
      expect(list.state.total, 3);
      expect(list.state.hasMore, isFalse);

      await list.search('andina');
      expect(list.state.suppliers.single.name, 'Distribuidora Andina');
      await picker.close();
      await list.close();
    });
  });
}

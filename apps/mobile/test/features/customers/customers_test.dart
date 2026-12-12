import 'dart:convert';

import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_category.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_image.dart';
import 'package:cumavi_pos_mobile/features/customers/data/customer_repositories.dart';
import 'package:cumavi_pos_mobile/features/customers/domain/customers.dart';
import 'package:cumavi_pos_mobile/features/customers/presentation/customers_cubit.dart';
import 'package:cumavi_pos_mobile/features/sales/data/datasources/in_memory_sales_data_source.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/cart.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_draft.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_payment.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_query.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

Map<String, Object?> customerDto({
  String id = 'cu1',
  String name = 'María Flores',
  String? phone = '71234567',
}) => <String, Object?>{
  'id': id,
  'name': name,
  'phone': phone,
  'email': null,
  'docType': 'nit',
  'docNumber': '1023456029',
  'invoiceName': 'Flores SRL',
  'address': null,
  'note': null,
  'source': 'onlineOrder',
  'totals': <String, Object?>{
    'purchases': 3,
    'spent': 412.5,
    'lastPurchaseAt': '2026-10-16T15:20:00.000Z',
  },
  'createdAt': '2026-09-01T12:00:00.000Z',
};

/// Records what reaches the repository.
final class _Recorder extends Fake implements CustomerRepository {
  CustomerDraft? created;
  ({String id, CustomerDraft draft})? updated;

  @override
  Future<Result<Customer>> create(CustomerDraft draft) async {
    created = draft;
    return Success<Customer>(RemoteCustomerRepository.customer(customerDto()));
  }

  @override
  Future<Result<Customer>> update(String id, CustomerDraft draft) async {
    updated = (id: id, draft: draft);
    return Success<Customer>(RemoteCustomerRepository.customer(customerDto()));
  }
}

final Product _cap = Product(
  id: 'p-cap',
  name: 'Gorra',
  category: const ProductCategory(id: 'c', name: 'Accesorios'),
  salePrice: 84,
  costPrice: 40,
  stockQuantity: 5,
  images: const <ProductImage>[],
  createdAt: DateTime(2026),
);

void main() {
  group('SaveCustomer', () {
    late _Recorder repository;
    late SaveCustomer save;

    setUp(() {
      repository = _Recorder();
      save = SaveCustomer(repository);
    });

    test(
      'asks for a name of two letters, a mobile and a valid email',
      () async {
        Future<FailureCode?> codeOf(CustomerDraft draft) async =>
            (await save((id: null, draft: draft))).failureOrNull?.code;

        expect(
          await codeOf(const CustomerDraft(name: ' M ')),
          FailureCode.customerNameTooShort,
        );
        expect(
          await codeOf(const CustomerDraft(name: 'María', phone: '2245678')),
          FailureCode.invalidMobileNumber,
        );
        expect(
          await codeOf(const CustomerDraft(name: 'María', email: 'maria@')),
          FailureCode.invalidEmail,
        );
        expect(repository.created, isNull);
      },
    );

    test('cleans the fields; a type without a number is dropped', () async {
      await save((
        id: null,
        draft: const CustomerDraft(
          name: '  María   Flores ',
          phone: '+591 71234567',
          email: ' Maria@Mail.com ',
          docType: CustomerDocType.nit,
          docNumber: '  ',
          address: '',
        ),
      ));

      expect(
        repository.created,
        const CustomerDraft(
          name: 'María Flores',
          phone: '71234567',
          email: 'maria@mail.com',
        ),
      );
    });

    test('with an id it edits that customer', () async {
      await save((id: 'cu1', draft: const CustomerDraft(name: 'María')));
      expect(repository.updated?.id, 'cu1');
      expect(repository.created, isNull);
    });
  });

  group('in the demo', () {
    late InMemorySalesDataSource sales;
    late InMemoryCustomerRepository repository;

    setUp(() {
      sales = InMemorySalesDataSource(latency: Duration.zero);
      repository = InMemoryCustomerRepository(
        sales: sales,
        latency: Duration.zero,
      );
    });

    test('finds by name without accents, by phone and by document', () async {
      Future<List<String>> names(String query) async => <String>[
        for (final Customer c in (await repository.search(
          query: query,
        )).valueOrNull!.items)
          c.name,
      ];

      expect(await names('maria'), <String>['María Flores']);
      expect(await names('76543'), <String>['Jorge Quispe']);
      expect(await names('1023456029'), <String>['Ferretería El Sol']);
      expect((await repository.search()).valueOrNull!.total, 3);
    });

    test('a phone belongs to one customer', () async {
      final Result<Customer> taken = await repository.create(
        const CustomerDraft(name: 'Otra María', phone: '71234567'),
      );
      expect(taken.failureOrNull?.code, FailureCode.customerPhoneTaken);
    });

    test('their totals and history come from their sales', () async {
      final Customer maria = (await repository.getById('customer-1'))
          .valueOrNull!;
      await sales.insertSale(
        'sale-maria',
        SaleDraft(
          cart: const Cart.empty().addProduct(_cap).addProduct(_cap),
          payments: const <SalePayment>[
            SalePayment(method: DemoPaymentMethods.cash, amount: 168),
          ],
          customer: maria.toSaleCustomer(),
        ),
        cashierName: 'Carla',
      );

      final Customer after = (await repository.getById('customer-1'))
          .valueOrNull!;
      final SalePage history = (await repository.getSales('customer-1'))
          .valueOrNull!;

      expect(after.totals.purchases, 1);
      expect(after.totals.spent, 168);
      expect(history.items.single.customer?.name, 'María Flores');
    });
  });

  group('against the API', () {
    test('searches by text and page, and maps the customer', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          'items': <Object?>[customerDto()],
          'total': 31,
          'page': 2,
          'limit': 30,
        }),
      );
      final RemoteCustomerRepository repository = RemoteCustomerRepository(
        client: await fakeClient(adapter),
      );

      final CustomerPage page = (await repository.search(
        query: 'mar',
        page: 2,
      )).valueOrNull!;

      final Customer maria = page.items.single;
      expect(page.total, 31);
      expect(maria.docType, CustomerDocType.nit);
      expect(maria.source, CustomerSource.onlineOrder);
      expect(maria.totals.spent, 412.5);
      expect(maria.toSaleCustomer().isNit, isTrue);
      expect(adapter.requests.single.uri.path, '/v1/customers');
      expect(adapter.requests.single.uri.queryParameters, <String, String>{
        'q': 'mar',
        'page': '2',
      });
    });

    test('creates with its own id as the idempotency key', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(customerDto(), status: 201),
      );
      final RemoteCustomerRepository repository = RemoteCustomerRepository(
        client: await fakeClient(adapter),
      );

      await repository.create(
        const CustomerDraft(name: 'María Flores', phone: '71234567'),
      );

      final RequestOptions request = adapter.requests.single;
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(request.data)) as Map<String, Object?>;
      expect(body['name'], 'María Flores');
      expect(body['phone'], '71234567');
      expect(body['id'], isNotNull);
      expect(request.headers['Idempotency-Key'], body['id']);
    });

    test('a taken phone is a conflict', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => json(409, <String, Object?>{
          'ok': false,
          'statusCode': 409,
          'code': 'customerPhoneTaken',
          'message': 'Phone taken',
        }),
      );
      final RemoteCustomerRepository repository = RemoteCustomerRepository(
        client: await fakeClient(adapter),
      );

      final Failure? failure = (await repository.create(
        const CustomerDraft(name: 'María'),
      )).failureOrNull;
      expect(failure, isA<ConflictFailure>());
      expect(failure?.code, FailureCode.customerPhoneTaken);
    });

    test('reads their sales with the customer on each', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          'items': <Object?>[_saleDto()],
          'nextCursor': 'next',
        }),
      );
      final RemoteCustomerRepository repository = RemoteCustomerRepository(
        client: await fakeClient(adapter),
      );

      final SalePage page = (await repository.getSales(
        'cu1',
        cursor: 'abc',
      )).valueOrNull!;

      final SaleCustomer? customer = page.items.single.customer;
      expect(customer?.name, 'María Flores');
      expect(customer?.isNit, isTrue);
      expect(page.nextCursor, 'next');
      expect(adapter.requests.single.uri.path, '/v1/customers/cu1/sales');
      expect(adapter.requests.single.uri.queryParameters['cursor'], 'abc');
    });
  });

  group('CustomersCubit', () {
    test('searches, then loads the next page', () async {
      final InMemoryCustomerRepository repository = InMemoryCustomerRepository(
        sales: InMemorySalesDataSource(latency: Duration.zero),
        latency: Duration.zero,
      );
      final CustomersCubit cubit = CustomersCubit(
        searchCustomers: SearchCustomers(repository),
      );
      addTearDown(cubit.close);

      await cubit.load();
      expect(cubit.state.status, CustomersStatus.ready);
      expect(cubit.state.customers, hasLength(3));
      expect(cubit.state.hasMore, isFalse);

      await cubit.search('sol');
      expect(cubit.state.query, 'sol');
      expect(cubit.state.customers.map((Customer c) => c.name), <String>[
        'Ferretería El Sol',
      ]);
    });
  });
}

Map<String, Object?> _saleDto() => <String, Object?>{
  'id': 's1',
  'number': 19,
  'displayNumber': '#0019',
  'branchId': 'c2',
  'channel': 'pos',
  'status': 'completed',
  'soldAt': '2026-10-16T15:20:00.000Z',
  'cashier': <String, Object?>{'id': 'u1', 'name': 'Ana Choque'},
  'customerId': 'cu1',
  'customer': <String, Object?>{
    'id': 'cu1',
    'name': 'María Flores',
    'phone': '71234567',
    'docType': 'nit',
    'docNumber': '1023456029',
    'invoiceName': 'Flores SRL',
  },
  'discount': 0,
  'total': 84,
  'lines': <Object?>[
    <String, Object?>{
      'id': 'sl1',
      'productId': 'p-cap',
      'variantId': null,
      'productName': 'Gorra',
      'variantLabel': null,
      'unitPrice': 84,
      'quantity': 1,
      'lineTotal': 84,
      'returnableQuantity': 1,
    },
  ],
  'payments': <Object?>[
    <String, Object?>{
      'method': <String, Object?>{
        'id': 'pm-cash',
        'name': 'Efectivo',
        'type': 'cash',
        'isCash': true,
      },
      'amount': 84,
    },
  ],
  'returns': <Object?>[],
};

import 'dart:io';

import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/usecases/use_case.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/services/photo_capturer.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/data/in_memory_payment_method_repository.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/data/remote_payment_method_repository.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/domain/repositories/payment_method_repository.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/domain/usecases/payment_method_usecases.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/presentation/cubit/payment_methods_cubit.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/cart.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_draft.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/cubit/checkout_cubit.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

Map<String, Object?> methodDto({
  String id = 'm1',
  String name = 'QR Banco Unión',
  String type = 'qr',
  bool isActive = true,
}) => <String, Object?>{
  'id': id,
  'name': name,
  'type': type,
  'isCash': type == 'cash',
  'isActive': isActive,
  'showOnline': true,
  'requiresReference': false,
  'details': null,
  'qrUrl': null,
  'sortOrder': 1,
};

final class _NoSale extends Fake implements UseCase<Sale, SaleDraft> {}

String _route(RequestOptions request) =>
    '${request.method} ${request.uri.path.replaceFirst('/v1', '')}';

void main() {
  group('in memory', () {
    late PaymentMethodRepository repository;

    setUp(
      () =>
          repository = InMemoryPaymentMethodRepository(latency: Duration.zero),
    );

    FailureCode? codeOf(Result<Object?> result) => result.failureOrNull?.code;

    test(
      'names are 2 to 40 characters and unique; cash is not created',
      () async {
        final CreatePaymentMethod create = CreatePaymentMethod(repository);

        expect(
          codeOf(
            await create(
              const PaymentMethodDraft(type: PaymentMethodType.qr, name: ' Q '),
            ),
          ),
          FailureCode.paymentMethodNameInvalid,
        );
        expect(
          codeOf(
            await create(
              const PaymentMethodDraft(type: PaymentMethodType.qr, name: 'qr'),
            ),
          ),
          FailureCode.paymentMethodNameTaken,
        );
        expect(
          codeOf(
            await create(
              const PaymentMethodDraft(
                type: PaymentMethodType.cash,
                name: 'Caja chica',
              ),
            ),
          ),
          FailureCode.validationFailed,
        );

        final PaymentMethod created = (await create(
          const PaymentMethodDraft(
            type: PaymentMethodType.qr,
            name: ' QR Banco Unión ',
            details: '  ',
          ),
        )).valueOrNull!;
        expect(created.name, 'QR Banco Unión');
        expect(created.details, isNull);
        expect(
          (await GetPaymentMethods(repository)(false)).valueOrNull!.last.id,
          created.id,
        );
      },
    );

    test('one method always stays active', () async {
      final UpdatePaymentMethod update = UpdatePaymentMethod(repository);
      final List<PaymentMethod> methods =
          (await repository.getMethods()).valueOrNull!;
      for (final PaymentMethod method in methods.skip(1)) {
        await update((
          id: method.id,
          changes: const PaymentMethodChanges(isActive: false),
        ));
      }

      expect(
        codeOf(
          await update((
            id: methods.first.id,
            changes: const PaymentMethodChanges(isActive: false),
          )),
        ),
        FailureCode.paymentMethodRequired,
      );
      expect((await repository.getMethods()).valueOrNull, hasLength(1));
      expect(
        (await repository.getMethods(includeInactive: true)).valueOrNull,
        hasLength(4),
      );
    });

    test('the screen cubit reorders and can be undone by the store', () async {
      final PaymentMethodsCubit cubit = PaymentMethodsCubit(
        getPaymentMethods: GetPaymentMethods(repository),
        createPaymentMethod: CreatePaymentMethod(repository),
        updatePaymentMethod: UpdatePaymentMethod(repository),
        reorderPaymentMethods: ReorderPaymentMethods(repository),
        uploadQr: UploadPaymentMethodQr(repository),
        pickImage: (PhotoSource _) async =>
            const Success<String?>('/tmp/qr.png'),
      );
      await cubit.load();

      // QR goes first.
      await cubit.reorder(1, 0);
      expect(cubit.state.active.map((PaymentMethod m) => m.name), <String>[
        'QR',
        'Efectivo',
        'Tarjeta',
        'Transferencia',
      ]);
      expect((await repository.getMethods()).valueOrNull!.first.name, 'QR');

      await cubit.activeChanged(cubit.state.active.last, active: false);
      expect(cubit.state.inactive.single.name, 'Transferencia');

      expect(
        await cubit.uploadQr(cubit.state.active.first, PhotoSource.camera),
        isTrue,
      );
      expect(cubit.state.active.first.qrUrl, '/tmp/qr.png');
      await cubit.close();
    });

    test(
      'the checkout offers the active methods, starting with cash',
      () async {
        await UpdatePaymentMethod(repository)((
          id: DemoPaymentMethods.card.id,
          changes: const PaymentMethodChanges(isActive: false),
        ));
        final CheckoutCubit cubit = CheckoutCubit(
          registerSale: _NoSale(),
          getPaymentMethods: GetPaymentMethods(repository),
          cart: const Cart(),
        );
        await cubit.load();

        expect(cubit.state.methods.map((PaymentMethod m) => m.name), <String>[
          'Efectivo',
          'QR',
          'Transferencia',
        ]);
        expect(cubit.state.paymentMethod.isCash, isTrue);
        await cubit.close();
      },
    );
  });

  group('against the API', () {
    late Directory dir;

    setUpAll(() => dir = Directory.systemTemp.createTempSync('cumavi-qr'));
    // Windows may still hold the uploaded file for a moment.
    tearDownAll(() {
      try {
        dir.deleteSync(recursive: true);
      } on FileSystemException {
        // The system cleans its temp folder.
      }
    });

    Future<(RemotePaymentMethodRepository, FakeAdapter)> repositoryWith(
      Object? Function(String route) data,
    ) async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(data(_route(request))),
      );
      return (
        RemotePaymentMethodRepository(client: await fakeClient(adapter)),
        adapter,
      );
    }

    test('maps PaymentMethodDto, unknown kinds as other', () async {
      final (
        RemotePaymentMethodRepository repository,
        FakeAdapter adapter,
      ) = await repositoryWith(
        (_) => <Object?>[
          methodDto(id: 'c', name: 'Efectivo', type: 'cash'),
          methodDto(id: 't', name: 'Transferencia', type: 'bankTransfer'),
          methodDto(id: 'x', name: 'Cripto', type: 'crypto', isActive: false),
        ],
      );

      final List<PaymentMethod> methods = (await repository.getMethods(
        includeInactive: true,
      )).valueOrNull!;

      expect(methods.first.isCash, isTrue);
      expect(methods[1].type, PaymentMethodType.bankTransfer);
      expect(methods.last.type, PaymentMethodType.other);
      expect(methods.last.isActive, isFalse);
      expect(adapter.requests.single.uri.queryParameters, <String, String>{
        'includeInactive': 'true',
      });
    });

    test('creates, changes, orders and uploads the QR', () async {
      final (
        RemotePaymentMethodRepository repository,
        FakeAdapter adapter,
      ) = await repositoryWith(
        (String route) =>
            route == 'PUT /payment-methods/order' ? null : methodDto(),
      );
      final String qr = (File(
        '${dir.path}/qr.png',
      )..writeAsBytesSync(<int>[1])).path;

      await repository.create(
        const PaymentMethodDraft(
          type: PaymentMethodType.bankTransfer,
          name: 'Transferencia BNB',
          requiresReference: true,
        ),
      );
      await repository.update(
        'm1',
        PaymentMethodChanges(isActive: false, details: () => null),
      );
      await repository.reorder(<String>['m2', 'm1']);
      await repository.uploadQr('m1', qr);

      expect(adapter.requests.map(_route), <String>[
        'POST /payment-methods',
        'PATCH /payment-methods/m1',
        'PUT /payment-methods/order',
        'POST /payment-methods/m1/qr',
      ]);
      expect(adapter.requests[0].data, <String, Object?>{
        'type': 'bankTransfer',
        'name': 'Transferencia BNB',
        'showOnline': true,
        'requiresReference': true,
        'details': null,
      });
      expect(adapter.requests[1].data, <String, Object?>{
        'isActive': false,
        'details': null,
      });
      expect(adapter.requests[2].data, <String, Object?>{
        'ids': <String>['m2', 'm1'],
      });
      expect(adapter.requests[3].data, isA<FormData>());
    });
  });
}

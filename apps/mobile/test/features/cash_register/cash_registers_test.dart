import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/usecases/use_case.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/cash_register/data/datasources/in_memory_cash_register_data_source.dart';
import 'package:cumavi_pos_mobile/features/cash_register/data/repositories/cash_register_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_close_summary.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_register.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_session.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/repositories/cash_register_repository.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/usecases/cash_register_usecases.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/usecases/open_cash_session.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/cubit/cash_register_cubit.dart';
import 'package:cumavi_pos_mobile/features/sales/data/datasources/in_memory_sales_data_source.dart';
import 'package:cumavi_pos_mobile/features/sales/data/repositories/sales_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/daily_sales_summary.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/repositories/sales_repository.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/session.dart';

void main() {
  late InMemorySessionStore session;
  late SalesRepository sales;
  late CashRegisterRepository cash;

  void build({List<Membership>? memberships}) {
    session = InMemorySessionStore(memberships: memberships);
    sales = SalesRepositoryImpl(
      dataSource: InMemorySalesDataSource(latency: Duration.zero),
      sessionRepository: session,
    );
    cash = CashRegisterRepositoryImpl(
      dataSource: InMemoryCashRegisterDataSource(latency: Duration.zero),
      sessionRepository: session,
      salesRepository: sales,
    );
  }

  setUp(build);

  FailureCode? codeOf(Result<Object?> result) => result.failureOrNull?.code;

  test(
    'the branch has two registers; the demo works with the open one',
    () async {
      final List<CashRegister> registers =
          (await cash.getRegisters()).valueOrNull!;

      expect(registers.map((CashRegister r) => r.name), <String>[
        'Caja 1',
        'Caja 2',
      ]);
      expect(registers.first.openSession?.openedByName, 'Carla Mamani');
      expect(registers.last.isOpen, isFalse);
      expect(cash.selectedRegisterId, 'register-1');
      expect(
        (await cash.getCurrentSession()).valueOrNull?.cashRegisterName,
        'Caja 1',
      );
    },
  );

  test('two registers can be open at once, each only once', () async {
    final CashSession? second = (await SelectCashRegister(cash)('register-2'))
        .valueOrNull;
    expect(second, isNull);

    final CashSession opened = (await OpenCashSession(cash)(100)).valueOrNull!;
    expect(opened.cashRegisterName, 'Caja 2');
    expect(opened.openedByName, 'Carla Mamani');
    expect(
      (await cash.getRegisters()).valueOrNull!.every(
        (CashRegister r) => r.isOpen,
      ),
      isTrue,
    );

    cash.selectRegister('register-1');
    expect(
      codeOf(await OpenCashSession(cash)(50)),
      FailureCode.cashSessionAlreadyOpen,
    );
  });

  test('the close expects the float plus the net cash sales', () async {
    final CashCloseSummary summary =
        (await cash.getCloseSummary()).valueOrNull!;
    final DailySalesSummary sold = (await sales.getSummarySince(
      summary.session.openedAt,
    )).valueOrNull!;

    expect(summary.isBlind, isFalse);
    expect(summary.expectedAmount, 200 + sold.cashTotal);
    expect(summary.differenceFor(summary.expectedAmount! - 10), -10);

    final CashSession closed = (await cash.closeSession(
      CloseCashSessionInput(countedAmount: summary.expectedAmount! - 10),
    )).valueOrNull!;
    expect(closed.difference, -10);
    expect(closed.closedByName, 'Carla Mamani');
    expect((await cash.hasOpenSession()).valueOrNull, isFalse);
  });

  test(
    'a cashier closes blind, and the close still keeps the difference',
    () async {
      build(memberships: const <Membership>[demoCashier]);
      cash.selectRegister('register-1');

      final CashCloseSummary summary =
          (await cash.getCloseSummary()).valueOrNull!;
      expect(summary.isBlind, isTrue);
      expect(summary.differenceFor(150), isNull);

      final CashSession closed = (await cash.closeSession(
        const CloseCashSessionInput(countedAmount: 150),
      )).valueOrNull!;
      expect(closed.expectedAmount, isNotNull);
      expect(closed.difference, 150 - closed.expectedAmount!);
    },
  );

  test('registers: names are unique and an open one stays on', () async {
    final CreateCashRegister create = CreateCashRegister(cash);
    final UpdateCashRegister update = UpdateCashRegister(cash);

    expect(codeOf(await create(' a ')), FailureCode.cashRegisterNameInvalid);
    expect(codeOf(await create('caja 2')), FailureCode.cashRegisterNameTaken);
    expect((await create('Caja 3')).valueOrNull?.name, 'Caja 3');
    expect(
      codeOf(await update((id: 'register-1', name: null, isActive: false))),
      FailureCode.cashSessionHasPendingWork,
    );
    expect(
      (await update((id: 'register-2', name: 'Caja rápida', isActive: false)))
          .valueOrNull
          ?.isActive,
      isFalse,
    );
  });

  test('the drawer cubit keeps the choice and can switch registers', () async {
    final CashRegisterCubit cubit = CashRegisterCubit(
      getCashRegisters: GetCashRegisters(cash),
      selectCashRegister: SelectCashRegister(cash),
      openCashSession: OpenCashSession(cash),
    );
    await cubit.load();
    expect(cubit.state.isOpen, isTrue);
    expect(cubit.state.canSwitchRegister, isTrue);

    await cubit.changeRegister();
    expect(cubit.state.isOpen, isFalse);
    expect(cubit.state.selectedRegisterId, isNull);

    await cubit.selectRegister('register-2');
    expect(await cubit.open(80), isTrue);
    expect(cubit.state.session?.cashRegisterName, 'Caja 2');

    await cubit.close();
  });

  test('alone, the only active register is chosen', () async {
    session.selectCashRegister(null);
    await UpdateCashRegister(cash)((
      id: 'register-2',
      name: null,
      isActive: false,
    ));
    final CashRegisterCubit cubit = CashRegisterCubit(
      getCashRegisters: GetCashRegisters(cash),
      selectCashRegister: SelectCashRegister(cash),
      openCashSession: OpenCashSession(cash),
    );
    await cubit.load();

    expect(cubit.state.selectedRegisterId, 'register-1');
    expect(cubit.state.canSwitchRegister, isFalse);
    expect(
      (await GetCashRegisters(cash)(const NoParams())).valueOrNull?.selectedId,
      'register-1',
    );
    await cubit.close();
  });
}

import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/features/transfers/domain/entities/stock_transfer.dart';
import 'package:cumavi_pos_mobile/features/transfers/domain/repositories/transfer_repository.dart';
import 'package:cumavi_pos_mobile/features/transfers/presentation/cubit/transfer_detail_cubit.dart';
import 'package:cumavi_pos_mobile/features/transfers/presentation/cubit/transfers_cubit.dart';
import 'package:cumavi_pos_mobile/features/transfers/presentation/screens/transfer_detail_screen.dart';
import 'package:cumavi_pos_mobile/features/transfers/presentation/screens/transfers_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:intl/date_symbol_data_local.dart';

import '../../helpers/load_app_fonts.dart';
import '../../helpers/session.dart';

void main() {
  setUpAll(loadAppFonts);

  setUp(() async {
    await GetIt.instance.reset();
    await initializeDateFormatting('es');
    configureDependencies(deviceServices: DeviceServices.demo);
  });

  Future<void> pump(WidgetTester tester, Widget home) async {
    tester.view
      ..physicalSize = const Size(1170, 2532)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.bolivianSpanish,
        supportedLocales: AppLocalizations.supportedLocales,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        home: withSession(home),
      ),
    );
    await settle(tester);
  }

  testWidgets('lists what is on its way and what was sent', (
    WidgetTester tester,
  ) async {
    final List<StockTransfer> opened = <StockTransfer>[];
    await pump(
      tester,
      BlocProvider<TransfersCubit>(
        create: (_) => injector<TransfersCubit>(),
        child: TransfersScreen(
          onBack: () {},
          onOpenTransfer: opened.add,
          onNewTransfer: () {},
        ),
      ),
    );

    expect(find.text('TR-0002'), findsOneWidget);
    expect(find.text('Desde Miraflores'), findsOneWidget);
    expect(find.text('En camino'), findsOneWidget);

    await tester.tap(find.text('Enviadas'));
    await settle(tester);
    expect(find.text('TR-0001'), findsOneWidget);
    expect(find.text('Hacia Miraflores'), findsOneWidget);

    await tester.tap(find.text('TR-0001'));
    expect(opened.single.displayNumber, 'TR-0001');
  });

  testWidgets('receiving with one unit missing records the shortage', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      BlocProvider<TransferDetailCubit>(
        create: (_) => injector<TransferDetailCubit>(param1: 'transfer-seed-2'),
        child: TransferDetailScreen(onBack: () {}),
      ),
    );

    expect(find.text('Miraflores → Sopocachi'), findsOneWidget);
    expect(find.text('Recibir 6 unidades'), findsOneWidget);

    await tester.tap(find.byTooltip('Restar uno').first);
    await tester.pump();
    expect(find.text('Recibir 5 unidades'), findsOneWidget);
    expect(find.textContaining('falta 1'), findsOneWidget);

    await tester.tap(find.text('Recibir 5 unidades'));
    await settle(tester);

    expect(find.text('Recibida'), findsWidgets);
    expect(find.text('Faltó 1 unidad en el camino'), findsOneWidget);
    final StockTransfer saved = (await tester.runAsync(
      () => injector<TransferRepository>().getTransfer('transfer-seed-2'),
    ))!.valueOrNull!;
    expect(saved.totalShortage, 1);
  });
}

Future<void> settle(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 1));
  await tester.pumpAndSettle();
}

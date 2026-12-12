import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/cubit/cash_movements_cubit.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/screens/cash_movements_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:intl/date_symbol_data_local.dart';

import '../../helpers/load_app_fonts.dart';

void main() {
  setUpAll(loadAppFonts);

  setUp(() async {
    await GetIt.instance.reset();
    await initializeDateFormatting('es');
    configureDependencies(deviceServices: DeviceServices.demo);
  });

  Future<void> settle(WidgetTester tester) async {
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
  }

  testWidgets('an expense goes out of the drawer and is listed', (
    WidgetTester tester,
  ) async {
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
        home: BlocProvider<CashMovementsCubit>(
          create: (_) => injector<CashMovementsCubit>(),
          child: CashMovementsScreen(onBack: () {}, cashRegisterName: 'Caja 1'),
        ),
      ),
    );
    await settle(tester);
    expect(find.text('Sin entradas ni salidas'), findsOneWidget);

    await tester.tap(find.text('Registrar entrada o salida'));
    await settle(tester);
    // An expense by default; change fund is only for money in.
    expect(find.text('Fondo de cambio'), findsNothing);
    await tester.enterText(find.byType(TextField).first, '25');
    await tester.enterText(find.byType(TextField).at(1), 'Bolsas');
    await tester.pump();
    await tester.tap(find.text('Guardar'));
    await settle(tester);

    expect(find.textContaining('Salida de'), findsOneWidget);
    expect(find.text('Gasto · Bolsas'), findsOneWidget);
    expect(find.text('Sin entradas ni salidas'), findsNothing);
  });
}

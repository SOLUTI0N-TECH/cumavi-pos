import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/session_repository.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/cubit/cash_close_cubit.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/screens/close_cash_session_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:intl/date_symbol_data_local.dart';

import '../../helpers/load_app_fonts.dart';
import '../../helpers/session.dart';

void main() {
  setUpAll(loadAppFonts);

  Future<void> pump(
    WidgetTester tester, {
    List<Membership>? memberships,
  }) async {
    await GetIt.instance.reset();
    await initializeDateFormatting('es');
    configureDependencies(deviceServices: DeviceServices.demo);
    if (memberships != null) {
      injector
        ..unregister<SessionRepository>()
        ..registerSingleton<SessionRepository>(
          InMemorySessionStore(memberships: memberships),
        );
    }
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
        home: BlocProvider<CashCloseCubit>(
          create: (_) => injector<CashCloseCubit>(),
          child: CloseCashSessionScreen(
            onClosed: () {},
            onBack: () {},
            onOpenSales: () {},
          ),
        ),
      ),
    );
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
  }

  testWidgets('with the permission the close shows the expected cash', (
    WidgetTester tester,
  ) async {
    await pump(tester);

    expect(find.text('Efectivo esperado'), findsOneWidget);
    // The count starts empty: it is a real count.
    expect(find.text('Faltante'), findsNothing);
    await tester.enterText(find.byType(TextField).first, '1');
    await tester.pump();
    expect(find.textContaining('Faltante'), findsOneWidget);
  });

  testWidgets('a cashier counts blind: no expected cash, no difference', (
    WidgetTester tester,
  ) async {
    await pump(tester, memberships: const <Membership>[demoCashier]);

    expect(find.text('Cuenta el efectivo'), findsOneWidget);
    expect(find.text('Efectivo esperado'), findsNothing);
    await tester.enterText(find.byType(TextField).first, '1');
    await tester.pump();
    expect(find.textContaining('Faltante'), findsNothing);
    expect(find.textContaining('Sobrante'), findsNothing);
  });
}

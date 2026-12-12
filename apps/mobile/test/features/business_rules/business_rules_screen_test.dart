import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/session_repository.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/cubit/session_cubit.dart';
import 'package:cumavi_pos_mobile/features/business_rules/domain/business_rules.dart';
import 'package:cumavi_pos_mobile/features/business_rules/presentation/business_rules_cubit.dart';
import 'package:cumavi_pos_mobile/features/business_rules/presentation/business_rules_screen.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/cubit/cash_register_cubit.dart';
import 'package:cumavi_pos_mobile/features/catalog/presentation/cubit/catalog_cubit.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/cubit/cart_cubit.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/screens/sales_tab_screen.dart';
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

  tearDown(BusinessRules.defaults.apply);

  Future<void> pump(WidgetTester tester, Widget screen) async {
    tester.view
      ..physicalSize = const Size(1170, 2532)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      MultiBlocProvider(
        providers: <BlocProvider<dynamic>>[
          BlocProvider<SessionCubit>(
            create: (_) => injector<SessionCubit>()..refresh(),
          ),
          BlocProvider<BusinessRulesCubit>(
            create: (_) => injector<BusinessRulesCubit>()..load(),
          ),
          BlocProvider<CashRegisterCubit>(
            create: (_) => injector<CashRegisterCubit>(),
          ),
          BlocProvider<CartCubit>(create: (_) => injector<CartCubit>()),
          BlocProvider<CatalogCubit>(create: (_) => injector<CatalogCubit>()),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.bolivianSpanish,
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          home: screen,
        ),
      ),
    );
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
  }

  testWidgets('the settings are saved for the whole business', (
    WidgetTester tester,
  ) async {
    await pump(tester, BusinessRulesScreen(onBack: () {}));

    expect(find.text('Ajustes del negocio'), findsOneWidget);
    await tester.enterText(
      find.descendant(
        of: find.byKey(const ValueKey<String>('return-days')),
        matching: find.byType(TextField),
      ),
      '7',
    );
    await tester.tap(find.byType(Switch));
    await tester.pump();
    await tester.tap(find.text('Guardar'));
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();

    expect(find.text('Ajustes guardados'), findsOneWidget);
    final BusinessRules saved = injector<BusinessRulesRepository>().current;
    expect(saved.returnWindowDays, 7);
    expect(saved.allowSaleWithoutSession, isTrue);
  });

  testWidgets('with no drawer open it sells when the business allows it', (
    WidgetTester tester,
  ) async {
    // No register chosen: the drawer is closed for this device.
    injector<SessionRepository>().selectCashRegister(null);
    await tester.runAsync(
      () => injector<BusinessRulesRepository>().save(
        const BusinessRules(allowSaleWithoutSession: true),
      ),
    );

    await pump(
      tester,
      SalesTabScreen(
        onOpenCatalog: ({String? categoryId}) {},
        onCheckout: () {},
        onCloseCashRegister: () {},
        onOpenCashMovements: () {},
      ),
    );

    // The rules load once the drawer is known.
    await tester.pump(const Duration(seconds: 2));
    expect(find.text('Sin caja'), findsOneWidget);
    expect(find.textContaining('Vendiendo sin caja'), findsOneWidget);

    await tester.tap(find.text('Sin caja'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Abrir caja'));
    await tester.pumpAndSettle();
    expect(find.text('Abre la caja para empezar a vender'), findsOneWidget);
  });
}

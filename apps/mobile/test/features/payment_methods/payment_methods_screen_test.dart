import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/presentation/cubit/payment_methods_cubit.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/presentation/screens/payment_methods_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';

import '../../helpers/load_app_fonts.dart';

void main() {
  setUpAll(loadAppFonts);

  setUp(() async {
    await GetIt.instance.reset();
    configureDependencies(deviceServices: DeviceServices.demo);
  });

  Future<void> settle(WidgetTester tester) async {
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
  }

  testWidgets('lists the methods and adds one; turning one off keeps it', (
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
        home: BlocProvider<PaymentMethodsCubit>(
          create: (_) => injector<PaymentMethodsCubit>(),
          child: PaymentMethodsScreen(onBack: () {}),
        ),
      ),
    );
    await settle(tester);

    expect(find.text('Efectivo'), findsOneWidget);
    expect(find.text('Transferencia'), findsOneWidget);
    expect(find.text('Desactivados'), findsNothing);

    // Tarjeta is the third switch.
    await tester.tap(find.byType(Switch).at(2));
    await settle(tester);
    expect(find.text('Desactivados'), findsOneWidget);

    await tester.tap(find.byTooltip('Agregar método'));
    await settle(tester);
    await tester.enterText(find.byType(TextField).first, 'QR Banco Unión');
    await tester.pump();
    await tester.tap(find.text('Guardar'));
    await settle(tester);

    expect(find.text('QR Banco Unión'), findsOneWidget);
    expect(find.text('Método de pago guardado'), findsOneWidget);
  });
}

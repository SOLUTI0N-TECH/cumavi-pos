import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/features/account/presentation/cubit/sign_out_cubit.dart';
import 'package:cumavi_pos_mobile/features/account/presentation/screens/more_screen.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/session_repository.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/cubit/session_cubit.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/cubit/cash_register_cubit.dart';
import 'package:cumavi_pos_mobile/features/team/presentation/team_cubit.dart';
import 'package:cumavi_pos_mobile/features/team/presentation/team_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../../helpers/load_app_fonts.dart';
import '../../helpers/session.dart';

void main() {
  setUpAll(loadAppFonts);

  Future<void> pump(
    WidgetTester tester,
    Widget screen, {
    List<Membership>? memberships,
  }) async {
    await GetIt.instance.reset();
    await initializeDateFormatting('es');
    configureDependencies(deviceServices: DeviceServices.demo);
    PackageInfo.setMockInitialValues(
      appName: 'Cumavi POS',
      packageName: 'bo.solutiontech.cumavi_pos_mobile',
      version: '0.1.0',
      buildNumber: '1',
      buildSignature: '',
    );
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
      MultiBlocProvider(
        providers: <BlocProvider<dynamic>>[
          BlocProvider<SessionCubit>(
            create: (_) => injector<SessionCubit>()..refresh(),
          ),
          BlocProvider<CashRegisterCubit>(
            create: (_) => injector<CashRegisterCubit>()..load(),
          ),
          BlocProvider<SignOutCubit>(create: (_) => injector<SignOutCubit>()),
          BlocProvider<TeamCubit>(create: (_) => injector<TeamCubit>()),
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
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
  }

  Future<void> settle(WidgetTester tester) async {
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
  }

  Widget team({List<String>? shared}) => TeamScreen(
    onBack: () {},
    onShare: (String text) async => shared?.add(text),
  );

  testWidgets('the owner comes first, tagged', (WidgetTester tester) async {
    await pump(tester, team());

    expect(find.text('Equipo'), findsOneWidget);
    expect(find.text('3 personas'), findsOneWidget);
    expect(find.text('Dueño'), findsOneWidget);
    final double owner = tester.getTopLeft(find.text('Carla Mamani')).dy;
    expect(
      tester.getTopLeft(find.text('Lucía Condori')).dy,
      greaterThan(owner),
    );
    expect(find.text('Cajero / Vendedor · C1'), findsOneWidget);
  });

  testWidgets('adding a member hands over the access once', (
    WidgetTester tester,
  ) async {
    final List<String> shared = <String>[];
    await pump(tester, team(shared: shared));

    await tester.tap(find.byTooltip('Agregar miembro'));
    await tester.pumpAndSettle();
    final Finder fields = find.byType(TextField);
    await tester.enterText(fields.at(0), 'Ana Choque');
    await tester.enterText(fields.at(1), 'ana@illimani.bo');
    await tester.enterText(fields.at(3), 'caja2026x');
    await tester.tap(find.text('Cajero / Vendedor'));
    await tester.pump();
    expect(find.text('Ver permisos'), findsOneWidget);
    await tester.ensureVisible(find.text('Miraflores · C2'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Miraflores · C2'));
    await tester.pump();
    await tester.tap(find.text('Agregar al equipo'));
    await settle(tester);

    expect(find.text('Listo: comparte estos datos'), findsOneWidget);
    expect(
      find.byWidgetPredicate(
        (Widget w) => w is SelectableText && w.data == 'caja2026x',
      ),
      findsOneWidget,
    );
    await tester.tap(find.text('Compartir los datos'));
    await tester.pump();
    expect(shared.single, contains('ana@illimani.bo'));
    expect(shared.single, contains('caja2026x'));

    await tester.tap(find.text('Listo'));
    await settle(tester);
    expect(find.text('Ana Choque'), findsOneWidget);
    expect(find.text('4 personas'), findsOneWidget);
  });

  testWidgets('"Ver permisos" checks what the role allows', (
    WidgetTester tester,
  ) async {
    await pump(tester, team());

    await tester.tap(find.text('Lucía Condori'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ver permisos'));
    await settle(tester);

    expect(find.text('10 permisos'), findsWidgets);
    // A cashier sees the products but does not edit the business.
    final Finder products = find.ancestor(
      of: find.text('Ver productos'),
      matching: find.byType(Row),
    );
    expect(
      find.descendant(
        of: products,
        matching: find.byIcon(Icons.check_circle_rounded),
      ),
      findsOneWidget,
    );
    final Finder business = find.ancestor(
      of: find.text('Editar el perfil del negocio'),
      matching: find.byType(Row),
    );
    expect(
      find.descendant(
        of: business,
        matching: find.byIcon(Icons.remove_circle_outline_rounded),
      ),
      findsOneWidget,
    );
  });

  testWidgets('suspending a member changes their access', (
    WidgetTester tester,
  ) async {
    await pump(tester, team());

    await tester.tap(find.text('Lucía Condori'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Suspender acceso'));
    await settle(tester);

    expect(find.text('Reactivar acceso'), findsOneWidget);
    expect(
      find.text('Acceso suspendido: no puede entrar a este negocio.'),
      findsOneWidget,
    );

    tester.state<NavigatorState>(find.byType(Navigator)).pop();
    await tester.pumpAndSettle();
    expect(find.text('Suspendido'), findsOneWidget);
  });

  testWidgets('the owner cannot be changed from here', (
    WidgetTester tester,
  ) async {
    await pump(tester, team());

    await tester.tap(find.text('Carla Mamani'));
    await tester.pumpAndSettle();

    expect(
      find.text('El dueño tiene todos los permisos y no se cambia desde aquí.'),
      findsOneWidget,
    );
    expect(find.text('Suspender acceso'), findsNothing);
    expect(find.text('Quitar del equipo'), findsNothing);
  });

  testWidgets('without member.invite there is no "+"', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      team(),
      memberships: <Membership>[
        Membership(
          id: demoCashier.id,
          businessId: demoCashier.businessId,
          businessName: demoCashier.businessName,
          roleName: 'Encargado',
          permissions: const <String>{'member.view'},
          branches: demoCashier.branches,
        ),
      ],
    );

    expect(find.text('Carla Mamani'), findsOneWidget);
    expect(find.byTooltip('Agregar miembro'), findsNothing);
  });

  testWidgets('the Roles tab lists the templates and creates a role', (
    WidgetTester tester,
  ) async {
    await pump(tester, team());

    await tester.tap(find.text('Roles'));
    await tester.pumpAndSettle();
    expect(find.text('Cajero / Vendedor'), findsOneWidget);
    expect(find.text('Plantilla'), findsNWidgets(4));

    await tester.tap(find.byTooltip('Nuevo rol'));
    await settle(tester);
    await tester.enterText(find.byType(TextField).first, 'Turno noche');
    await tester.tap(find.widgetWithText(ChoiceChip, 'Cajero / Vendedor'));
    await tester.pumpAndSettle();
    expect(find.text('10 permisos'), findsOneWidget);

    await tester.tap(find.text('Guardar'));
    await settle(tester);

    expect(find.text('Turno noche'), findsOneWidget);
    expect(find.text('Plantilla'), findsNWidgets(4));
  });

  testWidgets('a template cannot be deleted; a new role can', (
    WidgetTester tester,
  ) async {
    await pump(tester, team());
    await tester.tap(find.text('Roles'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Almacén'));
    await settle(tester);
    expect(
      find.text('Es una plantilla: puedes editarla, pero no borrarla.'),
      findsOneWidget,
    );
    expect(find.text('Borrar rol'), findsNothing);
    tester.state<NavigatorState>(find.byType(Navigator)).pop();
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Nuevo rol'));
    await settle(tester);
    await tester.enterText(find.byType(TextField).first, 'Temporal');
    await tester.tap(find.widgetWithText(ChoiceChip, 'Almacén'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Guardar'));
    await settle(tester);

    await tester.tap(find.text('Temporal'));
    await settle(tester);
    await tester.scrollUntilVisible(
      find.text('Borrar rol'),
      400,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.tap(find.text('Borrar rol'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(TextButton, 'Borrar rol').last);
    await settle(tester);

    expect(find.text('Temporal'), findsNothing);
  });

  testWidgets('without role.manage roles are read-only', (
    WidgetTester tester,
  ) async {
    await pump(
      tester,
      team(),
      memberships: <Membership>[
        Membership(
          id: demoCashier.id,
          businessId: demoCashier.businessId,
          businessName: demoCashier.businessName,
          roleName: 'Encargado',
          permissions: const <String>{'member.view'},
          branches: demoCashier.branches,
        ),
      ],
    );
    await tester.tap(find.text('Roles'));
    await tester.pumpAndSettle();

    expect(find.byTooltip('Nuevo rol'), findsNothing);
    await tester.tap(find.text('Almacén'));
    await settle(tester);
    expect(find.byTooltip('Editar rol'), findsNothing);
  });

  MoreScreen more() => MoreScreen(
    onBack: () {},
    onEditBusiness: () {},
    onOpenCategories: () {},
    onOpenSalesHistory: () {},
    onOpenStockMovements: () {},
    onOpenOrders: () {},
    onOpenOnlineStore: () {},
    onSignedOut: () {},
    onOpenTeam: () {},
    onOpenBusinessRules: () {},
  );

  testWidgets('"Más" shows Equipo and Ajustes to the owner', (
    WidgetTester tester,
  ) async {
    await pump(tester, more());

    await tester.scrollUntilVisible(
      find.text('Equipo'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Equipo'), findsOneWidget);
    expect(find.text('Ajustes del negocio'), findsOneWidget);
  });

  testWidgets('a cashier sees neither Equipo nor Ajustes', (
    WidgetTester tester,
  ) async {
    await pump(tester, more(), memberships: const <Membership>[demoCashier]);

    expect(find.text('Equipo'), findsNothing);
    expect(find.text('Ajustes del negocio'), findsNothing);
  });
}

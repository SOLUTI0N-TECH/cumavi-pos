import 'package:cumavi_pos_mobile/app/router/app_routes.dart';
import 'package:cumavi_pos_mobile/app/router/session_redirect.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/auth/data/repositories/mock_auth_repository.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/usecases/context_usecases.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/cubit/context_selector_cubit.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/datasources/in_memory_product_data_source.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/repositories/product_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/data/device_lock_store.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/presentation/device_lock.dart';
import 'package:flutter_test/flutter_test.dart';

const Membership cashier = Membership(
  id: 'm2',
  businessId: 'b2',
  businessName: 'Ferretería El Clavo',
  roleName: 'Cajero',
  roleTemplate: 'cashier',
  permissions: <String>{'sale.create', 'cash.open'},
  branches: <BranchRef>[BranchRef(id: 'c9', name: 'Centro', code: 'C1')],
);

void main() {
  test('a signed-out user only sees public routes', () {
    final InMemorySessionStore session = InMemorySessionStore()..clearUser();
    final SessionRedirect redirect = SessionRedirect(session);

    expect(redirect.redirect(AppRoutes.home), AppRoutes.signIn);
    expect(redirect.redirect(AppRoutes.register), isNull);
    expect(redirect.redirect(AppRoutes.signIn), isNull);
  });

  test('after signing in: selector until a business and branch are chosen', () {
    final InMemorySessionStore session = InMemorySessionStore(
      memberships: const <Membership>[
        InMemorySessionStore.demoMembership,
        cashier,
      ],
    );
    final SessionRedirect redirect = SessionRedirect(
      session,
      resumeSession: true,
    );
    expect(redirect.landing(), AppRoutes.home);

    session.selectBusiness('b-unknown');
    expect(redirect.landing(), AppRoutes.selectContext);

    session.selectBusiness('b2');
    expect(redirect.landing(), AppRoutes.home); // single branch preselected
    expect(session.can('sale.create'), isTrue);
    expect(session.can('sale.cancel'), isFalse);
  });

  test(
    'a locked phone only shows the PIN pad until someone unlocks it',
    () async {
      final InMemorySessionStore session = InMemorySessionStore();
      final DeviceLock lock = DeviceLock(InMemoryDeviceLockStore());
      final SessionRedirect redirect = SessionRedirect(
        session,
        resumeSession: true,
        lock: lock,
      );
      int notified = 0;
      redirect.addListener(() => notified++);

      expect(redirect.redirect(AppRoutes.lock), AppRoutes.home);
      await lock.lock();
      expect(notified, 1);
      expect(redirect.initialLocation, AppRoutes.lock);
      expect(redirect.redirect(AppRoutes.home), AppRoutes.lock);
      expect(redirect.redirect(AppRoutes.more), AppRoutes.lock);
      expect(redirect.redirect(AppRoutes.lock), isNull);

      await lock.unlock();
      expect(redirect.redirect(AppRoutes.home), isNull);

      // Signed out, the lock does not matter: the sign-in comes first.
      await lock.lock();
      session.clearUser();
      expect(redirect.redirect(AppRoutes.home), AppRoutes.signIn);
      redirect.dispose();
    },
  );

  test('without businesses the account goes to register one', () {
    final InMemorySessionStore session = InMemorySessionStore(
      memberships: const <Membership>[],
    );
    expect(SessionRedirect(session).landing(), AppRoutes.registerBusiness);
  });

  test('the selector switches business and branch', () async {
    final InMemorySessionStore session = InMemorySessionStore(
      memberships: const <Membership>[
        InMemorySessionStore.demoMembership,
        cashier,
      ],
    );
    final MockAuthRepository auth = MockAuthRepository(
      sessionRepository: session,
      productRepository: ProductRepositoryImpl(
        InMemoryProductDataSource(latency: Duration.zero),
      ),
      latency: Duration.zero,
    );
    final ContextSelectorCubit cubit = ContextSelectorCubit(
      loadMemberships: LoadMemberships(auth),
      selectBusiness: SelectBusiness(auth),
      selectBranch: SelectBranch(auth),
      session: session,
    );

    await cubit.load();
    expect(cubit.state.choosesBusiness, isTrue);
    expect(cubit.state.branchId, 'branch-1');

    cubit
      ..businessChosen('b2')
      ..branchChosen('c9');
    await cubit.confirm();

    expect(cubit.state.status, ContextSelectorStatus.done);
    expect(session.activeMembership?.businessName, 'Ferretería El Clavo');
    expect(session.activeBranch?.name, 'Centro');
    await cubit.close();
  });
}

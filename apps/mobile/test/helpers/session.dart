import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/cubit/session_cubit.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

/// Screens read the session (permissions, branch) from [SessionCubit].
Widget withSession(Widget child) => BlocProvider<SessionCubit>(
  create: (_) => injector<SessionCubit>()..refresh(),
  child: child,
);

/// A cashier of the demo business: opens, sells and closes, but closes
/// blind (no `cash.view_expected`).
const Membership demoCashier = Membership(
  id: 'membership-cashier',
  businessId: 'business-demo',
  businessName: 'Illimani Store',
  roleName: 'Cajero',
  roleTemplate: 'cashier',
  permissions: <String>{'cash.open', 'cash.close', 'cash.movement'},
  branches: <BranchRef>[
    BranchRef(id: 'branch-1', name: 'Sopocachi', code: 'C1', isDefault: true),
  ],
);

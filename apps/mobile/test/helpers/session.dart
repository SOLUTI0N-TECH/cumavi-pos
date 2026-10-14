import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/cubit/session_cubit.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

/// Screens read the session (permissions, branch) from [SessionCubit].
Widget withSession(Widget child) => BlocProvider<SessionCubit>(
  create: (_) => injector<SessionCubit>()..refresh(),
  child: child,
);

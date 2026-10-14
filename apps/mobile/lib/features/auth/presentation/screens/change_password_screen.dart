import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/brand_mark.dart';
import '../../../../core/widgets/labeled_field.dart';
import '../../../../core/widgets/primary_button.dart';
import '../cubit/change_password_cubit.dart';
import '../cubit/session_cubit.dart';

/// Shown after signing in with a temporary password (an employee the owner
/// created, or a reset): the app can't be used until it is changed.
class ChangePasswordScreen extends StatelessWidget {
  const ChangePasswordScreen({required this.onChanged, super.key});

  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      backgroundColor: AppColors.surface,
      body: SafeArea(
        child: BlocConsumer<ChangePasswordCubit, ChangePasswordState>(
          listener: (BuildContext context, ChangePasswordState state) {
            if (state.status == ChangePasswordStatus.success) {
              context.read<SessionCubit>().refresh().then((_) => onChanged());
            }
            if (state.status == ChangePasswordStatus.failure &&
                state.failure != null) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(content: Text(state.failure!.localizedMessage(l10n))),
              );
            }
          },
          builder: (BuildContext context, ChangePasswordState state) {
            final ChangePasswordCubit cubit = context
                .read<ChangePasswordCubit>();
            return ListView(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xl,
                AppSpacing.xxxl,
                AppSpacing.xl,
                AppSpacing.xl,
              ),
              children: <Widget>[
                const BrandMark(),
                const SizedBox(height: AppSpacing.xxl),
                Text(
                  l10n.authChangePasswordTitle,
                  style: AppTextStyles.display,
                ),
                const SizedBox(height: 6),
                Text(
                  l10n.authChangePasswordSubtitle,
                  style: AppTextStyles.body.copyWith(
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxl),
                LabeledField(
                  label: l10n.authCurrentPasswordLabel,
                  child: TextField(
                    onChanged: cubit.currentChanged,
                    obscureText: true,
                    autocorrect: false,
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),
                LabeledField(
                  label: l10n.authNewPasswordLabel,
                  helperText: l10n.authNewPasswordHelper,
                  child: TextField(
                    onChanged: cubit.newChanged,
                    obscureText: true,
                    autocorrect: false,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxl),
                PrimaryButton(
                  label: l10n.authChangePasswordSubmit,
                  isLoading: state.isSubmitting,
                  onPressed: state.canSubmit ? cubit.submit : null,
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

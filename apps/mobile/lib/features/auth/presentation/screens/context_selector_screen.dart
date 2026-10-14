import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/primary_button.dart';
import '../../../../core/widgets/selectable_tile.dart';
import '../../domain/entities/membership.dart';
import '../cubit/context_selector_cubit.dart';
import '../cubit/session_cubit.dart';

/// "¿Dónde trabajas hoy?": the business (when the user works in several)
/// and the branch the POS sells from.
class ContextSelectorScreen extends StatelessWidget {
  const ContextSelectorScreen({required this.onDone, this.onBack, super.key});

  final VoidCallback onDone;

  /// Null on the first choice after signing in (there is no going back).
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        automaticallyImplyLeading: false,
        leading: onBack == null
            ? null
            : IconButton(
                onPressed: onBack,
                icon: const Icon(Icons.arrow_back_rounded),
              ),
        title: Text(l10n.contextSelectorTitle),
      ),
      body: BlocConsumer<ContextSelectorCubit, ContextSelectorState>(
        listener: (BuildContext context, ContextSelectorState state) {
          if (state.status == ContextSelectorStatus.done) {
            context.read<SessionCubit>().refresh().then((_) => onDone());
          }
          if (state.status == ContextSelectorStatus.failure &&
              state.failure != null) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(state.failure!.localizedMessage(l10n))),
            );
          }
        },
        builder: (BuildContext context, ContextSelectorState state) {
          if (state.status == ContextSelectorStatus.loading) {
            return const Center(child: CircularProgressIndicator());
          }
          final ContextSelectorCubit cubit = context
              .read<ContextSelectorCubit>();
          final Membership? membership = state.membership;
          return ListView(
            padding: const EdgeInsets.all(AppSpacing.pageHorizontal),
            children: <Widget>[
              if (state.choosesBusiness) ...<Widget>[
                Text(l10n.contextSelectorBusiness, style: AppTextStyles.title),
                const SizedBox(height: AppSpacing.md),
                for (final Membership item in state.memberships) ...<Widget>[
                  SelectableTile(
                    label: item.businessName,
                    supportingText: item.roleName,
                    icon: Icons.storefront_outlined,
                    isSelected: item.businessId == state.businessId,
                    onTap: () => cubit.businessChosen(item.businessId),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                ],
                const SizedBox(height: AppSpacing.xl),
              ],
              if (membership != null) ...<Widget>[
                Text(l10n.contextSelectorBranch, style: AppTextStyles.title),
                const SizedBox(height: AppSpacing.md),
                if (membership.branches.isEmpty)
                  Text(
                    l10n.contextSelectorNoBranches,
                    style: AppTextStyles.body.copyWith(
                      color: AppColors.textSecondary,
                    ),
                  ),
                for (final BranchRef branch in membership.branches) ...<Widget>[
                  SelectableTile(
                    label: branch.name,
                    supportingText: branch.code,
                    icon: Icons.place_outlined,
                    isSelected: branch.id == state.branchId,
                    onTap: () => cubit.branchChosen(branch.id),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                ],
              ],
              const SizedBox(height: AppSpacing.xl),
              PrimaryButton(
                label: l10n.contextSelectorConfirm,
                isLoading: state.status == ContextSelectorStatus.submitting,
                onPressed: state.branchId != null && !state.isBusy
                    ? cubit.confirm
                    : null,
              ),
            ],
          );
        },
      ),
    );
  }
}

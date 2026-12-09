import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/labeled_field.dart';
import '../../../core/widgets/primary_button.dart';
import '../../auth/domain/entities/membership.dart';
import '../domain/team.dart';

/// Name of a permission area of the catalog.
String moduleName(AppLocalizations l10n, String module) => switch (module) {
  'business' => l10n.teamModuleBusiness,
  'branches' => l10n.teamModuleBranches,
  'team' => l10n.teamModuleTeam,
  'catalog' => l10n.teamModuleCatalog,
  'inventory' => l10n.teamModuleInventory,
  'payments' => l10n.teamModulePayments,
  'cash' => l10n.teamModuleCash,
  'sales' => l10n.teamModuleSales,
  'customers' => l10n.teamModuleCustomers,
  'purchases' => l10n.teamModulePurchases,
  'ecommerce' => l10n.teamModuleEcommerce,
  'reports' => l10n.teamModuleReports,
  _ => module,
};

/// The four roles as chips, what the chosen one allows, and "Ver permisos".
class RolePicker extends StatelessWidget {
  const RolePicker({
    required this.roles,
    required this.selectedId,
    required this.onSelected,
    required this.onSeePermissions,
    super.key,
  });

  final List<TeamRole> roles;
  final String? selectedId;
  final ValueChanged<String> onSelected;
  final ValueChanged<TeamRole> onSeePermissions;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final TeamRole? selected = roles
        .where((TeamRole r) => r.id == selectedId)
        .firstOrNull;
    return LabeledField(
      label: l10n.teamRoleLabel,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.sm,
            children: <Widget>[
              for (final TeamRole role in roles)
                ChoiceChip(
                  label: Text(role.name),
                  selected: role.id == selectedId,
                  onSelected: (_) => onSelected(role.id),
                ),
            ],
          ),
          if (selected != null) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Text(
              <String>[
                if (selected.description.isNotEmpty) selected.description,
                l10n.teamRolePermissionCount(selected.permissions.length),
              ].join(' · '),
              style: AppTextStyles.captionSmall,
            ),
            TextButton(
              onPressed: () => onSeePermissions(selected),
              child: Text(l10n.teamSeePermissions),
            ),
          ],
        ],
      ),
    );
  }
}

/// "Todas las sucursales", or the ones picked.
class BranchPicker extends StatelessWidget {
  const BranchPicker({
    required this.branches,
    required this.allBranches,
    required this.selectedIds,
    required this.onAllChanged,
    required this.onToggled,
    super.key,
  });

  final List<BranchRef> branches;
  final bool allBranches;
  final Set<String> selectedIds;
  final ValueChanged<bool> onAllChanged;
  final ValueChanged<String> onToggled;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return LabeledField(
      label: l10n.teamBranchesLabel,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Text(
                  l10n.teamAllBranches,
                  style: AppTextStyles.bodyStrong,
                ),
              ),
              Switch(value: allBranches, onChanged: onAllChanged),
            ],
          ),
          if (!allBranches)
            Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: <Widget>[
                for (final BranchRef branch in branches)
                  FilterChip(
                    label: Text('${branch.name} · ${branch.code}'),
                    selected: selectedIds.contains(branch.id),
                    onSelected: (_) => onToggled(branch.id),
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

/// The catalog by area, with what [role] allows checked.
abstract final class PermissionsSheet {
  static Future<void> show(
    BuildContext context, {
    required TeamRole role,
    required List<PermissionGroup> catalog,
  }) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<void>(
      context: context,
      title: role.name,
      subtitle: l10n.teamRolePermissionCount(role.permissions.length),
      builder: (BuildContext sheetContext) => ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(sheetContext).height * 0.6,
        ),
        child: SingleChildScrollView(
          child: PermissionChecklist(
            catalog: catalog,
            granted: role.permissions,
          ),
        ),
      ),
    );
  }
}

/// The catalog by area with what [granted] allows checked; with [onToggled]
/// each permission is a switch.
class PermissionChecklist extends StatelessWidget {
  const PermissionChecklist({
    required this.catalog,
    required this.granted,
    this.onToggled,
    super.key,
  });

  final List<PermissionGroup> catalog;
  final Set<String> granted;
  final ValueChanged<String>? onToggled;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final ValueChanged<String>? onToggled = this.onToggled;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        for (final PermissionGroup group in catalog) ...<Widget>[
          Padding(
            padding: const EdgeInsets.only(
              top: AppSpacing.md,
              bottom: AppSpacing.xs,
            ),
            child: Text(
              moduleName(l10n, group.module),
              style: AppTextStyles.bodyStrong,
            ),
          ),
          for (final PermissionInfo permission in group.permissions)
            if (onToggled == null)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(
                  children: <Widget>[
                    Icon(
                      granted.contains(permission.key)
                          ? Icons.check_circle_rounded
                          : Icons.remove_circle_outline_rounded,
                      size: 18,
                      color: granted.contains(permission.key)
                          ? AppColors.successText
                          : AppColors.textSecondary,
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(
                        permission.description,
                        style: AppTextStyles.bodySmall,
                      ),
                    ),
                  ],
                ),
              )
            else
              Row(
                children: <Widget>[
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          permission.description,
                          style: AppTextStyles.bodySmall,
                        ),
                        if (permission.sensitive)
                          Text(
                            l10n.teamRoleSensitiveHint,
                            style: AppTextStyles.captionSmall.copyWith(
                              color: AppColors.goldText,
                            ),
                          ),
                      ],
                    ),
                  ),
                  Switch(
                    value: granted.contains(permission.key),
                    onChanged: (_) => onToggled(permission.key),
                  ),
                ],
              ),
        ],
      ],
    );
  }
}

/// The access to hand over once: email and password, to copy or share.
abstract final class CredentialsSheet {
  static Future<void> show(
    BuildContext context, {
    required String title,
    required String email,
    required String password,
    required String message,
    required Future<void> Function(String text) onShare,
  }) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<void>(
      context: context,
      title: title,
      subtitle: l10n.teamCredentialsOnce,
      builder: (BuildContext sheetContext) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          _CopyRow(label: l10n.teamEmailLabel, value: email),
          const SizedBox(height: AppSpacing.sm),
          _CopyRow(label: l10n.teamPasswordLabel, value: password),
          const SizedBox(height: AppSpacing.lg),
          PrimaryButton(
            label: l10n.teamShareCredentials,
            icon: Icons.share_rounded,
            onPressed: () => onShare(message),
          ),
          TextButton(
            onPressed: () => Navigator.of(sheetContext).pop(),
            child: Text(l10n.commonDone),
          ),
        ],
      ),
    );
  }
}

class _CopyRow extends StatelessWidget {
  const _CopyRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Row(
      children: <Widget>[
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Text(label, style: AppTextStyles.captionSmall),
              SelectableText(value, style: AppTextStyles.bodyStrong),
            ],
          ),
        ),
        IconButton(
          tooltip: l10n.teamCopy,
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: value));
            if (context.mounted) {
              ScaffoldMessenger.of(context)
                  .showSnackBar(SnackBar(content: Text(l10n.teamCopied)));
            }
          },
          icon: const Icon(Icons.copy_rounded, size: 20),
        ),
      ],
    );
  }
}

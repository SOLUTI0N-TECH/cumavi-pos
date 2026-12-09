import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/labeled_field.dart';
import '../../../core/widgets/primary_button.dart';
import '../../../core/widgets/screen_header.dart';
import '../../../core/widgets/tinted_banner.dart';
import '../../auth/domain/entities/session_info.dart';
import '../../auth/presentation/cubit/session_cubit.dart';
import '../domain/team.dart';
import 'team_cubit.dart';
import 'team_widgets.dart';

void _toast(BuildContext context, String message) =>
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));

/// Whether the signed-in user has [roleId] (so saving it changes what they
/// can do).
bool _isOwnRole(BuildContext context, String roleId) {
  final String? email = context.read<SessionCubit>().state.user?.email;
  return context.read<TeamCubit>().state.members.any(
    (TeamMember m) => m.email == email && m.roleId == roleId && !m.isOwner,
  );
}

/// One role: what it allows and who has it. Edit it, or delete it when it
/// is not a template and nobody has it.
class RoleDetailScreen extends StatefulWidget {
  const RoleDetailScreen({
    required this.roleId,
    this.onOwnAccessChanged,
    super.key,
  });

  final String roleId;
  final VoidCallback? onOwnAccessChanged;

  @override
  State<RoleDetailScreen> createState() => _RoleDetailScreenState();
}

class _RoleDetailScreenState extends State<RoleDetailScreen> {
  /// The role as it was opened: still drawn while the screen closes after
  /// deleting it.
  late final TeamRole _initial;

  @override
  void initState() {
    super.initState();
    final TeamCubit cubit = context.read<TeamCubit>();
    _initial = cubit.state.roleById(widget.roleId)!;
    cubit.loadCatalog();
  }

  Future<void> _edit(TeamRole role) => Navigator.of(context).push<void>(
    MaterialPageRoute<void>(
      builder: (_) => BlocProvider<TeamCubit>.value(
        value: context.read<TeamCubit>(),
        child: RoleFormScreen(
          initial: role,
          onOwnAccessChanged: widget.onOwnAccessChanged,
        ),
      ),
    ),
  );

  Future<void> _delete(TeamRole role) async {
    final TeamCubit cubit = context.read<TeamCubit>();
    final AppLocalizations l10n = context.l10n;
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (BuildContext dialogContext) => AlertDialog(
        title: Text(l10n.teamRoleDelete),
        content: Text(l10n.teamRoleDeleteConfirm(role.name)),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(l10n.commonCancel),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            style: TextButton.styleFrom(foregroundColor: AppColors.errorText),
            child: Text(l10n.teamRoleDelete),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final bool deleted = await cubit.deleteRole(role.id);
    if (!mounted) return;
    if (!deleted) {
      _toast(context, cubit.state.failure!.localizedMessage(l10n));
      return;
    }
    _toast(context, l10n.teamRoleDeleted(role.name));
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final TeamState state = context.watch<TeamCubit>().state;
    final SessionInfo session = context.watch<SessionCubit>().state;
    final TeamRole role = state.roleById(widget.roleId) ?? _initial;
    final bool canManage = session.can('role.manage');
    final List<TeamMember> members = state.members
        .where((TeamMember m) => m.roleId == role.id)
        .toList();

    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.pageHorizontal,
                AppSpacing.xl,
                AppSpacing.pageHorizontal,
                AppSpacing.lg,
              ),
              child: PushedScreenHeader(
                title: role.name,
                subtitle: l10n.teamRolePermissionCount(role.permissions.length),
                onBack: () => Navigator.of(context).pop(),
                trailing: canManage
                    ? IconButton.filledTonal(
                        tooltip: l10n.teamRoleEdit,
                        onPressed: state.isBusy ? null : () => _edit(role),
                        icon: const Icon(Icons.edit_outlined),
                      )
                    : null,
              ),
            ),
            if (state.isBusy) const LinearProgressIndicator(minHeight: 2),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.pageHorizontal,
                  0,
                  AppSpacing.pageHorizontal,
                  AppSpacing.xxl,
                ),
                children: <Widget>[
                  if (role.description.isNotEmpty) ...<Widget>[
                    Text(role.description, style: AppTextStyles.bodySmall),
                    const SizedBox(height: AppSpacing.md),
                  ],
                  if (role.isSystem) ...<Widget>[
                    TintedBanner(
                      icon: Icons.bookmark_outline_rounded,
                      title: l10n.teamRoleTemplateNote,
                      background: AppColors.goldSurface,
                      foreground: AppColors.goldText,
                    ),
                    const SizedBox(height: AppSpacing.md),
                  ],
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          l10n.teamRoleMembersTitle,
                          style: AppTextStyles.bodyStrong,
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        if (members.isEmpty)
                          Text(
                            l10n.teamRoleNoMembers,
                            style: AppTextStyles.captionSmall,
                          )
                        else
                          for (final TeamMember member in members)
                            Text(
                              member.displayName,
                              style: AppTextStyles.bodySmall,
                            ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  Text(
                    l10n.teamRolePermissionsLabel,
                    style: AppTextStyles.bodyStrong,
                  ),
                  if (state.catalog.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(AppSpacing.xl),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else
                    PermissionChecklist(
                      catalog: state.catalog,
                      granted: role.permissions,
                    ),
                  if (canManage && !role.isSystem) ...<Widget>[
                    const SizedBox(height: AppSpacing.xl),
                    TextButton.icon(
                      onPressed: state.isBusy ? null : () => _delete(role),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.errorText,
                      ),
                      icon: const Icon(Icons.delete_outline_rounded),
                      label: Text(l10n.teamRoleDelete),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// "Nuevo rol" or "Editar rol": a name, what it is for and its permissions
/// by area. A new role can start from the permissions of another.
class RoleFormScreen extends StatefulWidget {
  const RoleFormScreen({this.initial, this.onOwnAccessChanged, super.key});

  /// The role to edit; `null` creates one.
  final TeamRole? initial;
  final VoidCallback? onOwnAccessChanged;

  @override
  State<RoleFormScreen> createState() => _RoleFormScreenState();
}

class _RoleFormScreenState extends State<RoleFormScreen> {
  late final TextEditingController _name = TextEditingController(
    text: widget.initial?.name ?? '',
  );
  late final TextEditingController _description = TextEditingController(
    text: widget.initial?.description ?? '',
  );
  late final Set<String> _permissions = <String>{
    ...?widget.initial?.permissions,
  };
  String? _copiedFrom;

  @override
  void initState() {
    super.initState();
    context.read<TeamCubit>().loadCatalog();
  }

  @override
  void dispose() {
    _name.dispose();
    _description.dispose();
    super.dispose();
  }

  void _copyFrom(TeamRole role) => setState(() {
    _copiedFrom = role.id;
    _permissions
      ..clear()
      ..addAll(role.permissions);
  });

  void _toggle(String key) => setState(
    () => _permissions.contains(key)
        ? _permissions.remove(key)
        : _permissions.add(key),
  );

  Future<void> _save() async {
    final TeamCubit cubit = context.read<TeamCubit>();
    final AppLocalizations l10n = context.l10n;
    final TeamRole? initial = widget.initial;
    final bool ownRole = initial != null && _isOwnRole(context, initial.id);
    final TeamRole? saved = await cubit.saveRole(
      RoleDraft(
        name: _name.text,
        description: _description.text,
        permissions: Set<String>.of(_permissions),
      ),
      id: initial?.id,
    );
    if (!mounted) return;
    if (saved == null) {
      _toast(context, cubit.state.failure!.localizedMessage(l10n));
      return;
    }
    _toast(context, l10n.teamRoleSaved);
    if (ownRole) widget.onOwnAccessChanged?.call();
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final TeamState state = context.watch<TeamCubit>().state;
    final bool creating = widget.initial == null;
    final bool canSave =
        _name.text.trim().isNotEmpty && _permissions.isNotEmpty;

    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.pageHorizontal,
                AppSpacing.xl,
                AppSpacing.pageHorizontal,
                AppSpacing.lg,
              ),
              child: PushedScreenHeader(
                title: creating
                    ? l10n.teamRoleAddTitle
                    : l10n.teamRoleEditTitle,
                subtitle: l10n.teamRolePermissionCount(_permissions.length),
                onBack: () => Navigator.of(context).pop(),
                isCloseAction: true,
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.pageHorizontal,
                  0,
                  AppSpacing.pageHorizontal,
                  AppSpacing.xxl,
                ),
                children: <Widget>[
                  LabeledField(
                    label: l10n.teamRoleNameLabel,
                    child: TextField(
                      controller: _name,
                      maxLength: 50,
                      textCapitalization: TextCapitalization.sentences,
                      onChanged: (_) => setState(() {}),
                      decoration: InputDecoration(
                        hintText: l10n.teamRoleNameHint,
                        counterText: '',
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.teamRoleDescriptionLabel,
                    optionalText: l10n.catalogProductFormOptional,
                    child: TextField(
                      controller: _description,
                      maxLength: 200,
                      textCapitalization: TextCapitalization.sentences,
                      decoration: InputDecoration(
                        hintText: l10n.teamRoleDescriptionHint,
                        counterText: '',
                      ),
                    ),
                  ),
                  if (creating && state.roles.isNotEmpty) ...<Widget>[
                    const SizedBox(height: AppSpacing.md),
                    LabeledField(
                      label: l10n.teamRoleCopyFrom,
                      optionalText: l10n.catalogProductFormOptional,
                      child: Wrap(
                        spacing: AppSpacing.sm,
                        runSpacing: AppSpacing.sm,
                        children: <Widget>[
                          for (final TeamRole role in state.roles)
                            ChoiceChip(
                              label: Text(role.name),
                              selected: _copiedFrom == role.id,
                              onSelected: (_) => _copyFrom(role),
                            ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.lg),
                  Text(
                    l10n.teamRolePermissionsLabel,
                    style: AppTextStyles.bodyStrong,
                  ),
                  Text(
                    l10n.teamRoleOwnerNote,
                    style: AppTextStyles.captionSmall,
                  ),
                  if (state.catalog.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(AppSpacing.xl),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else
                    PermissionChecklist(
                      catalog: state.catalog,
                      granted: _permissions,
                      onToggled: _toggle,
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.pageHorizontal,
                AppSpacing.sm,
                AppSpacing.pageHorizontal,
                AppSpacing.xxl,
              ),
              child: PrimaryButton(
                label: l10n.commonSave,
                isLoading: state.isBusy,
                onPressed: canSave && !state.isBusy ? _save : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

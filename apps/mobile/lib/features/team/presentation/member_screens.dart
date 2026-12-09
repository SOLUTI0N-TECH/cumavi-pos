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
import '../../auth/domain/entities/membership.dart';
import '../../auth/domain/entities/session_info.dart';
import '../../auth/presentation/cubit/session_cubit.dart';
import '../data/team_repositories.dart';
import '../domain/team.dart';
import 'team_cubit.dart';
import 'team_widgets.dart';

/// Opens "Ver permisos" of [role].
Future<void> _showPermissions(BuildContext context, TeamRole role) async {
  final TeamCubit cubit = context.read<TeamCubit>();
  await cubit.loadCatalog();
  if (!context.mounted) return;
  await PermissionsSheet.show(
    context,
    role: role,
    catalog: cubit.state.catalog,
  );
}

void _toast(BuildContext context, String message) =>
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));

/// "Agregar miembro": who, with which password they start, their role and
/// branches. The access is shown once, to copy or share.
class MemberFormScreen extends StatefulWidget {
  const MemberFormScreen({required this.onShare, super.key});

  final Future<void> Function(String text) onShare;

  @override
  State<MemberFormScreen> createState() => _MemberFormScreenState();
}

class _MemberFormScreenState extends State<MemberFormScreen> {
  final TextEditingController _name = TextEditingController();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _phone = TextEditingController();
  final TextEditingController _password = TextEditingController();
  bool _showPassword = false;
  String? _roleId;
  bool _allBranches = false;
  final Set<String> _branchIds = <String>{};

  @override
  void initState() {
    super.initState();
    final List<BranchRef> branches = _branches;
    // With one branch there is nothing to choose.
    if (branches.length == 1) _branchIds.add(branches.single.id);
  }

  List<BranchRef> get _branches =>
      context.read<SessionCubit>().state.membership?.branches ??
      const <BranchRef>[];

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final TeamCubit cubit = context.read<TeamCubit>();
    final AppLocalizations l10n = context.l10n;
    final SessionInfo session = context.read<SessionCubit>().state;
    final String password = _password.text;
    final MemberAdded? added = await cubit.add(
      MemberDraft(
        displayName: _name.text,
        email: _email.text,
        password: password,
        phone: _phone.text,
        roleId: _roleId!,
        allBranches: _allBranches,
        branchIds: _branchIds.toList(),
      ),
    );
    if (!mounted) return;
    if (added == null) {
      _toast(context, cubit.state.failure!.localizedMessage(l10n));
      return;
    }
    final TeamMember member = added.member;
    if (added.hadAccount) {
      _toast(context, l10n.teamHadAccount(member.displayName));
    } else {
      await CredentialsSheet.show(
        context,
        title: l10n.teamAddedTitle,
        email: member.email,
        password: password,
        message: l10n.teamCredentialsMessage(
          member.displayName,
          session.business?.name ?? l10n.commonDefaultBusinessName,
          member.email,
          password,
        ),
        onShare: widget.onShare,
      );
    }
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final TeamState state = context.watch<TeamCubit>().state;
    final bool canSave =
        _roleId != null &&
        _name.text.trim().isNotEmpty &&
        _email.text.trim().isNotEmpty &&
        _password.text.isNotEmpty &&
        (_allBranches || _branchIds.isNotEmpty);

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
                title: l10n.teamAddTitle,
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
                    label: l10n.teamNameLabel,
                    child: TextField(
                      controller: _name,
                      textCapitalization: TextCapitalization.words,
                      onChanged: (_) => setState(() {}),
                      decoration: InputDecoration(hintText: l10n.teamNameHint),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.teamEmailLabel,
                    child: TextField(
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autocorrect: false,
                      onChanged: (_) => setState(() {}),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.teamPhoneLabel,
                    optionalText: l10n.catalogProductFormOptional,
                    child: TextField(
                      controller: _phone,
                      keyboardType: TextInputType.phone,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.teamPasswordLabel,
                    child: TextField(
                      controller: _password,
                      obscureText: !_showPassword,
                      autocorrect: false,
                      onChanged: (_) => setState(() {}),
                      decoration: InputDecoration(
                        helperText: l10n.teamPasswordHelper,
                        suffixIcon: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: <Widget>[
                            IconButton(
                              tooltip: l10n.teamShowPassword,
                              onPressed: () => setState(
                                () => _showPassword = !_showPassword,
                              ),
                              icon: Icon(
                                _showPassword
                                    ? Icons.visibility_off_outlined
                                    : Icons.visibility_outlined,
                              ),
                            ),
                            TextButton(
                              onPressed: () => setState(() {
                                _password.text = generatePassword();
                                _showPassword = true;
                              }),
                              child: Text(l10n.teamGeneratePassword),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  RolePicker(
                    roles: state.roles,
                    selectedId: _roleId,
                    onSelected: (String id) => setState(() => _roleId = id),
                    onSeePermissions: (TeamRole role) =>
                        _showPermissions(context, role),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  BranchPicker(
                    branches: _branches,
                    allBranches: _allBranches,
                    selectedIds: _branchIds,
                    onAllChanged: (bool all) =>
                        setState(() => _allBranches = all),
                    onToggled: (String id) => setState(
                      () => _branchIds.contains(id)
                          ? _branchIds.remove(id)
                          : _branchIds.add(id),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.pageHorizontal,
                0,
                AppSpacing.pageHorizontal,
                AppSpacing.xxl,
              ),
              child: PrimaryButton(
                label: l10n.teamAddAction,
                icon: Icons.person_add_alt_1_rounded,
                isLoading: state.isBusy,
                onPressed: canSave ? _save : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// One member: change their role or branches, suspend or reactivate their
/// access, give them a new password or take them out of the team.
class MemberDetailScreen extends StatefulWidget {
  const MemberDetailScreen({
    required this.memberId,
    required this.onShare,
    this.onOwnAccessChanged,
    super.key,
  });

  final String memberId;
  final Future<void> Function(String text) onShare;
  final VoidCallback? onOwnAccessChanged;

  @override
  State<MemberDetailScreen> createState() => _MemberDetailScreenState();
}

class _MemberDetailScreenState extends State<MemberDetailScreen> {
  late final TeamMember _initial = context.read<TeamCubit>().state.memberById(
    widget.memberId,
  )!;
  late String _roleId = _initial.roleId;
  late bool _allBranches = _initial.allBranches;
  late final Set<String> _branchIds = <String>{
    for (final BranchRef branch in _initial.branches) branch.id,
  };

  bool get _changed {
    if (_roleId != _initial.roleId || _allBranches != _initial.allBranches) {
      return true;
    }
    if (_allBranches) return false;
    final Set<String> before = <String>{
      for (final BranchRef branch in _initial.branches) branch.id,
    };
    return before.length != _branchIds.length ||
        !before.containsAll(_branchIds);
  }

  bool _isSelf(TeamMember member) =>
      context.read<SessionCubit>().state.user?.email == member.email;

  Future<void> _afterChange(TeamMember member) async {
    if (_isSelf(member)) widget.onOwnAccessChanged?.call();
  }

  Future<void> _saveAccess(TeamMember member) async {
    final TeamCubit cubit = context.read<TeamCubit>();
    final AppLocalizations l10n = context.l10n;
    final bool saved = await cubit.update(
      member.id,
      MemberChanges(
        roleId: _roleId,
        allBranches: _allBranches,
        branchIds: _allBranches ? null : _branchIds.toList(),
      ),
    );
    if (!mounted) return;
    _toast(
      context,
      saved
          ? l10n.teamMemberSaved
          : cubit.state.failure!.localizedMessage(l10n),
    );
    if (saved) await _afterChange(member);
  }

  Future<void> _toggleAccess(TeamMember member) async {
    final TeamCubit cubit = context.read<TeamCubit>();
    final AppLocalizations l10n = context.l10n;
    final bool saved = await cubit.update(
      member.id,
      MemberChanges(
        status: member.isSuspended
            ? MemberStatus.active
            : MemberStatus.suspended,
      ),
    );
    if (!mounted) return;
    _toast(
      context,
      saved
          ? (member.isSuspended
                ? l10n.teamReactivated(member.displayName)
                : l10n.teamSuspendedDone(member.displayName))
          : cubit.state.failure!.localizedMessage(l10n),
    );
  }

  Future<void> _resetPassword(TeamMember member) async {
    final TeamCubit cubit = context.read<TeamCubit>();
    final AppLocalizations l10n = context.l10n;
    final SessionInfo session = context.read<SessionCubit>().state;
    final bool? confirmed = await _confirm(
      title: l10n.teamResetPassword,
      message: l10n.teamResetPasswordConfirm(member.displayName),
      action: l10n.teamResetPassword,
    );
    if (confirmed != true || !mounted) return;
    final String? password = await cubit.resetPassword(member.id);
    if (!mounted) return;
    if (password == null) {
      _toast(context, cubit.state.failure!.localizedMessage(l10n));
      return;
    }
    await CredentialsSheet.show(
      context,
      title: l10n.teamResetDoneTitle,
      email: member.email,
      password: password,
      message: l10n.teamCredentialsMessage(
        member.displayName,
        session.business?.name ?? l10n.commonDefaultBusinessName,
        member.email,
        password,
      ),
      onShare: widget.onShare,
    );
  }

  Future<void> _remove(TeamMember member) async {
    final TeamCubit cubit = context.read<TeamCubit>();
    final AppLocalizations l10n = context.l10n;
    final bool? confirmed = await _confirm(
      title: l10n.teamRemove,
      message: l10n.teamRemoveConfirm(member.displayName),
      action: l10n.teamRemove,
      destructive: true,
    );
    if (confirmed != true || !mounted) return;
    final bool removed = await cubit.remove(member.id);
    if (!mounted) return;
    if (!removed) {
      _toast(context, cubit.state.failure!.localizedMessage(l10n));
      return;
    }
    _toast(context, l10n.teamRemoved(member.displayName));
    Navigator.of(context).pop();
  }

  Future<void> _clearPin(TeamMember member) async {
    final TeamCubit cubit = context.read<TeamCubit>();
    final AppLocalizations l10n = context.l10n;
    final bool? confirmed = await _confirm(
      title: l10n.teamClearPin,
      message: l10n.teamClearPinConfirm(member.displayName),
      action: l10n.teamClearPin,
    );
    if (confirmed != true || !mounted) return;
    final bool cleared = await cubit.clearPin(member.id);
    if (!mounted) return;
    _toast(
      context,
      cleared
          ? l10n.teamPinCleared(member.displayName)
          : cubit.state.failure!.localizedMessage(l10n),
    );
  }

  Future<bool?> _confirm({
    required String title,
    required String message,
    required String action,
    bool destructive = false,
  }) => showDialog<bool>(
    context: context,
    builder: (BuildContext dialogContext) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(dialogContext).pop(false),
          child: Text(context.l10n.commonCancel),
        ),
        TextButton(
          onPressed: () => Navigator.of(dialogContext).pop(true),
          style: destructive
              ? TextButton.styleFrom(foregroundColor: AppColors.errorText)
              : null,
          child: Text(action),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final TeamState state = context.watch<TeamCubit>().state;
    final SessionInfo session = context.watch<SessionCubit>().state;
    final TeamMember member = state.memberById(widget.memberId) ?? _initial;
    final bool canUpdate = session.can('member.update') && !member.isOwner;
    final bool canRemove = session.can('member.remove') && !member.isOwner;
    final List<BranchRef> branches =
        session.membership?.branches ?? const <BranchRef>[];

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
                title: member.displayName,
                subtitle: member.email,
                onBack: () => Navigator.of(context).pop(),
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
                  if (member.isOwner)
                    TintedBanner(
                      icon: Icons.workspace_premium_outlined,
                      title: l10n.teamOwnerNote,
                      background: AppColors.goldSurface,
                      foreground: AppColors.goldText,
                    ),
                  if (member.isSuspended)
                    TintedBanner(
                      icon: Icons.block_rounded,
                      title: l10n.teamSuspendedNote,
                      background: AppColors.errorSurface,
                      foreground: AppColors.errorText,
                    ),
                  if (member.hasPin)
                    Padding(
                      padding: const EdgeInsets.only(top: AppSpacing.sm),
                      child: Row(
                        children: <Widget>[
                          const Icon(
                            Icons.pin_outlined,
                            size: 16,
                            color: AppColors.textSecondary,
                          ),
                          const SizedBox(width: AppSpacing.xs),
                          Expanded(
                            child: Text(
                              l10n.teamHasPin,
                              style: AppTextStyles.captionSmall,
                            ),
                          ),
                        ],
                      ),
                    ),
                  const SizedBox(height: AppSpacing.md),
                  if (canUpdate) ...<Widget>[
                    RolePicker(
                      roles: state.roles,
                      selectedId: _roleId,
                      onSelected: (String id) => setState(() => _roleId = id),
                      onSeePermissions: (TeamRole role) =>
                          _showPermissions(context, role),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    BranchPicker(
                      branches: branches,
                      allBranches: _allBranches,
                      selectedIds: _branchIds,
                      onAllChanged: (bool all) =>
                          setState(() => _allBranches = all),
                      onToggled: (String id) => setState(
                        () => _branchIds.contains(id)
                            ? _branchIds.remove(id)
                            : _branchIds.add(id),
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    PrimaryButton(
                      label: l10n.commonSave,
                      onPressed:
                          _changed &&
                              !state.isBusy &&
                              (_allBranches || _branchIds.isNotEmpty)
                          ? () => _saveAccess(member)
                          : null,
                    ),
                  ] else
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            member.roleName,
                            style: AppTextStyles.bodyStrong,
                          ),
                          Text(
                            member.allBranches
                                ? l10n.teamAllBranches
                                : member.branches
                                      .map((BranchRef b) => b.name)
                                      .join(', '),
                            style: AppTextStyles.captionSmall,
                          ),
                        ],
                      ),
                    ),
                  const SizedBox(height: AppSpacing.xl),
                  if (canUpdate) ...<Widget>[
                    OutlinedButton.icon(
                      onPressed: state.isBusy
                          ? null
                          : () => _toggleAccess(member),
                      icon: Icon(
                        member.isSuspended
                            ? Icons.lock_open_rounded
                            : Icons.block_rounded,
                      ),
                      label: Text(
                        member.isSuspended
                            ? l10n.teamReactivate
                            : l10n.teamSuspend,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    OutlinedButton.icon(
                      onPressed: state.isBusy
                          ? null
                          : () => _resetPassword(member),
                      icon: const Icon(Icons.key_rounded),
                      label: Text(l10n.teamResetPassword),
                    ),
                    if (member.hasPin) ...<Widget>[
                      const SizedBox(height: AppSpacing.sm),
                      OutlinedButton.icon(
                        onPressed: state.isBusy
                            ? null
                            : () => _clearPin(member),
                        icon: const Icon(Icons.pin_outlined),
                        label: Text(l10n.teamClearPin),
                      ),
                    ],
                  ],
                  if (canRemove) ...<Widget>[
                    const SizedBox(height: AppSpacing.sm),
                    TextButton.icon(
                      onPressed: state.isBusy ? null : () => _remove(member),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.errorText,
                      ),
                      icon: const Icon(Icons.person_remove_outlined),
                      label: Text(l10n.teamRemove),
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

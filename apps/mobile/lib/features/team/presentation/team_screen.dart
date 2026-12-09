import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_radius.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/widgets/brand_mark.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/screen_header.dart';
import '../../../core/widgets/status_pill.dart';
import '../../auth/domain/entities/session_info.dart';
import '../../auth/presentation/cubit/session_cubit.dart';
import '../domain/team.dart';
import 'member_screens.dart';
import 'role_screens.dart';
import 'team_cubit.dart';

/// "Equipo": who works in the business, their role and branches. The owner
/// comes first and is never changed from here.
class TeamScreen extends StatefulWidget {
  const TeamScreen({
    required this.onBack,
    required this.onShare,
    this.onOwnAccessChanged,
    super.key,
  });

  final VoidCallback onBack;

  /// Hands over a new member's access (the share sheet).
  final Future<void> Function(String text) onShare;

  /// The signed-in user changed their own role or branches.
  final VoidCallback? onOwnAccessChanged;

  @override
  State<TeamScreen> createState() => _TeamScreenState();
}

enum _TeamTab { members, roles }

class _TeamScreenState extends State<TeamScreen> {
  _TeamTab _tab = _TeamTab.members;

  @override
  void initState() {
    super.initState();
    context.read<TeamCubit>().load();
  }

  Future<void> _open(Widget page) => Navigator.of(context).push<void>(
    MaterialPageRoute<void>(
      builder: (_) => BlocProvider<TeamCubit>.value(
        value: context.read<TeamCubit>(),
        child: page,
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final SessionInfo session = context.watch<SessionCubit>().state;

    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<TeamCubit, TeamState>(
          builder: (BuildContext context, TeamState state) {
            return Column(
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
                    title: l10n.teamTitle,
                    subtitle: l10n.teamSubtitle(state.members.length),
                    onBack: widget.onBack,
                    trailing: switch (_tab) {
                      _TeamTab.members when session.can('member.invite') =>
                        IconButton.filledTonal(
                          tooltip: l10n.teamAddTitle,
                          onPressed: state.status == TeamStatus.ready
                              ? () => _open(
                                  MemberFormScreen(onShare: widget.onShare),
                                )
                              : null,
                          icon: const Icon(Icons.person_add_alt_1_rounded),
                        ),
                      _TeamTab.roles when session.can('role.manage') =>
                        IconButton.filledTonal(
                          tooltip: l10n.teamRoleAddTitle,
                          onPressed: state.status == TeamStatus.ready
                              ? () => _open(
                                  RoleFormScreen(
                                    onOwnAccessChanged:
                                        widget.onOwnAccessChanged,
                                  ),
                                )
                              : null,
                          icon: const Icon(Icons.add_moderator_outlined),
                        ),
                      _ => null,
                    },
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    0,
                    AppSpacing.pageHorizontal,
                    AppSpacing.md,
                  ),
                  child: SegmentedButton<_TeamTab>(
                    showSelectedIcon: false,
                    segments: <ButtonSegment<_TeamTab>>[
                      ButtonSegment<_TeamTab>(
                        value: _TeamTab.members,
                        label: Text(l10n.teamTabMembers),
                        icon: const Icon(Icons.people_alt_outlined),
                      ),
                      ButtonSegment<_TeamTab>(
                        value: _TeamTab.roles,
                        label: Text(l10n.teamTabRoles),
                        icon: const Icon(Icons.shield_outlined),
                      ),
                    ],
                    selected: <_TeamTab>{_tab},
                    onSelectionChanged: (Set<_TeamTab> selected) =>
                        setState(() => _tab = selected.single),
                  ),
                ),
                Expanded(
                  child: switch (state.status) {
                    TeamStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    TeamStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.teamLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    TeamStatus.ready when _tab == _TeamTab.roles =>
                      ListView.separated(
                        padding: const EdgeInsets.fromLTRB(
                          AppSpacing.pageHorizontal,
                          0,
                          AppSpacing.pageHorizontal,
                          AppSpacing.xxl,
                        ),
                        itemCount: state.roles.length,
                        separatorBuilder: (_, _) =>
                            const SizedBox(height: AppSpacing.sm),
                        itemBuilder: (BuildContext context, int index) {
                          final TeamRole role = state.roles[index];
                          return _RoleTile(
                            role: role,
                            onTap: () => _open(
                              RoleDetailScreen(
                                roleId: role.id,
                                onOwnAccessChanged: widget.onOwnAccessChanged,
                              ),
                            ),
                          );
                        },
                      ),
                    TeamStatus.ready => ListView.separated(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.pageHorizontal,
                        0,
                        AppSpacing.pageHorizontal,
                        AppSpacing.xxl,
                      ),
                      itemCount: state.members.length,
                      separatorBuilder: (_, _) =>
                          const SizedBox(height: AppSpacing.sm),
                      itemBuilder: (BuildContext context, int index) {
                        final TeamMember member = state.members[index];
                        return _MemberTile(
                          member: member,
                          onTap: () => _open(
                            MemberDetailScreen(
                              memberId: member.id,
                              onShare: widget.onShare,
                              onOwnAccessChanged: widget.onOwnAccessChanged,
                            ),
                          ),
                        );
                      },
                    ),
                  },
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _MemberTile extends StatelessWidget {
  const _MemberTile({required this.member, required this.onTap});

  final TeamMember member;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final String branches = member.allBranches
        ? l10n.teamAllBranchesShort
        : member.branches.map((b) => b.code).join(', ');
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: <Widget>[
              BusinessAvatar(
                initials: member.initials,
                size: 44,
                fontSize: 16,
                borderRadius: 22,
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(member.displayName, style: AppTextStyles.bodyStrong),
                    Text(
                      <String>[member.roleName, branches].join(' · '),
                      style: AppTextStyles.captionSmall,
                    ),
                    if (member.lastLoginAt case final DateTime last)
                      Text(
                        l10n.teamLastLogin(DateFormatter.shortDateTime(last)),
                        style: AppTextStyles.captionSmall,
                      ),
                  ],
                ),
              ),
              if (member.isOwner)
                StatusPill(
                  label: l10n.teamOwner,
                  background: AppColors.goldSurface,
                  foreground: AppColors.goldText,
                )
              else if (member.isSuspended)
                StatusPill(
                  label: l10n.teamSuspended,
                  background: AppColors.errorSurface,
                  foreground: AppColors.errorText,
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RoleTile extends StatelessWidget {
  const _RoleTile({required this.role, required this.onTap});

  final TeamRole role;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: <Widget>[
              const CircleAvatar(
                radius: 22,
                backgroundColor: AppColors.surfaceMuted,
                child: Icon(
                  Icons.shield_outlined,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(role.name, style: AppTextStyles.bodyStrong),
                    Text(
                      <String>[
                        l10n.teamRoleMemberCount(role.memberCount),
                        l10n.teamRolePermissionCount(role.permissions.length),
                      ].join(' · '),
                      style: AppTextStyles.captionSmall,
                    ),
                    if (role.description.isNotEmpty)
                      Text(
                        role.description,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.captionSmall,
                      ),
                  ],
                ),
              ),
              if (role.isSystem)
                StatusPill(
                  label: l10n.teamRoleTemplate,
                  background: AppColors.goldSurface,
                  foreground: AppColors.goldText,
                ),
            ],
          ),
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/date_formatter.dart';
import '../../../../core/utils/money_formatter.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/key_value_row.dart';
import '../../../../core/widgets/load_more_listener.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../../core/widgets/status_pill.dart';
import '../../domain/entities/cash_session.dart';
import '../cubit/cash_sessions_cubit.dart';

/// "Historial de cierres": every session of the branch, newest first, with
/// what each close was short or over.
class CashSessionsScreen extends StatefulWidget {
  const CashSessionsScreen({
    required this.onBack,
    required this.onOpenSession,
    super.key,
  });

  final VoidCallback onBack;
  final ValueChanged<CashSession> onOpenSession;

  @override
  State<CashSessionsScreen> createState() => _CashSessionsScreenState();
}

class _CashSessionsScreenState extends State<CashSessionsScreen> {
  @override
  void initState() {
    super.initState();
    context.read<CashSessionsCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<CashSessionsCubit, CashSessionsState>(
          builder: (BuildContext context, CashSessionsState state) {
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
                    title: l10n.cashSessionsTitle,
                    onBack: widget.onBack,
                  ),
                ),
                Expanded(
                  child: switch (state.status) {
                    CashSessionsStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    CashSessionsStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.cashSessionsLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    CashSessionsStatus.ready when state.sessions.isEmpty =>
                      Padding(
                        padding: const EdgeInsets.all(AppSpacing.xxl),
                        child: EmptyStateView(
                          icon: Icons.point_of_sale_rounded,
                          title: l10n.cashSessionsEmptyTitle,
                          message: l10n.cashSessionsEmptyMessage,
                        ),
                      ),
                    CashSessionsStatus.ready => LoadMoreListener(
                      hasMore: state.hasMore,
                      onLoadMore: context.read<CashSessionsCubit>().loadMore,
                      child: ListView.separated(
                        padding: const EdgeInsets.fromLTRB(
                          AppSpacing.pageHorizontal,
                          0,
                          AppSpacing.pageHorizontal,
                          AppSpacing.xxl,
                        ),
                        itemCount:
                            state.sessions.length +
                            (state.isLoadingMore ? 1 : 0),
                        separatorBuilder: (_, _) =>
                            const SizedBox(height: AppSpacing.sm),
                        itemBuilder: (BuildContext context, int index) {
                          if (index == state.sessions.length) {
                            return const Padding(
                              padding: EdgeInsets.all(AppSpacing.lg),
                              child: Center(child: CircularProgressIndicator()),
                            );
                          }
                          final CashSession session = state.sessions[index];
                          return _SessionTile(
                            session: session,
                            onTap: () => widget.onOpenSession(session),
                          );
                        },
                      ),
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

class _SessionTile extends StatelessWidget {
  const _SessionTile({required this.session, required this.onTap});

  final CashSession session;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: AppCard(
        child: Row(
          children: <Widget>[
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    '${session.cashRegisterName} · '
                    '${DateFormatter.shortDate(session.openedAt)}',
                    style: AppTextStyles.bodyStrong,
                  ),
                  Text(
                    session.isOpen
                        ? l10n.cashSessionsOpenedBy(session.openedByName)
                        : l10n.cashSessionsClosedBy(
                            session.closedByName ?? session.openedByName,
                          ),
                    style: AppTextStyles.captionSmall,
                  ),
                ],
              ),
            ),
            _DifferencePill(session: session),
          ],
        ),
      ),
    );
  }
}

/// "Cuadró", "− Bs 10" or "Abierta".
class _DifferencePill extends StatelessWidget {
  const _DifferencePill({required this.session});

  final CashSession session;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final double? difference = session.difference;
    if (session.isOpen || difference == null) {
      return StatusPill(
        label: l10n.cashSessionsOpen,
        background: AppColors.infoSurface,
        foreground: AppColors.infoText,
      );
    }
    if (difference.abs() < 0.01) {
      return StatusPill(
        label: l10n.cashSessionsBalanced,
        background: AppColors.successSurface,
        foreground: AppColors.successTextStrong,
      );
    }
    final bool short = difference < 0;
    return StatusPill(
      label: '${short ? '−' : '+'} ${MoneyFormatter.format(difference.abs())}',
      background: short ? AppColors.errorSurface : AppColors.warningSurface,
      foreground: short ? AppColors.errorText : AppColors.warningText,
    );
  }
}

/// One close: who opened and closed it, what it sold by method, what went
/// in and out, and what was expected against what was counted.
class CashSessionDetailScreen extends StatefulWidget {
  const CashSessionDetailScreen({required this.onBack, super.key});

  final VoidCallback onBack;

  @override
  State<CashSessionDetailScreen> createState() =>
      _CashSessionDetailScreenState();
}

class _CashSessionDetailScreenState extends State<CashSessionDetailScreen> {
  @override
  void initState() {
    super.initState();
    context.read<CashSessionDetailCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<CashSessionDetailCubit, CashSessionDetailState>(
          builder: (BuildContext context, CashSessionDetailState state) {
            final CashSession? session = state.session;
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
                    title: session?.cashRegisterName ?? l10n.cashSessionsTitle,
                    subtitle: session == null
                        ? null
                        : DateFormatter.longDate(session.openedAt),
                    onBack: widget.onBack,
                  ),
                ),
                Expanded(
                  child: switch (state.status) {
                    CashSessionDetailStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    _ when session == null => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.cashSessionsLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    _ => _SessionDetail(session: session),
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

class _SessionDetail extends StatelessWidget {
  const _SessionDetail({required this.session});

  final CashSession session;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final CashSnapshot? snapshot = session.snapshot;
    return ListView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.pageHorizontal,
        0,
        AppSpacing.pageHorizontal,
        AppSpacing.xxl,
      ),
      children: <Widget>[
        AppCard(
          child: Column(
            children: <Widget>[
              KeyValueRow(
                label: l10n.cashSessionsOpenedLabel,
                value:
                    '${session.openedByName} · '
                    '${DateFormatter.time(session.openedAt)}',
              ),
              if (session.closedAt case final DateTime closedAt) ...<Widget>[
                const SizedBox(height: AppSpacing.sm),
                KeyValueRow(
                  label: l10n.cashSessionsClosedLabel,
                  value:
                      '${session.closedByName ?? ''} · '
                      '${DateFormatter.time(closedAt)}',
                ),
              ],
              const SizedBox(height: AppSpacing.sm),
              KeyValueRow(
                label: l10n.cashRegisterOpeningAmount,
                value: MoneyFormatter.format(session.openingAmount),
              ),
            ],
          ),
        ),
        if (snapshot != null) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          AppCard(
            child: Column(
              children: <Widget>[
                for (final PaymentMethod method
                    in snapshot.sales.usedMethods) ...<Widget>[
                  KeyValueRow(
                    label: l10n.cashRegisterSalesByMethod(
                      method.name.toLowerCase(),
                    ),
                    value: MoneyFormatter.format(
                      snapshot.sales.totalFor(method),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                ],
                if (snapshot.sales.refundCount > 0) ...<Widget>[
                  KeyValueRow(
                    label: l10n.cashRegisterRefunds(snapshot.sales.refundCount),
                    value:
                        '− ${MoneyFormatter.format(snapshot.sales.refundTotal)}',
                  ),
                  const SizedBox(height: AppSpacing.sm),
                ],
                KeyValueRow(
                  label: l10n.cashRegisterCashInLabel,
                  value: '+ ${MoneyFormatter.format(snapshot.cashIn)}',
                ),
                const SizedBox(height: AppSpacing.sm),
                KeyValueRow(
                  label: l10n.cashRegisterCashOutLabel,
                  value: '− ${MoneyFormatter.format(snapshot.cashOut)}',
                ),
              ],
            ),
          ),
        ],
        if (!session.isOpen) ...<Widget>[
          const SizedBox(height: AppSpacing.md),
          AppCard(
            child: Column(
              children: <Widget>[
                if (session.expectedAmount case final double expected)
                  KeyValueRow(
                    label: l10n.cashRegisterExpectedCash,
                    value: MoneyFormatter.format(expected),
                  ),
                const SizedBox(height: AppSpacing.sm),
                KeyValueRow(
                  label: l10n.cashRegisterCountedCashLabel,
                  value: MoneyFormatter.format(session.countedAmount ?? 0),
                ),
                const SizedBox(height: AppSpacing.sm),
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: <Widget>[_DifferencePill(session: session)],
                ),
                if (session.closingNote case final String note) ...<Widget>[
                  const SizedBox(height: AppSpacing.sm),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Text(note, style: AppTextStyles.body),
                  ),
                ],
              ],
            ),
          ),
        ],
      ],
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/date_formatter.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/key_value_row.dart';
import '../../../../core/widgets/primary_button.dart';
import '../../../../core/widgets/quantity_stepper.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../../core/widgets/status_pill.dart';
import '../../../../core/widgets/tinted_banner.dart';
import '../../../auth/domain/entities/session_info.dart';
import '../../../auth/presentation/cubit/session_cubit.dart';
import '../../domain/entities/stock_transfer.dart';
import '../cubit/transfer_detail_cubit.dart';
import '../view_data/transfer_view_data.dart';

/// One transfer. At the origin a draft is sent or cancelled; at the
/// destination a transfer on its way is received, line by line.
class TransferDetailScreen extends StatefulWidget {
  const TransferDetailScreen({required this.onBack, this.onChanged, super.key});

  final VoidCallback onBack;

  /// After sending, receiving or cancelling (the list reloads).
  final VoidCallback? onChanged;

  @override
  State<TransferDetailScreen> createState() => _TransferDetailScreenState();
}

class _TransferDetailScreenState extends State<TransferDetailScreen> {
  @override
  void initState() {
    super.initState();
    context.read<TransferDetailCubit>().load();
  }

  Future<void> _run(Future<bool> Function() action, String done) async {
    final bool ok = await action();
    if (!mounted || !ok) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(done)));
    widget.onChanged?.call();
  }

  Future<void> _confirmCancel(StockTransfer transfer) async {
    final AppLocalizations l10n = context.l10n;
    final TransferDetailCubit cubit = context.read<TransferDetailCubit>();
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (BuildContext dialogContext) => AlertDialog(
        title: Text(l10n.transferDetailCancel),
        content: Text(l10n.transferDetailCancelConfirm(transfer.displayNumber)),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(l10n.commonBack),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            style: TextButton.styleFrom(foregroundColor: AppColors.errorText),
            child: Text(l10n.transferDetailCancel),
          ),
        ],
      ),
    );
    if (confirmed ?? false) {
      await _run(cubit.cancel, l10n.transferDetailCancelled);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final SessionInfo session = context.watch<SessionCubit>().state;

    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<TransferDetailCubit, TransferDetailState>(
          listenWhen:
              (TransferDetailState previous, TransferDetailState current) =>
                  current.failure != null &&
                  previous.failure != current.failure &&
                  current.status == TransferDetailStatus.ready,
          listener: (BuildContext context, TransferDetailState state) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(state.failure!.localizedMessage(l10n))),
            );
          },
          builder: (BuildContext context, TransferDetailState state) {
            final StockTransfer? transfer = state.transfer;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    AppSpacing.xl,
                    AppSpacing.pageHorizontal,
                    0,
                  ),
                  child: PushedScreenHeader(
                    title: transfer?.displayNumber ?? l10n.transfersTitle,
                    subtitle: transfer == null
                        ? null
                        : l10n.transferDetailRoute(
                            transfer.fromBranch.name,
                            transfer.toBranch.name,
                          ),
                    onBack: widget.onBack,
                  ),
                ),
                Expanded(child: _body(context, state, session)),
                if (transfer != null)
                  _Actions(
                    transfer: transfer,
                    state: state,
                    session: session,
                    onSend: () => _run(
                      context.read<TransferDetailCubit>().send,
                      l10n.transferFormSent(transfer.displayNumber),
                    ),
                    onReceive: () => _run(
                      context.read<TransferDetailCubit>().receive,
                      l10n.transferDetailReceivedDone,
                    ),
                    onCancel: () => _confirmCancel(transfer),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _body(
    BuildContext context,
    TransferDetailState state,
    SessionInfo session,
  ) {
    final AppLocalizations l10n = context.l10n;
    final StockTransfer? transfer = state.transfer;
    if (state.status == TransferDetailStatus.loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (transfer == null) {
      return Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: EmptyStateView(
          icon: Icons.local_shipping_outlined,
          title: l10n.transfersLoadFailed,
          message: state.failure?.localizedMessage(l10n) ?? '',
        ),
      );
    }
    final bool receiving = _canReceive(transfer, session);
    final TransferDetailCubit cubit = context.read<TransferDetailCubit>();

    return ListView(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.pageHorizontal,
        AppSpacing.lg,
        AppSpacing.pageHorizontal,
        AppSpacing.xxl,
      ),
      children: <Widget>[
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              StatusPill(
                label: transfer.status.label(l10n),
                background: transfer.status.background,
                foreground: transfer.status.foreground,
              ),
              const SizedBox(height: AppSpacing.md),
              KeyValueRow(
                label: l10n.transferDetailCreated,
                value: DateFormatter.shortDateTime(transfer.createdAt),
              ),
              if (transfer.sentAt case final DateTime sentAt)
                KeyValueRow(
                  label: l10n.transferDetailSentAt,
                  value: DateFormatter.shortDateTime(sentAt),
                ),
              if (transfer.receivedAt case final DateTime receivedAt)
                KeyValueRow(
                  label: l10n.transferDetailReceivedAt,
                  value: DateFormatter.shortDateTime(receivedAt),
                ),
              if (transfer.note case final String note) ...<Widget>[
                const SizedBox(height: AppSpacing.sm),
                Text(note, style: AppTextStyles.body),
              ],
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        if (receiving) ...<Widget>[
          TintedBanner(
            title: l10n.transferDetailReceiveHint,
            background: AppColors.infoSurface,
            foreground: AppColors.infoText,
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        Text(l10n.transferDetailLinesTitle, style: AppTextStyles.title),
        const SizedBox(height: AppSpacing.sm),
        for (int i = 0; i < transfer.lines.length; i++)
          Padding(
            padding: const EdgeInsets.only(bottom: AppSpacing.sm),
            child: _LineCard(
              line: transfer.lines[i],
              received: receiving ? state.received[i] : null,
              onReceived: receiving
                  ? (int units) => cubit.receivedChanged(i, units)
                  : null,
            ),
          ),
        if (transfer.totalShortage > 0)
          Text(
            l10n.transferDetailShortageTotal(transfer.totalShortage),
            style: AppTextStyles.bodyStrong.copyWith(
              color: AppColors.errorText,
            ),
          ),
      ],
    );
  }
}

bool _canSend(StockTransfer transfer, SessionInfo session) =>
    transfer.status == TransferStatus.draft &&
    transfer.fromBranch.id == session.branch?.id &&
    session.can('stock.transfer_send');

bool _canReceive(StockTransfer transfer, SessionInfo session) =>
    transfer.status == TransferStatus.sent &&
    transfer.toBranch.id == session.branch?.id &&
    session.can('stock.transfer_receive');

class _Actions extends StatelessWidget {
  const _Actions({
    required this.transfer,
    required this.state,
    required this.session,
    required this.onSend,
    required this.onReceive,
    required this.onCancel,
  });

  final StockTransfer transfer;
  final TransferDetailState state;
  final SessionInfo session;
  final VoidCallback onSend;
  final VoidCallback onReceive;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final List<Widget> actions = <Widget>[
      if (_canSend(transfer, session)) ...<Widget>[
        PrimaryButton(
          label: l10n.transferDetailSend,
          icon: Icons.local_shipping_outlined,
          isLoading: state.isBusy,
          onPressed: onSend,
        ),
        TextButton(
          onPressed: state.isBusy ? null : onCancel,
          style: TextButton.styleFrom(foregroundColor: AppColors.errorText),
          child: Text(l10n.transferDetailCancel),
        ),
      ],
      if (_canReceive(transfer, session))
        PrimaryButton(
          label: l10n.transferDetailReceive(state.totalReceived),
          icon: Icons.call_received_rounded,
          isLoading: state.isBusy,
          onPressed: onReceive,
        ),
    ];
    if (actions.isEmpty) return const SizedBox.shrink();
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        border: Border(top: BorderSide(color: AppColors.divider)),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.pageHorizontal,
          AppSpacing.md,
          AppSpacing.pageHorizontal,
          AppSpacing.lg,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: actions,
        ),
      ),
    );
  }
}

class _LineCard extends StatelessWidget {
  const _LineCard({required this.line, this.received, this.onReceived});

  final StockTransferLine line;

  /// Units that arrived, while receiving.
  final int? received;
  final ValueChanged<int>? onReceived;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final int? arrived = received ?? line.quantityReceived;
    final int missing = arrived == null ? 0 : line.quantitySent - arrived;
    return AppCard(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.md,
        AppSpacing.md,
      ),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  transferLineName(line),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.bodyStrong,
                ),
                Text(
                  <String>[
                    l10n.transferDetailSentUnits(line.quantitySent),
                    if (arrived != null && onReceived == null)
                      l10n.transferDetailReceivedUnits(arrived),
                    if (missing > 0) l10n.transferDetailShortage(missing),
                  ].join(' · '),
                  style: AppTextStyles.captionSmall.copyWith(
                    color: missing > 0 ? AppColors.errorText : null,
                  ),
                ),
              ],
            ),
          ),
          if (onReceived case final ValueChanged<int> change)
            QuantityStepper(
              quantity: received!,
              buttonSize: 36,
              onIncrement: () => change(received! + 1),
              onDecrement: () => change(received! - 1),
            ),
        ],
      ),
    );
  }
}

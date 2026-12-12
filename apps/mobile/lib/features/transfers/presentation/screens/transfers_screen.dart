import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/date_formatter.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/filter_chip_bar.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../../core/widgets/status_pill.dart';
import '../../domain/entities/stock_transfer.dart';
import '../cubit/transfers_cubit.dart';
import '../view_data/transfer_view_data.dart';

/// "Transferencias": stock coming to this branch ("Por recibir") and stock
/// it sent ("Enviadas").
class TransfersScreen extends StatefulWidget {
  const TransfersScreen({
    required this.onBack,
    required this.onOpenTransfer,
    this.onNewTransfer,
    super.key,
  });

  final VoidCallback onBack;
  final ValueChanged<StockTransfer> onOpenTransfer;

  /// Without `stock.transfer_send` there is no "Nueva transferencia".
  final VoidCallback? onNewTransfer;

  @override
  State<TransfersScreen> createState() => _TransfersScreenState();
}

class _TransfersScreenState extends State<TransfersScreen> {
  @override
  void initState() {
    super.initState();
    context.read<TransfersCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final TransfersCubit cubit = context.read<TransfersCubit>();

    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<TransfersCubit, TransfersState>(
          builder: (BuildContext context, TransfersState state) {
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
                    title: l10n.transfersTitle,
                    subtitle: l10n.transfersSubtitle,
                    onBack: widget.onBack,
                    trailing: switch (widget.onNewTransfer) {
                      final VoidCallback create => IconButton.filledTonal(
                        tooltip: l10n.transfersNew,
                        onPressed: create,
                        icon: const Icon(Icons.add_rounded),
                      ),
                      null => null,
                    },
                  ),
                ),
                FilterChipBar<TransferDirection>(
                  selectedValue: state.direction,
                  onSelected: cubit.directionSelected,
                  options: <FilterChipOption<TransferDirection>>[
                    FilterChipOption<TransferDirection>(
                      value: TransferDirection.incoming,
                      label: l10n.transfersIncoming,
                    ),
                    FilterChipOption<TransferDirection>(
                      value: TransferDirection.outgoing,
                      label: l10n.transfersOutgoing,
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.md),
                Expanded(child: _body(context, state)),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _body(BuildContext context, TransfersState state) {
    final AppLocalizations l10n = context.l10n;
    if (state.status == TransfersStatus.loading && state.transfers.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }
    if (state.status == TransfersStatus.failure) {
      return Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: EmptyStateView(
          icon: Icons.cloud_off_rounded,
          title: l10n.transfersLoadFailed,
          message: state.failure?.localizedMessage(l10n) ?? '',
        ),
      );
    }
    if (state.transfers.isEmpty) {
      final bool incoming = state.direction == TransferDirection.incoming;
      return Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: EmptyStateView(
          icon: Icons.local_shipping_outlined,
          title: incoming
              ? l10n.transfersEmptyIncomingTitle
              : l10n.transfersEmptyOutgoingTitle,
          message: incoming
              ? l10n.transfersEmptyIncomingMessage
              : l10n.transfersEmptyOutgoingMessage,
        ),
      );
    }
    return RefreshIndicator(
      onRefresh: context.read<TransfersCubit>().load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.pageHorizontal,
          0,
          AppSpacing.pageHorizontal,
          AppSpacing.xxl,
        ),
        itemCount: state.transfers.length,
        separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.md),
        itemBuilder: (BuildContext context, int index) {
          final StockTransfer transfer = state.transfers[index];
          return _TransferCard(
            transfer: transfer,
            incoming: state.direction == TransferDirection.incoming,
            onTap: () => widget.onOpenTransfer(transfer),
          );
        },
      ),
    );
  }
}

class _TransferCard extends StatelessWidget {
  const _TransferCard({
    required this.transfer,
    required this.incoming,
    required this.onTap,
  });

  final StockTransfer transfer;
  final bool incoming;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Text(
                    transfer.displayNumber,
                    style: AppTextStyles.bodyStrong,
                  ),
                ),
                StatusPill(
                  label: transfer.status.label(l10n),
                  background: transfer.status.background,
                  foreground: transfer.status.foreground,
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              incoming
                  ? l10n.transfersFrom(transfer.fromBranch.name)
                  : l10n.transfersTo(transfer.toBranch.name),
              style: AppTextStyles.body,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              <String>[
                l10n.transfersUnits(transfer.totalUnits),
                DateFormatter.shortDateTime(
                  transfer.sentAt ?? transfer.createdAt,
                ),
              ].join(' · '),
              style: AppTextStyles.captionSmall,
            ),
          ],
        ),
      ),
    );
  }
}

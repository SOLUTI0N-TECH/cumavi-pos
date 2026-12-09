import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/labeled_field.dart';
import '../../../core/widgets/primary_button.dart';
import '../../../core/widgets/quantity_stepper.dart';
import '../../../core/widgets/screen_header.dart';
import '../../../core/widgets/tinted_banner.dart';
import '../domain/purchase_orders.dart';
import 'purchase_detail_cubit.dart';

/// "Recibir mercadería" of an order: the units of each product that came
/// in this delivery (all that is pending, to start with).
class ReceivePurchaseScreen extends StatefulWidget {
  const ReceivePurchaseScreen({
    required this.onClose,
    required this.onSaved,
    super.key,
  });

  final VoidCallback onClose;

  /// After the goods entered the stock.
  final ValueChanged<PurchaseOrder> onSaved;

  @override
  State<ReceivePurchaseScreen> createState() => _ReceivePurchaseScreenState();
}

class _ReceivePurchaseScreenState extends State<ReceivePurchaseScreen> {
  @override
  void initState() {
    super.initState();
    context.read<ReceivePurchaseCubit>().load();
  }

  void _onState(BuildContext context, ReceivePurchaseState state) {
    if (state.status == ReceivePurchaseStatus.saved) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(context.l10n.purchaseReceiveSaved(state.totalUnits)),
        ),
      );
      widget.onSaved(state.order!);
      return;
    }
    if (state.failure case final failure?) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(failure.localizedMessage(context.l10n))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final ReceivePurchaseCubit cubit = context.read<ReceivePurchaseCubit>();

    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<ReceivePurchaseCubit, ReceivePurchaseState>(
          listenWhen:
              (ReceivePurchaseState previous, ReceivePurchaseState current) =>
                  previous.status != current.status ||
                  previous.failure != current.failure,
          listener: _onState,
          builder: (BuildContext context, ReceivePurchaseState state) {
            final PurchaseOrder? order = state.order;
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
                    title: l10n.purchaseReceiveTitle,
                    subtitle: order == null
                        ? null
                        : '${order.displayNumber} · ${order.supplier.name}',
                    onBack: widget.onClose,
                    isCloseAction: true,
                  ),
                ),
                Expanded(
                  child: switch (state.status) {
                    ReceivePurchaseStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    ReceivePurchaseStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.receipt_long_outlined,
                        title: l10n.purchasesLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    _ => ListView(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.pageHorizontal,
                        AppSpacing.lg,
                        AppSpacing.pageHorizontal,
                        AppSpacing.xxl,
                      ),
                      children: <Widget>[
                        TintedBanner(
                          title: l10n.purchaseReceiveHint(
                            order?.branchName ?? '',
                          ),
                          background: AppColors.infoSurface,
                          foreground: AppColors.infoText,
                        ),
                        const SizedBox(height: AppSpacing.md),
                        for (final PurchaseOrderLine line in state.pendingLines)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: AppSpacing.sm,
                            ),
                            child: _LineCard(
                              line: line,
                              quantity: state.quantities[line.id] ?? 0,
                              onChanged: (int quantity) =>
                                  cubit.quantityChanged(line.id, quantity),
                            ),
                          ),
                        const SizedBox(height: AppSpacing.md),
                        LabeledField(
                          label: l10n.inventoryNoteLabel,
                          optionalText: l10n.catalogProductFormOptional,
                          child: TextField(
                            onChanged: cubit.noteChanged,
                            textCapitalization: TextCapitalization.sentences,
                          ),
                        ),
                      ],
                    ),
                  },
                ),
                if (order != null)
                  DecoratedBox(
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
                      child: PrimaryButton(
                        label: l10n.purchaseReceiveSave(state.totalUnits),
                        icon: Icons.move_to_inbox_rounded,
                        isLoading: state.status == ReceivePurchaseStatus.saving,
                        onPressed: state.canSubmit ? cubit.submit : null,
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _LineCard extends StatelessWidget {
  const _LineCard({
    required this.line,
    required this.quantity,
    required this.onChanged,
  });

  final PurchaseOrderLine line;
  final int quantity;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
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
                  line.displayName,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.bodyStrong,
                ),
                Text(
                  l10n.purchaseReceivePending(line.quantityPending),
                  style: AppTextStyles.captionSmall,
                ),
              ],
            ),
          ),
          QuantityStepper(
            quantity: quantity,
            buttonSize: 36,
            onIncrement: () => onChanged(quantity + 1),
            onDecrement: () => onChanged(quantity - 1),
          ),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/money_formatter.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/quantity_stepper.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../purchases/domain/purchase_orders.dart';
import '../../domain/stock_alerts.dart';
import '../cubit/reorder_cubit.dart';

/// The chosen items of [group] as a message for its supplier.
String reorderMessage(
  AppLocalizations l10n,
  ReorderGroup group,
  Map<String, int> quantities,
) {
  final StringBuffer buffer = StringBuffer()
    ..writeln(switch (group.supplier) {
      final PurchaseSupplierRef supplier => l10n.reorderMessageGreeting(
        supplier.name,
      ),
      null => l10n.reorderMessageGreetingNoSupplier,
    })
    ..writeln();
  for (final ReorderItem item in group.items) {
    final int quantity = quantities[item.key] ?? 0;
    if (quantity > 0) {
      buffer.writeln(l10n.reorderMessageLine(quantity, item.displayName));
    }
  }
  buffer
    ..writeln()
    ..write(l10n.reorderMessageThanks);
  return buffer.toString();
}

/// "Reponer stock": what is at or below its minimum, by the supplier it was
/// last bought from, with the units to order. Each group becomes a purchase
/// order draft ([onCreateOrder], `null` without `purchase.create`) or a
/// message to its supplier.
class ReorderScreen extends StatefulWidget {
  const ReorderScreen({required this.onBack, this.onCreateOrder, super.key});

  final VoidCallback onBack;

  /// Opens the purchase form with the draft; completes when it closes.
  final Future<void> Function(PurchaseOrderDraft draft)? onCreateOrder;

  @override
  State<ReorderScreen> createState() => _ReorderScreenState();
}

class _ReorderScreenState extends State<ReorderScreen> {
  @override
  void initState() {
    super.initState();
    context.read<ReorderCubit>().load();
  }

  Future<void> _share(ReorderGroup group) async {
    final ReorderCubit cubit = context.read<ReorderCubit>();
    final AppLocalizations l10n = context.l10n;
    final Failure? failure = await cubit.share(
      group,
      reorderMessage(l10n, group, cubit.state.quantities),
    );
    if (failure == null || !mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(failure.localizedMessage(l10n))));
  }

  Future<void> _createOrder(
    Future<void> Function(PurchaseOrderDraft draft) open,
    ReorderGroup group,
  ) async {
    final ReorderCubit cubit = context.read<ReorderCubit>();
    await open(cubit.draftFor(group));
    // What was ordered now counts as coming.
    if (mounted) await cubit.load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<ReorderCubit, ReorderState>(
          builder: (BuildContext context, ReorderState state) {
            final ReorderList? list = state.list;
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
                    title: l10n.reorderTitle,
                    subtitle: list == null || list.count == 0
                        ? null
                        : l10n.reorderSubtitle(list.count),
                    onBack: widget.onBack,
                  ),
                ),
                Expanded(child: _body(context, state)),
              ],
            );
          },
        ),
      ),
    );
  }

  Widget _body(BuildContext context, ReorderState state) {
    final AppLocalizations l10n = context.l10n;
    final ReorderList? list = state.list;
    if (state.status == ReorderStatus.loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (list == null) {
      return Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: EmptyStateView(
          icon: Icons.inventory_2_outlined,
          title: l10n.reorderLoadFailed,
          message: state.failure?.localizedMessage(l10n) ?? '',
          action: TextButton(
            onPressed: context.read<ReorderCubit>().load,
            child: Text(l10n.commonRetry),
          ),
        ),
      );
    }
    if (list.groups.isEmpty) {
      return Padding(
        padding: const EdgeInsets.all(AppSpacing.xxl),
        child: EmptyStateView(
          icon: Icons.task_alt_rounded,
          title: l10n.reorderEmptyTitle,
          message: l10n.reorderEmptyMessage,
        ),
      );
    }
    final Future<void> Function(PurchaseOrderDraft draft)? create =
        widget.onCreateOrder;
    return RefreshIndicator(
      onRefresh: context.read<ReorderCubit>().load,
      child: ListView.separated(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.pageHorizontal,
          0,
          AppSpacing.pageHorizontal,
          AppSpacing.xxl,
        ),
        itemCount: list.groups.length,
        separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.md),
        itemBuilder: (BuildContext context, int index) {
          final ReorderGroup group = list.groups[index];
          return _GroupCard(
            group: group,
            state: state,
            onShare: () => _share(group),
            onCreateOrder: create == null
                ? null
                : () => _createOrder(create, group),
          );
        },
      ),
    );
  }
}

class _GroupCard extends StatelessWidget {
  const _GroupCard({
    required this.group,
    required this.state,
    required this.onShare,
    this.onCreateOrder,
  });

  final ReorderGroup group;
  final ReorderState state;
  final VoidCallback onShare;
  final VoidCallback? onCreateOrder;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final ReorderCubit cubit = context.read<ReorderCubit>();
    final int selected = state.selectedIn(group);
    final PurchaseSupplierRef? supplier = group.supplier;
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          Row(
            children: <Widget>[
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      supplier?.name ?? l10n.reorderNoSupplier,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: AppTextStyles.bodyStrong.copyWith(
                        color: supplier == null
                            ? AppColors.textSecondary
                            : null,
                      ),
                    ),
                    Text(
                      l10n.reorderSelectedCount(selected),
                      style: AppTextStyles.captionSmall,
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: l10n.reorderShareTooltip,
                onPressed: selected == 0 ? null : onShare,
                icon: Icon(
                  supplier?.phone == null
                      ? Icons.ios_share_rounded
                      : Icons.chat_outlined,
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.xs),
          const Divider(height: 1),
          for (final ReorderItem item in group.items)
            _ItemRow(
              item: item,
              quantity: state.quantityOf(item),
              onToggle: () => cubit.toggled(item),
              onQuantity: (int quantity) =>
                  cubit.quantityChanged(item, quantity),
            ),
          if (onCreateOrder case final VoidCallback create) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            FilledButton.tonalIcon(
              onPressed: selected == 0 ? null : create,
              icon: const Icon(Icons.receipt_long_outlined, size: 18),
              label: Text(l10n.reorderCreateOrder),
            ),
          ],
        ],
      ),
    );
  }
}

class _ItemRow extends StatelessWidget {
  const _ItemRow({
    required this.item,
    required this.quantity,
    required this.onToggle,
    required this.onQuantity,
  });

  final ReorderItem item;
  final int quantity;
  final VoidCallback onToggle;
  final ValueChanged<int> onQuantity;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final double? cost = item.lastUnitCost;
    final List<String> details = <String>[
      if (item.incoming > 0) l10n.reorderItemIncoming(item.incoming),
      if (cost != null) l10n.reorderItemLastCost(MoneyFormatter.format(cost)),
    ];
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
      child: Row(
        children: <Widget>[
          Checkbox(
            value: quantity > 0,
            onChanged: (_) => onToggle(),
            materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
            visualDensity: VisualDensity.compact,
          ),
          const SizedBox(width: AppSpacing.xs),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  item.displayName,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.bodySmallStrong,
                ),
                Text(
                  item.minFromBusiness
                      ? l10n.reorderItemStockDefault(
                          item.quantity,
                          item.minStock,
                        )
                      : l10n.reorderItemStock(item.quantity, item.minStock),
                  style: AppTextStyles.captionSmall.copyWith(
                    color: item.isOut
                        ? AppColors.errorText
                        : AppColors.warningText,
                  ),
                ),
                if (details.isNotEmpty)
                  Text(
                    details.join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.captionSmall,
                  ),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          QuantityStepper(
            quantity: quantity,
            buttonSize: 36,
            onIncrement: () => onQuantity(quantity + 1),
            onDecrement: () => onQuantity(quantity - 1),
          ),
        ],
      ),
    );
  }
}

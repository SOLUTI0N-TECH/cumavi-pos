import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/utils/money_formatter.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/filter_chip_bar.dart';
import '../../../core/widgets/load_more_listener.dart';
import '../../../core/widgets/screen_header.dart';
import '../domain/purchase_orders.dart';
import '../domain/suppliers.dart';
import 'purchase_orders_cubit.dart';
import 'purchase_view_data.dart';
import 'suppliers_cubit.dart';
import 'suppliers_screen.dart';

enum PurchasesTab { orders, suppliers }

/// "Compras": the purchase orders and the suppliers of the business.
class PurchasesScreen extends StatefulWidget {
  const PurchasesScreen({
    required this.onBack,
    required this.onOpenOrder,
    this.onNewOrder,
    this.onOpenSupplier,
    this.onAddSupplier,
    this.initialTab = PurchasesTab.orders,
    super.key,
  });

  final VoidCallback onBack;

  /// Opens an order; the list reloads when it comes back.
  final Future<void> Function(PurchaseOrder order) onOpenOrder;

  /// "Nueva orden"; `null` without `purchase.create`.
  final Future<void> Function()? onNewOrder;

  /// Edits a supplier; `null` without `supplier.manage`.
  final Future<void> Function(Supplier supplier)? onOpenSupplier;

  /// "Nuevo proveedor"; `null` without `supplier.manage`.
  final Future<void> Function()? onAddSupplier;
  final PurchasesTab initialTab;

  @override
  State<PurchasesScreen> createState() => _PurchasesScreenState();
}

class _PurchasesScreenState extends State<PurchasesScreen> {
  late PurchasesTab _tab = widget.initialTab;

  @override
  void initState() {
    super.initState();
    context.read<PurchaseOrdersCubit>().load();
    context.read<SuppliersCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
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
                title: l10n.purchasesTitle,
                onBack: widget.onBack,
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.pageHorizontal,
                0,
                AppSpacing.pageHorizontal,
                AppSpacing.md,
              ),
              child: SegmentedButton<PurchasesTab>(
                showSelectedIcon: false,
                segments: <ButtonSegment<PurchasesTab>>[
                  ButtonSegment<PurchasesTab>(
                    value: PurchasesTab.orders,
                    label: Text(l10n.purchasesTabOrders),
                    icon: const Icon(Icons.receipt_long_outlined),
                  ),
                  ButtonSegment<PurchasesTab>(
                    value: PurchasesTab.suppliers,
                    label: Text(l10n.purchasesTabSuppliers),
                    icon: const Icon(Icons.local_shipping_outlined),
                  ),
                ],
                selected: <PurchasesTab>{_tab},
                onSelectionChanged: (Set<PurchasesTab> selected) =>
                    setState(() => _tab = selected.single),
              ),
            ),
            Expanded(
              child: switch (_tab) {
                PurchasesTab.orders => PurchaseOrdersPane(
                  onOpenOrder: widget.onOpenOrder,
                  onNewOrder: widget.onNewOrder,
                ),
                PurchasesTab.suppliers => SuppliersPane(
                  onOpenSupplier: widget.onOpenSupplier,
                  onAddSupplier: widget.onAddSupplier,
                ),
              },
            ),
          ],
        ),
      ),
    );
  }
}

/// Status chips, "Nueva orden" and the orders.
class PurchaseOrdersPane extends StatelessWidget {
  const PurchaseOrdersPane({
    required this.onOpenOrder,
    this.onNewOrder,
    super.key,
  });

  final Future<void> Function(PurchaseOrder order) onOpenOrder;
  final Future<void> Function()? onNewOrder;

  Future<void> _then(BuildContext context, Future<void> navigation) async {
    await navigation;
    if (context.mounted) await context.read<PurchaseOrdersCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final PurchaseOrdersCubit cubit = context.read<PurchaseOrdersCubit>();
    final Future<void> Function()? onNew = onNewOrder;
    return BlocBuilder<PurchaseOrdersCubit, PurchaseOrdersState>(
      builder: (BuildContext context, PurchaseOrdersState state) {
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            FilterChipBar<PurchaseListFilter>(
              options: <FilterChipOption<PurchaseListFilter>>[
                for (final PurchaseListFilter filter
                    in PurchaseListFilter.values)
                  FilterChipOption<PurchaseListFilter>(
                    value: filter,
                    label: filter.label(l10n),
                  ),
              ],
              selectedValue: state.filter,
              onSelected: cubit.filterChanged,
            ),
            const SizedBox(height: AppSpacing.md),
            Expanded(
              child: switch (state.status) {
                PurchaseOrdersStatus.loading => const Center(
                  child: CircularProgressIndicator(),
                ),
                PurchaseOrdersStatus.failure => Padding(
                  padding: const EdgeInsets.all(AppSpacing.xxl),
                  child: EmptyStateView(
                    icon: Icons.receipt_long_outlined,
                    title: l10n.purchasesLoadFailed,
                    message: state.failure?.localizedMessage(l10n) ?? '',
                  ),
                ),
                PurchaseOrdersStatus.ready when state.orders.isEmpty => Padding(
                  padding: const EdgeInsets.all(AppSpacing.xxl),
                  child: EmptyStateView(
                    icon: Icons.receipt_long_outlined,
                    title: l10n.purchasesEmptyTitle,
                    message: l10n.purchasesEmptyMessage,
                  ),
                ),
                PurchaseOrdersStatus.ready => RefreshIndicator(
                  onRefresh: cubit.load,
                  child: LoadMoreListener(
                    hasMore: state.hasMore,
                    onLoadMore: cubit.loadMore,
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.pageHorizontal,
                        0,
                        AppSpacing.pageHorizontal,
                        AppSpacing.xxl,
                      ),
                      itemCount:
                          state.orders.length + (state.isLoadingMore ? 1 : 0),
                      separatorBuilder: (_, _) =>
                          const SizedBox(height: AppSpacing.sm),
                      itemBuilder: (BuildContext context, int index) {
                        if (index == state.orders.length) {
                          return const Padding(
                            padding: EdgeInsets.all(AppSpacing.lg),
                            child: Center(child: CircularProgressIndicator()),
                          );
                        }
                        final PurchaseOrder order = state.orders[index];
                        return PurchaseOrderCard(
                          order: order,
                          onTap: () => _then(context, onOpenOrder(order)),
                        );
                      },
                    ),
                  ),
                ),
              },
            ),
            if (onNew != null)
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
                  child: FilledButton.icon(
                    onPressed: () => _then(context, onNew()),
                    icon: const Icon(Icons.add_rounded),
                    label: Text(l10n.purchasesNewOrder),
                  ),
                ),
              ),
          ],
        );
      },
    );
  }
}

/// An order in the list: number, status, supplier, units and total.
class PurchaseOrderCard extends StatelessWidget {
  const PurchaseOrderCard({
    required this.order,
    required this.onTap,
    super.key,
  });

  final PurchaseOrder order;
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
                    order.supplier.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.bodyStrong,
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Text(
                  MoneyFormatter.format(order.total),
                  style: AppTextStyles.bodyStrong,
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              <String>[
                order.displayNumber,
                DateFormatter.dayMonth(order.createdAt),
                if (order.isDraft)
                  l10n.purchaseCardUnitsOrdered(order.unitsOrdered)
                else
                  l10n.purchaseCardUnits(
                    order.unitsReceived,
                    order.unitsOrdered,
                  ),
              ].join(' · '),
              style: AppTextStyles.captionSmall,
            ),
            const SizedBox(height: AppSpacing.sm),
            Row(
              children: <Widget>[
                order.statusPill(l10n),
                const Spacer(),
                if (order.canReceive)
                  if (order.expectedDate case final DateTime expected)
                    Text(
                      l10n.purchaseCardExpected(
                        DateFormatter.dayMonth(expected),
                      ),
                      style: AppTextStyles.captionSmall,
                    ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

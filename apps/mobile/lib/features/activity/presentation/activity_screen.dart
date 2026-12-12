import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_radius.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/key_value_row.dart';
import '../../../core/widgets/load_more_listener.dart';
import '../../../core/widgets/screen_header.dart';
import '../domain/activity.dart';
import 'activity_cubit.dart';

/// "Actividad": who cancelled, adjusted, changed the team or failed a PIN,
/// by day, newest first.
class ActivityScreen extends StatefulWidget {
  const ActivityScreen({required this.onBack, super.key});

  final VoidCallback onBack;

  @override
  State<ActivityScreen> createState() => _ActivityScreenState();
}

class _ActivityScreenState extends State<ActivityScreen> {
  @override
  void initState() {
    super.initState();
    context.read<ActivityCubit>().load();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<ActivityCubit, ActivityState>(
          builder: (BuildContext context, ActivityState state) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    AppSpacing.xl,
                    AppSpacing.pageHorizontal,
                    AppSpacing.md,
                  ),
                  child: PushedScreenHeader(
                    title: l10n.activityTitle,
                    onBack: widget.onBack,
                  ),
                ),
                _FilterChips(selected: state.filter),
                const SizedBox(height: AppSpacing.md),
                Expanded(
                  child: switch (state.status) {
                    ActivityStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    ActivityStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.activityLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    ActivityStatus.ready when state.entries.isEmpty => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.history_rounded,
                        title: l10n.activityEmptyTitle,
                        message: l10n.activityEmptyMessage,
                      ),
                    ),
                    ActivityStatus.ready => _ActivityList(state: state),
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

class _FilterChips extends StatelessWidget {
  const _FilterChips({required this.selected});

  final ActivityFilter selected;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.pageHorizontal,
      ),
      child: Row(
        children: <Widget>[
          for (final ActivityFilter filter in ActivityFilter.values)
            Padding(
              padding: const EdgeInsets.only(right: AppSpacing.sm),
              child: ChoiceChip(
                label: Text(filterLabel(l10n, filter)),
                selected: filter == selected,
                onSelected: (_) =>
                    context.read<ActivityCubit>().load(filter: filter),
              ),
            ),
        ],
      ),
    );
  }

  static String filterLabel(AppLocalizations l10n, ActivityFilter filter) =>
      switch (filter) {
        ActivityFilter.all => l10n.activityFilterAll,
        ActivityFilter.sales => l10n.activityFilterSales,
        ActivityFilter.cash => l10n.activityFilterCash,
        ActivityFilter.inventory => l10n.activityFilterInventory,
        ActivityFilter.purchases => l10n.activityFilterPurchases,
        ActivityFilter.team => l10n.activityFilterTeam,
        ActivityFilter.access => l10n.activityFilterAccess,
      };
}

/// Day headers and entries, flattened for one lazy list.
class _ActivityList extends StatelessWidget {
  const _ActivityList({required this.state});

  final ActivityState state;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final List<Object> rows = <Object>[];
    DateTime? day;
    for (final ActivityEntry entry in state.entries) {
      final DateTime at = entry.createdAt;
      final DateTime entryDay = DateTime(at.year, at.month, at.day);
      if (entryDay != day) {
        day = entryDay;
        rows.add(entryDay);
      }
      rows.add(entry);
    }
    if (state.isLoadingMore) rows.add(const _Loading());

    return LoadMoreListener(
      hasMore: state.hasMore,
      onLoadMore: context.read<ActivityCubit>().loadMore,
      child: ListView.builder(
        padding: const EdgeInsets.fromLTRB(
          AppSpacing.pageHorizontal,
          0,
          AppSpacing.pageHorizontal,
          AppSpacing.xxl,
        ),
        itemCount: rows.length,
        itemBuilder: (BuildContext context, int index) => switch (rows[index]) {
          final DateTime day => Padding(
            padding: EdgeInsets.only(
              top: index == 0 ? 0 : AppSpacing.lg,
              bottom: AppSpacing.sm,
              left: AppSpacing.xs,
            ),
            child: Text(
              _dayLabel(l10n, day).toUpperCase(),
              style: AppTextStyles.captionSmallStrong.copyWith(
                color: AppColors.textSecondary,
                letterSpacing: 0.6,
              ),
            ),
          ),
          final ActivityEntry entry => _ActivityTile(entry: entry),
          _ => const Padding(
            padding: EdgeInsets.all(AppSpacing.lg),
            child: Center(child: CircularProgressIndicator()),
          ),
        },
      ),
    );
  }

  static String _dayLabel(AppLocalizations l10n, DateTime day) {
    final DateTime now = DateTime.now();
    final DateTime today = DateTime(now.year, now.month, now.day);
    if (day == today) return l10n.activityToday;
    if (day == today.subtract(const Duration(days: 1))) {
      return l10n.activityYesterday;
    }
    return DateFormatter.longDate(day);
  }
}

class _Loading {
  const _Loading();
}

class _ActivityTile extends StatelessWidget {
  const _ActivityTile({required this.entry});

  final ActivityEntry entry;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final String? detail = entry.detail;
    final String time = DateFormatter.time(entry.createdAt);
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.sm),
      child: Material(
        color: AppColors.surface,
        borderRadius: AppRadius.card,
        child: InkWell(
          onTap: () => _showDetail(context),
          borderRadius: AppRadius.card,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Row(
              children: <Widget>[
                Container(
                  height: 40,
                  width: 40,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: AppColors.surfaceMuted,
                    borderRadius: BorderRadius.circular(AppRadius.md),
                  ),
                  child: Icon(
                    activityIcon(entry.action),
                    size: 20,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(width: AppSpacing.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(
                        activitySentence(l10n, entry),
                        style: AppTextStyles.bodyStrong,
                      ),
                      Text(
                        detail == null ? time : '$detail · $time',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTextStyles.captionSmall,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _showDetail(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<void>(
      context: context,
      title: activitySentence(l10n, entry),
      builder: (BuildContext sheetContext) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          KeyValueRow(
            label: l10n.activityDetailWho,
            value: entry.userName ?? l10n.activitySomeone,
          ),
          const SizedBox(height: AppSpacing.sm),
          KeyValueRow(
            label: l10n.activityDetailWhen,
            value: DateFormatter.shortDateTime(entry.createdAt),
          ),
          const SizedBox(height: AppSpacing.sm),
          KeyValueRow(label: l10n.activityDetailAction, value: entry.action),
          for (final MapEntry<String, Object?> field in entry.data.entries)
            if (_show(field.value)) ...<Widget>[
              const SizedBox(height: AppSpacing.sm),
              KeyValueRow(label: field.key, value: _format(field.value)),
            ],
        ],
      ),
    );
  }

  static bool _show(Object? value) =>
      value != null && (value is! Iterable || value.isNotEmpty);

  static String _format(Object? value) => switch (value) {
    final Iterable<Object?> list => list.join(', '),
    final Map<Object?, Object?> map =>
      map.entries
          .map((MapEntry<Object?, Object?> e) => '${e.key}: ${e.value}')
          .join(', '),
    _ => '$value',
  };
}

IconData activityIcon(String action) => switch (action.split('.').first) {
  'sale' => Icons.receipt_long_outlined,
  'cash' || 'cash_session' => Icons.point_of_sale_rounded,
  'stock' || 'product' => Icons.inventory_2_outlined,
  'member' || 'role' => Icons.groups_outlined,
  'auth' => Icons.lock_outline_rounded,
  'customer' => Icons.people_alt_outlined,
  'purchase' => Icons.shopping_bag_outlined,
  'supplier' => Icons.local_shipping_outlined,
  _ => Icons.storefront_outlined,
};

/// "Lucía anuló una venta"; an action the app does not know shows its key.
String activitySentence(AppLocalizations l10n, ActivityEntry entry) {
  final String name = entry.userName ?? l10n.activitySomeone;
  return switch (entry.action) {
    'sale.cancelled' => l10n.activityActionSaleCancelled(name),
    'sale.returned' => l10n.activityActionSaleReturned(name),
    'cash.withdrawn' => l10n.activityActionCashWithdrawn(name),
    'cash_session.closed_with_difference' =>
      l10n.activityActionCashClosedWithDifference(name),
    'stock.adjusted' => l10n.activityActionStockAdjusted(name),
    'product.archived' => l10n.activityActionProductArchived(name),
    'product.restored' => l10n.activityActionProductRestored(name),
    'product.price_changed' => l10n.activityActionProductPriceChanged(name),
    'product.cost_changed' => l10n.activityActionProductCostChanged(name),
    'purchase.confirmed' => l10n.activityActionPurchaseConfirmed(name),
    'purchase.received' => l10n.activityActionPurchaseReceived(name),
    'purchase.cancelled' => l10n.activityActionPurchaseCancelled(name),
    'purchase.closed' => l10n.activityActionPurchaseClosed(name),
    'purchase.paid' => l10n.activityActionPurchasePaid(name),
    'supplier.created' => l10n.activityActionSupplierCreated(name),
    'supplier.updated' => l10n.activityActionSupplierUpdated(name),
    'supplier.deactivated' => l10n.activityActionSupplierDeactivated(name),
    'member.created' => l10n.activityActionMemberCreated(name),
    'member.updated' => l10n.activityActionMemberUpdated(name),
    'member.role_changed' => l10n.activityActionMemberRoleChanged(name),
    'member.suspended' => l10n.activityActionMemberSuspended(name),
    'member.removed' => l10n.activityActionMemberRemoved(name),
    'role.created' => l10n.activityActionRoleCreated(name),
    'role.updated' => l10n.activityActionRoleUpdated(name),
    'role.deleted' => l10n.activityActionRoleDeleted(name),
    'auth.password_changed' => l10n.activityActionPasswordChanged(name),
    'auth.password_reset' => l10n.activityActionPasswordReset(name),
    'auth.account_locked' => l10n.activityActionAccountLocked(name),
    'auth.pin_set' => l10n.activityActionPinSet(name),
    'auth.pin_cleared' => l10n.activityActionPinCleared(name),
    'auth.pin_failed' => l10n.activityActionPinFailed(name),
    'auth.pin_locked' => l10n.activityActionPinLocked(name),
    'auth.pin_switch' => l10n.activityActionPinSwitch(name),
    'business.created' => l10n.activityActionBusinessCreated(name),
    'business.updated' => l10n.activityActionBusinessUpdated(name),
    'business.suspended' => l10n.activityActionBusinessSuspended(name),
    'business.reactivated' => l10n.activityActionBusinessReactivated(name),
    'branch.deactivated' => l10n.activityActionBranchDeactivated(name),
    'branch.default_changed' => l10n.activityActionBranchDefaultChanged(name),
    'customer.deleted' => l10n.activityActionCustomerDeleted(name),
    'payment_method.updated' => l10n.activityActionPaymentMethodUpdated(name),
    'store.updated' => l10n.activityActionStoreUpdated(name),
    _ => l10n.activityActionUnknown(name, entry.action),
  };
}

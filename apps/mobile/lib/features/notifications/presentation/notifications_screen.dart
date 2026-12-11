import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_radius.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../../../core/widgets/screen_header.dart';
import '../domain/notifications.dart';
import 'notifications_cubit.dart';

/// "Notificaciones": the inbox behind Inicio's bell, newest first; the
/// unread ones stand out.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({
    required this.onBack,
    required this.onOpen,
    super.key,
  });

  final VoidCallback onBack;

  /// Opens what a notification is about (the order, the close…).
  final ValueChanged<NotificationTarget> onOpen;

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  NotificationsCubit get _cubit => context.read<NotificationsCubit>();

  @override
  void initState() {
    super.initState();
    _cubit.load();
  }

  Future<void> _open(AppNotification notification) async {
    final NotificationTarget? target = await _cubit.open(notification);
    if (target != null && mounted) widget.onOpen(target);
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      body: SafeArea(
        child: BlocBuilder<NotificationsCubit, NotificationsState>(
          builder: (BuildContext context, NotificationsState state) {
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
                    title: l10n.notificationsTitle,
                    subtitle: state.unreadCount == 0
                        ? null
                        : l10n.notificationsUnread(state.unreadCount),
                    onBack: widget.onBack,
                    trailing: state.unreadCount == 0
                        ? null
                        : IconButton.filledTonal(
                            tooltip: l10n.notificationsMarkAllRead,
                            onPressed: _cubit.markAllRead,
                            icon: const Icon(Icons.done_all_rounded),
                          ),
                  ),
                ),
                Expanded(
                  child: switch (state.status) {
                    NotificationsStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    NotificationsStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.notificationsLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                        action: OutlinedButton(
                          onPressed: _cubit.load,
                          child: Text(l10n.commonRetry),
                        ),
                      ),
                    ),
                    NotificationsStatus.ready when state.items.isEmpty =>
                      Padding(
                        padding: const EdgeInsets.all(AppSpacing.xxl),
                        child: EmptyStateView(
                          icon: Icons.notifications_none_rounded,
                          title: l10n.notificationsEmpty,
                          message: l10n.notificationsEmptyHint,
                        ),
                      ),
                    NotificationsStatus.ready => RefreshIndicator(
                      onRefresh: _cubit.load,
                      child: ListView.separated(
                        padding: const EdgeInsets.fromLTRB(
                          AppSpacing.pageHorizontal,
                          0,
                          AppSpacing.pageHorizontal,
                          AppSpacing.xxl,
                        ),
                        itemCount: state.items.length + (state.hasMore ? 1 : 0),
                        separatorBuilder: (_, _) =>
                            const SizedBox(height: AppSpacing.sm),
                        itemBuilder: (BuildContext context, int index) {
                          if (index == state.items.length) {
                            return Center(
                              child: TextButton(
                                onPressed: state.loadingMore
                                    ? null
                                    : _cubit.loadMore,
                                child: Text(l10n.notificationsLoadMore),
                              ),
                            );
                          }
                          final AppNotification notification =
                              state.items[index];
                          return _NotificationTile(
                            notification: notification,
                            onTap: () => _open(notification),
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

class _NotificationTile extends StatelessWidget {
  const _NotificationTile({required this.notification, required this.onTap});

  final AppNotification notification;
  final VoidCallback onTap;

  IconData get _icon => switch (notification.target) {
    OrderTarget() => Icons.shopping_bag_outlined,
    CashSessionTarget() => Icons.point_of_sale_rounded,
    TransferTarget() => Icons.local_shipping_outlined,
    PurchaseTarget() => Icons.inventory_2_outlined,
    LowStockTarget() => Icons.production_quantity_limits_rounded,
    null => Icons.notifications_none_rounded,
  };

  @override
  Widget build(BuildContext context) {
    final bool unread = notification.isUnread;
    return Material(
      color: unread ? AppColors.infoSurface : AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Icon(_icon, color: AppColors.textSecondary),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(
                      notification.title,
                      style: unread
                          ? AppTextStyles.bodyStrong
                          : AppTextStyles.bodySmallStrong,
                    ),
                    if (notification.body.isNotEmpty)
                      Text(notification.body, style: AppTextStyles.bodySmall),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      DateFormatter.shortDateTime(notification.createdAt),
                      style: AppTextStyles.captionSmall,
                    ),
                  ],
                ),
              ),
              if (unread)
                Container(
                  key: ValueKey<String>('unread-${notification.id}'),
                  width: 10,
                  height: 10,
                  margin: const EdgeInsets.only(top: AppSpacing.xs),
                  decoration: const BoxDecoration(
                    color: AppColors.info,
                    shape: BoxShape.circle,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

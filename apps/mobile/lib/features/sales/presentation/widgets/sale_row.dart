import 'package:flutter/material.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/date_formatter.dart';
import '../../../../core/utils/money_formatter.dart';
import '../../domain/entities/sale.dart';
import '../../domain/entities/sale_line.dart';
import '../view_data/payment_method_view_data.dart';

/// A sale in a list: number and time, what was sold, total and status.
class SaleRow extends StatelessWidget {
  const SaleRow({
    required this.sale,
    required this.onTap,
    this.showDate = false,
    super.key,
  });

  final Sale sale;
  final VoidCallback onTap;

  /// The day too, in lists not grouped by day.
  final bool showDate;

  /// `Polera básica (Negra · M) y 1 producto más`
  static String summaryOf(AppLocalizations l10n, Sale sale) {
    final SaleLine first = sale.lines.first;
    final String name = first.variantLabel == null
        ? first.productName
        : l10n.salesVariantProductName(first.productName, first.variantLabel!);
    final int others = sale.lines.length - 1;
    return others == 0 ? name : l10n.salesHistoryMoreProducts(others, name);
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final PaymentMethod method = sale.paymentMethod;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md + 2),
        child: Row(
          children: <Widget>[
            Container(
              height: 42,
              width: 42,
              decoration: BoxDecoration(
                color: method.tintSurface,
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: Icon(method.icon, size: 20, color: method.tintColor),
            ),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    '${sale.formattedNumber} · ${showDate ? DateFormatter.shortDateTime(sale.createdAt) : DateFormatter.time(sale.createdAt)}',
                    style: AppTextStyles.bodyStrong,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    summaryOf(l10n, sale),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.captionSmall,
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: <Widget>[
                Text(
                  MoneyFormatter.format(sale.total),
                  style: AppTextStyles.bodyStrong.copyWith(
                    decoration: sale.isCancelled
                        ? TextDecoration.lineThrough
                        : null,
                    color: sale.isCancelled ? AppColors.textSecondary : null,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  switch (sale.status) {
                    SaleStatus.cancelled => l10n.saleStatusCancelled,
                    SaleStatus.partiallyReturned =>
                      l10n.saleStatusPartiallyReturned,
                    SaleStatus.returned => l10n.saleStatusReturned,
                    SaleStatus.completed => method.localizedName(l10n),
                  },
                  style: switch (sale.status) {
                    SaleStatus.completed => AppTextStyles.captionSmall,
                    SaleStatus.cancelled =>
                      AppTextStyles.captionSmallStrong.copyWith(
                        color: AppColors.errorText,
                      ),
                    _ => AppTextStyles.captionSmallStrong.copyWith(
                      color: AppColors.infoText,
                    ),
                  },
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

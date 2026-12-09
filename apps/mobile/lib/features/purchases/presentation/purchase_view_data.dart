import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/date_formatter.dart';
import '../../../core/utils/money_formatter.dart';
import '../../../core/widgets/status_pill.dart';
import '../domain/purchase_orders.dart';

/// How the status of an order reads and looks; one closed with pending
/// units says so.
extension PurchaseOrderStatusView on PurchaseOrder {
  String statusLabel(AppLocalizations l10n) => closedWithPending
      ? l10n.purchaseStatusClosed
      : switch (status) {
          PurchaseStatus.draft => l10n.purchaseStatusDraft,
          PurchaseStatus.confirmed => l10n.purchaseStatusConfirmed,
          PurchaseStatus.partiallyReceived =>
            l10n.purchaseStatusPartiallyReceived,
          PurchaseStatus.received => l10n.purchaseStatusReceived,
          PurchaseStatus.cancelled => l10n.purchaseStatusCancelled,
        };

  StatusPill statusPill(AppLocalizations l10n) => StatusPill(
    label: statusLabel(l10n),
    height: 28,
    background: switch (status) {
      PurchaseStatus.draft => AppColors.divider,
      PurchaseStatus.confirmed => AppColors.infoSurface,
      PurchaseStatus.partiallyReceived => AppColors.warningSurface,
      PurchaseStatus.received when closedWithPending =>
        AppColors.warningSurface,
      PurchaseStatus.received => AppColors.successSurface,
      PurchaseStatus.cancelled => AppColors.errorSurface,
    },
    foreground: switch (status) {
      PurchaseStatus.draft => AppColors.inkSoft,
      PurchaseStatus.confirmed => AppColors.infoText,
      PurchaseStatus.partiallyReceived => AppColors.warningText,
      PurchaseStatus.received when closedWithPending => AppColors.warningText,
      PurchaseStatus.received => AppColors.successTextStrong,
      PurchaseStatus.cancelled => AppColors.errorText,
    },
  );
}

/// How much of the order is paid: "Sin pagar", "Pago parcial", "Pagada".
extension PurchasePaymentStatusView on PurchasePaymentStatus {
  String label(AppLocalizations l10n) => switch (this) {
    PurchasePaymentStatus.unpaid => l10n.purchasePaymentUnpaid,
    PurchasePaymentStatus.partial => l10n.purchasePaymentPartial,
    PurchasePaymentStatus.paid => l10n.purchasePaymentPaid,
  };

  StatusPill pill(AppLocalizations l10n) => StatusPill(
    label: label(l10n),
    height: 28,
    background: switch (this) {
      PurchasePaymentStatus.unpaid => AppColors.divider,
      PurchasePaymentStatus.partial => AppColors.warningSurface,
      PurchasePaymentStatus.paid => AppColors.successSurface,
    },
    foreground: switch (this) {
      PurchasePaymentStatus.unpaid => AppColors.inkSoft,
      PurchasePaymentStatus.partial => AppColors.warningText,
      PurchasePaymentStatus.paid => AppColors.successTextStrong,
    },
  );
}

extension PurchaseListFilterView on PurchaseListFilter {
  String label(AppLocalizations l10n) => switch (this) {
    PurchaseListFilter.all => l10n.purchaseFilterAll,
    PurchaseListFilter.drafts => l10n.purchaseFilterDrafts,
    PurchaseListFilter.pending => l10n.purchaseFilterPending,
    PurchaseListFilter.received => l10n.purchaseFilterReceived,
    PurchaseListFilter.cancelled => l10n.purchaseFilterCancelled,
  };
}

/// The order as a message for the supplier (`*text*` is bold in WhatsApp):
/// what to send, how many and at what cost, and the totals.
String purchaseOrderMessage(AppLocalizations l10n, PurchaseOrder order) {
  final StringBuffer buffer = StringBuffer()
    ..writeln('*${l10n.purchaseShareTitle(order.displayNumber)}*')
    ..writeln(l10n.purchaseShareSupplier(order.supplier.name))
    ..writeln(l10n.purchaseShareBranch(order.branchName));
  if (order.expectedDate case final DateTime expected) {
    buffer.writeln(
      l10n.purchaseShareExpected(DateFormatter.longDate(expected)),
    );
  }
  buffer.writeln();
  for (final PurchaseOrderLine line in order.lines) {
    buffer.writeln(
      l10n.purchaseShareLine(
        line.quantityOrdered,
        line.displayName,
        MoneyFormatter.format(line.unitCost),
      ),
    );
  }
  buffer.writeln();
  if (order.discountAmount > 0 || order.taxAmount > 0) {
    buffer.writeln(
      '${l10n.purchaseTotalsSubtotal}: ${MoneyFormatter.format(order.subtotal)}',
    );
  }
  if (order.discountAmount > 0) {
    buffer.writeln(
      '${l10n.purchaseTotalsDiscount}: '
      '− ${MoneyFormatter.format(order.discountAmount)}',
    );
  }
  if (order.taxAmount > 0) {
    buffer.writeln(
      '${l10n.purchaseTotalsTax}: ${MoneyFormatter.format(order.taxAmount)}',
    );
  }
  buffer.writeln(
    '*${l10n.purchaseTotalsTotal}: ${MoneyFormatter.format(order.total)}*',
  );
  if (order.note case final String note) {
    buffer
      ..writeln()
      ..writeln(note);
  }
  return buffer.toString().trimRight();
}

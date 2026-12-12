import 'package:flutter/material.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/stock_transfer.dart';

/// How each [TransferStatus] reads and looks.
extension TransferStatusView on TransferStatus {
  String label(AppLocalizations l10n) => switch (this) {
    TransferStatus.draft => l10n.transferStatusDraft,
    TransferStatus.sent => l10n.transferStatusSent,
    TransferStatus.received => l10n.transferStatusReceived,
    TransferStatus.cancelled => l10n.transferStatusCancelled,
  };

  Color get background => switch (this) {
    TransferStatus.draft => AppColors.divider,
    TransferStatus.sent => AppColors.infoSurface,
    TransferStatus.received => AppColors.successSurface,
    TransferStatus.cancelled => AppColors.errorSurface,
  };

  Color get foreground => switch (this) {
    TransferStatus.draft => AppColors.inkSoft,
    TransferStatus.sent => AppColors.infoText,
    TransferStatus.received => AppColors.successTextStrong,
    TransferStatus.cancelled => AppColors.errorText,
  };
}

/// `Rojo · 40` after the product, when it varies.
String transferLineName(StockTransferLine line) =>
    <String>[line.productName, ?line.variantLabel].join(' · ');

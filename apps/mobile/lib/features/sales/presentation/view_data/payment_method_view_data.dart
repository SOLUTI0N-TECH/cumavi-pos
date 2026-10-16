import 'package:flutter/material.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/theme/app_colors.dart';

/// Presentation data of a [PaymentMethodType]: icon and tint.
///
/// Keeping it out of the domain lets the entity stay free of Flutter types.
extension PaymentMethodTypeViewData on PaymentMethodType {
  IconData get icon => switch (this) {
    PaymentMethodType.cash => Icons.payments_outlined,
    PaymentMethodType.qr => Icons.qr_code_2_rounded,
    PaymentMethodType.card => Icons.credit_card_rounded,
    PaymentMethodType.bankTransfer => Icons.account_balance_rounded,
    PaymentMethodType.other => Icons.account_balance_wallet_outlined,
  };

  /// Icon color on top of [tintSurface].
  Color get tintColor => switch (this) {
    PaymentMethodType.cash => AppColors.successText,
    PaymentMethodType.qr => AppColors.infoText,
    PaymentMethodType.card => AppColors.goldText,
    PaymentMethodType.bankTransfer => AppColors.violetText,
    PaymentMethodType.other => AppColors.inkSoft,
  };

  Color get tintSurface => switch (this) {
    PaymentMethodType.cash => AppColors.successSurface,
    PaymentMethodType.qr => AppColors.infoSurface,
    PaymentMethodType.card => AppColors.goldSurface,
    PaymentMethodType.bankTransfer => AppColors.violetSurface,
    PaymentMethodType.other => AppColors.surfaceMuted,
  };

  /// Solid color used by the dashboard breakdown bar.
  Color get chartColor => switch (this) {
    PaymentMethodType.cash => AppColors.ink,
    PaymentMethodType.qr => AppColors.info,
    PaymentMethodType.card => AppColors.gold,
    PaymentMethodType.bankTransfer => AppColors.violet,
    PaymentMethodType.other => AppColors.textSecondary,
  };
}

/// A [PaymentMethod] looks like its [PaymentMethod.type].
extension PaymentMethodViewData on PaymentMethod {
  IconData get icon => type.icon;

  Color get tintColor => type.tintColor;

  Color get tintSurface => type.tintSurface;

  Color get chartColor => type.chartColor;
}

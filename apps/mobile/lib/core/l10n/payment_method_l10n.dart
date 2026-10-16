import '../../l10n/generated/app_localizations.dart';
import '../domain/payment_method.dart';

/// Default name of each [PaymentMethodType] (registration, new methods).
extension PaymentMethodTypeL10n on PaymentMethodType {
  String localizedName(AppLocalizations l10n) => switch (this) {
    PaymentMethodType.cash => l10n.paymentMethodCash,
    PaymentMethodType.qr => l10n.paymentMethodQr,
    PaymentMethodType.card => l10n.paymentMethodCard,
    PaymentMethodType.bankTransfer => l10n.paymentMethodBankTransfer,
    PaymentMethodType.other => l10n.paymentMethodOther,
  };
}

/// Name of a [PaymentMethod] on screen and on printed receipts: the one the
/// business gave it.
extension PaymentMethodL10n on PaymentMethod {
  String localizedName(AppLocalizations l10n) => name;
}

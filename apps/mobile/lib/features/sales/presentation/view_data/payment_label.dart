import '../../../../core/l10n/payment_method_l10n.dart';
import '../../../../l10n/generated/app_localizations.dart';
import '../../domain/entities/sale_payment.dart';

/// How a payment reads on the receipt: "QR · Ref. 8812".
String paymentLabel(SalePayment payment, AppLocalizations l10n) =>
    switch (payment.reference) {
      final String reference =>
        '${payment.method.localizedName(l10n)} · '
            '${l10n.receiptReferenceLabel(reference)}',
      null => payment.method.localizedName(l10n),
    };

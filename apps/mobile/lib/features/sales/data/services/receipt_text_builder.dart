import '../../../../core/l10n/l10n.dart';
import '../../../../core/utils/date_formatter.dart';
import '../../../../core/utils/money_formatter.dart';
import '../../domain/entities/receipt.dart';
import '../../domain/entities/sale.dart';
import '../../domain/entities/sale_line.dart';
import '../../domain/entities/sale_payment.dart';
import '../../presentation/view_data/payment_label.dart';

/// Texts of a receipt outside the app: the plain-text receipt for messaging
/// apps (`*text*` renders bold in WhatsApp and reads fine in an email), the
/// email subject and the exported file name.
final class ReceiptTextBuilder {
  const ReceiptTextBuilder(this._l10n);

  final AppLocalizations _l10n;

  String build(Receipt receipt) {
    final Sale sale = receipt.sale;
    final StringBuffer buffer = StringBuffer()
      ..writeln('*${businessName(receipt)}*')
      ..writeln(_l10n.receiptNumberTitle(receipt.number));
    if (receipt.markLabel(_l10n) case final String mark) {
      buffer.writeln('*$mark*');
    }
    if (receipt.referenceLabel(_l10n) case final String reference) {
      buffer.writeln(reference);
    }
    buffer.writeln(DateFormatter.receiptStamp(sale.createdAt));
    if (receipt.customerName case final String name) {
      buffer.writeln(
        <String>[
          '${_l10n.receiptCustomerLabel}: $name',
          ?receipt.customerDoc(_l10n),
        ].join(' · '),
      );
    }
    buffer.writeln();

    for (final SaleLine line in sale.lines) {
      buffer.writeln(
        '${line.quantity} x ${itemName(line)} — '
        '${MoneyFormatter.format(line.total)}',
      );
    }

    buffer.writeln();
    if (sale.discount > 0 || sale.deliveryFee > 0) {
      buffer.writeln(
        '${_l10n.receiptSubtotalLabel}: '
        '${MoneyFormatter.format(sale.subtotal)}',
      );
    }
    if (sale.discount > 0) {
      buffer.writeln(
        '${_l10n.receiptDiscountLabel}: '
        '− ${MoneyFormatter.format(sale.discount)}',
      );
    }
    if (sale.deliveryFee > 0) {
      buffer.writeln(
        '${_l10n.receiptDeliveryLabel}: '
        '${MoneyFormatter.format(sale.deliveryFee)}',
      );
    }
    buffer
      ..writeln(
        '*${receipt.totalLabel(_l10n)}: '
        '${MoneyFormatter.format(sale.total)}*',
      )
      ..writeAll(<String>[
        for (final SalePayment payment in sale.payments)
          '${paymentLabel(payment, _l10n)}: '
              '${MoneyFormatter.format(payment.received)}\n',
      ]);
    if (sale.change > 0) {
      buffer.writeln(
        '${_l10n.receiptChangeLabel}: ${MoneyFormatter.format(sale.change)}',
      );
    }
    buffer
      ..writeln()
      ..write(receipt.closingLine(_l10n));

    return buffer.toString();
  }

  String subject(Receipt receipt) =>
      _l10n.receiptEmailSubject(receipt.number, businessName(receipt));

  /// `comprobante-0019`, without extension.
  String fileName(Receipt receipt) => _l10n.receiptFileName(receipt.number);

  /// `Zapatillas urbanas (Azul · 40)`, or just the name of a simple product.
  String itemName(SaleLine line) => switch (line.variantLabel) {
    final String variantLabel => _l10n.salesVariantProductName(
      line.productName,
      variantLabel,
    ),
    null => line.productName,
  };

  String businessName(Receipt receipt) =>
      receipt.business?.name ?? _l10n.commonDefaultBusinessName;

  /// `La Paz · NIT 1234567`, or `null` when the store has no details yet.
  String? storeDetails(Receipt receipt, {String separator = ' · '}) {
    final ReceiptBranch? branch = receipt.branch;
    final List<String> parts = <String>[
      if (branch != null) _l10n.receiptBranchLabel(branch.name),
      ?branch?.address,
      if (branch?.phone case final String phone) _l10n.receiptPhone(phone),
      ?receipt.business?.department.displayName,
      if (receipt.business?.taxId case final String taxId)
        _l10n.receiptTaxId(taxId),
    ];
    return parts.isEmpty ? null : parts.join(separator);
  }
}

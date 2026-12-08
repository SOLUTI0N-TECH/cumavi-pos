import 'dart:convert';

import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/features/sales/data/services/escpos_receipt_encoder.dart';
import 'package:cumavi_pos_mobile/features/sales/data/services/receipt_text_builder.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/receipt.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/receipt_options.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_line.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_payment.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final AppLocalizations l10n = lookupAppLocalizations(const Locale('es'));

  // Two sizes of the same sneakers and a product without variants.
  final Receipt receipt = Receipt(
    sale: Sale(
      id: 'sale-20',
      number: 20,
      createdAt: DateTime(2026, 9, 18, 16, 5),
      lines: const <SaleLine>[
        SaleLine(
          id: 'l-0',
          productId: 'p-001',
          productName: 'Zapatillas urbanas',
          unitPrice: 450,
          quantity: 2,
          variantId: 'azul/40',
          variantLabel: 'Azul · 40',
        ),
        SaleLine(
          id: 'l-1',
          productId: 'p-001',
          productName: 'Zapatillas urbanas',
          unitPrice: 450,
          quantity: 1,
          variantId: 'rojo/38',
          variantLabel: 'Rojo · 38',
        ),
        SaleLine(
          id: 'l-2',
          productId: 'p-006',
          productName: 'Lentes de sol clásicos',
          unitPrice: 120,
          quantity: 1,
        ),
      ],
      discount: 0,
      payments: const <SalePayment>[
        SalePayment(
          method: DemoPaymentMethods.cash,
          amount: 1470,
          tendered: 1500,
        ),
      ],
      cashierName: 'Carla Mamani',
    ),
  );

  setUpAll(() => initializeDateFormatting('es'));

  group('ReceiptTextBuilder', () {
    final ReceiptTextBuilder builder = ReceiptTextBuilder(l10n);

    test('names the customer and their NIT', () {
      final String text = builder.build(
        Receipt(
          sale: Sale(
            id: receipt.sale.id,
            number: receipt.sale.number,
            createdAt: receipt.sale.createdAt,
            lines: receipt.sale.lines,
            discount: 0,
            payments: receipt.sale.payments,
            cashierName: receipt.sale.cashierName,
            customer: const SaleCustomer(
              id: 'cu1',
              name: 'María Flores',
              docNumber: '1023456029',
              isNit: true,
              invoiceName: 'Flores SRL',
            ),
          ),
        ),
      );

      expect(text, contains('Cliente: Flores SRL · NIT 1023456029'));
      expect(builder.build(receipt), isNot(contains('Cliente')));
    });

    test('names each line with its variant', () {
      final String text = builder.build(receipt);

      expect(text, contains('2 x Zapatillas urbanas (Azul · 40) — Bs 900,00'));
      expect(text, contains('1 x Zapatillas urbanas (Rojo · 38) — Bs 450,00'));
      expect(text, contains('1 x Lentes de sol clásicos — Bs 120,00'));
      expect(text, contains('*TOTAL: Bs 1.470,00*'));
    });

    test('lists every payment with its reference, and the branch', () {
      final Receipt split = Receipt(
        sale: Sale(
          id: 'sale-21',
          number: 21,
          createdAt: DateTime(2026, 9, 18, 16, 5),
          lines: receipt.sale.lines,
          discount: 0,
          payments: const <SalePayment>[
            SalePayment(
              method: DemoPaymentMethods.cash,
              amount: 1000,
              tendered: 1020,
            ),
            SalePayment(
              method: DemoPaymentMethods.qr,
              amount: 470,
              reference: '8812',
            ),
          ],
          cashierName: 'Carla Mamani',
        ),
        branch: const ReceiptBranch(
          name: 'Sopocachi',
          address: 'Av. 20 de Octubre 2045',
          phone: '22410000',
        ),
      );

      final String text = builder.build(split);

      expect(text, contains('Efectivo: Bs 1.020,00'));
      expect(text, contains('QR · Ref. 8812: Bs 470,00'));
      expect(text, contains('Cambio: Bs 20,00'));
      expect(
        builder.storeDetails(split),
        startsWith(
          'Sucursal Sopocachi · Av. 20 de Octubre 2045 · Tel. 22410000',
        ),
      );
    });

    test('keeps the plain name of a product without variants', () {
      expect(
        builder.itemName(receipt.sale.lines.last),
        'Lentes de sol clásicos',
      );
    });
  });

  test('the thermal receipt prints the variant in Latin-1', () async {
    final List<int> bytes = await EscPosReceiptEncoder(l10n)
        .encode(receipt, ReceiptPaperWidth.mm58);

    bool containsText(String text) {
      final List<int> encoded = latin1.encode(text);
      for (int start = 0; start <= bytes.length - encoded.length; start++) {
        int matched = 0;
        while (matched < encoded.length &&
            bytes[start + matched] == encoded[matched]) {
          matched++;
        }
        if (matched == encoded.length) return true;
      }
      return false;
    }

    expect(containsText('Zapatillas urbanas'), isTrue);
    expect(containsText('  Azul · 40'), isTrue);
    expect(containsText('  Rojo · 38'), isTrue);
  });
}

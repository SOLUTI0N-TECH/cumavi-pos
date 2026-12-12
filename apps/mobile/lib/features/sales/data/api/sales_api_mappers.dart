import '../../../../core/domain/payment_method.dart';
import '../../../../core/network/json.dart';
import '../../../payment_methods/data/remote_payment_method_repository.dart';
import '../../domain/entities/daily_sales_summary.dart';
import '../../domain/entities/sale.dart';
import '../../domain/entities/sale_line.dart';
import '../../domain/entities/sale_payment.dart';
import '../../domain/entities/sale_return.dart';

/// JSON of the sales API (`SaleDto`, `SaleReturnDto`, `SalesSummaryDto`) →
/// entities.
abstract final class SalesApiMappers {
  /// `MethodRefDto` (`{id, name, type, isCash}`), a copy of the method.
  static PaymentMethod method(Json json) => PaymentMethod(
    id: json.str('id'),
    name: json.str('name'),
    type: RemotePaymentMethodRepository.typeOf(json.str('type')),
  );

  /// [orderNumber] when known; otherwise read from the note the backend
  /// gives a charged order (`Pedido #1001`).
  static Sale sale(Json json, {int? orderNumber}) => Sale(
    id: json.str('id'),
    number: json.integer('number'),
    displayNumber: json.strOrNull('displayNumber'),
    createdAt: json.date('soldAt'),
    lines: <SaleLine>[
      for (final Json line in json.list('lines'))
        SaleLine(
          id: line.str('id'),
          productId: line.str('productId'),
          variantId: line.strOrNull('variantId'),
          productName: line.str('productName'),
          variantLabel: line.strOrNull('variantLabel'),
          unitPrice: line.number('unitPrice'),
          quantity: line.integer('quantity'),
          netTotal: line.numberOrNull('lineTotal'),
          returnable: line.integerOrNull('returnableQuantity'),
        ),
    ],
    discount: json.numberOrNull('discount') ?? 0,
    deliveryFee: json.numberOrNull('deliveryFee') ?? 0,
    payments: <SalePayment>[
      for (final Json payment in json.list('payments'))
        SalePayment(
          method: method(payment.obj('method')),
          amount: payment.number('amount'),
          tendered: payment.numberOrNull('tendered'),
          reference: payment.strOrNull('reference'),
        ),
    ],
    cashierName: json.objOrNull('cashier')?.strOrNull('name') ?? '',
    cancellation: switch (json.objOrNull('cancellation')) {
      final Json cancelled => SaleCancellation(
        reason: cancelled.str('reason'),
        cancelledAt: cancelled.date('cancelledAt'),
        cancelledBy:
            cancelled.objOrNull('cancelledBy')?.strOrNull('name') ?? '',
      ),
      null => null,
    },
    returns: <SaleReturn>[
      for (final Json saleReturn in json.list('returns')) refund(saleReturn),
    ],
    channel: json.strOrNull('channel') == 'onlineOrder'
        ? SaleChannel.onlineOrder
        : SaleChannel.pos,
    orderId: json.strOrNull('orderId'),
    orderNumber: json.strOrNull('orderId') == null
        ? null
        : orderNumber ?? _orderNumberIn(json.strOrNull('note')),
    cashSessionId: json.strOrNull('cashSessionId'),
    serverStatus: SaleStatus.values.asNameMap()[json.strOrNull('status')],
    customer: switch (json.objOrNull('customer')) {
      final Json customer => saleCustomer(customer),
      null => null,
    },
  );

  /// `SaleCustomerDto` (`{id, name, phone, docType, docNumber, invoiceName}`).
  static SaleCustomer saleCustomer(Json json) => SaleCustomer(
    id: json.str('id'),
    name: json.str('name'),
    phone: json.strOrNull('phone'),
    docNumber: json.strOrNull('docNumber'),
    isNit: json.strOrNull('docType') == 'nit',
    invoiceName: json.strOrNull('invoiceName'),
  );

  static int? _orderNumberIn(String? note) => switch (note) {
    final String text => switch (RegExp(r'#(\d+)').firstMatch(text)) {
      final RegExpMatch match => int.parse(match.group(1)!),
      null => null,
    },
    null => null,
  };

  static SaleReturn refund(Json json) => SaleReturn(
    id: json.str('id'),
    number: json.integer('number'),
    saleId: json.str('saleId'),
    lines: <SaleReturnLine>[
      for (final Json line in json.list('lines'))
        SaleReturnLine(
          saleLineId: line.str('saleLineId'),
          productId: line.str('productId'),
          productName: line.str('productName'),
          variantId: line.strOrNull('variantId'),
          variantLabel: line.strOrNull('variantLabel'),
          quantity: line.integer('quantity'),
          amount: line.number('amount'),
          restock: line['restock'] != false,
        ),
    ],
    refundMethod: method(json.obj('refundMethod')),
    reason: json.strOrNull('reason') ?? '',
    createdAt: json.date('createdAt'),
    cashierName: json.objOrNull('user')?.strOrNull('name') ?? '',
  );

  /// `SalesSummaryDto`; its totals by method are already net of refunds.
  static DailySalesSummary summary(Json json, {required DateTime date}) =>
      DailySalesSummary(
        date: date,
        saleCount: json.integerOrNull('saleCount') ?? 0,
        soldUnits: json.integerOrNull('soldUnits') ?? 0,
        totalsByMethod: _byMethod(json.list('totalsByMethod')),
        refundCount: json.integerOrNull('refundCount') ?? 0,
        refundsByMethod: _byMethod(json.list('refundsByMethod')),
      );

  static Map<PaymentMethod, double> _byMethod(List<Json> lines) =>
      <PaymentMethod, double>{
        for (final Json line in lines) method(line): line.number('amount'),
      };
}

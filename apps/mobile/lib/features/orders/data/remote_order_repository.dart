import 'dart:async';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/api_session.dart';
import '../../../core/network/json.dart';
import '../../../core/network/realtime_client.dart';
import '../../../core/utils/result.dart';
import '../../sales/data/api/sales_api_mappers.dart';
import '../../sales/domain/entities/sale.dart';
import '../../sales/domain/entities/sale_draft.dart';
import '../../sales/domain/entities/sale_payment.dart';
import '../domain/entities/order.dart';
import '../domain/entities/order_requests.dart';
import '../domain/repositories/order_repository.dart';

/// [OrderRepository] against `/v1/orders` (the active branch's orders) and
/// the branch's socket.
final class RemoteOrderRepository implements OrderRepository {
  RemoteOrderRepository({
    required ApiClient client,
    required ApiSession session,
    required RealtimeClient realtime,
  }) : _client = client,
       _session = session,
       _realtime = realtime;

  /// A branch's inbox fits in a few pages; older orders are in Ventas.
  static const int pageSize = 100;
  static const int maxPages = 3;

  final ApiClient _client;
  final ApiSession _session;
  final RealtimeClient _realtime;

  @override
  Future<Result<List<Order>>> getOrders(OrderQuery query) => guardApi(() async {
    final List<Order> orders = <Order>[];
    String? cursor;
    for (int page = 0; page < maxPages; page++) {
      final Json data = await _client.get(
        '/orders',
        query: <String, Object?>{
          'status': switch (query.statuses) {
            final Set<OrderStatus> statuses =>
              statuses.map(OrderApiMappers.statusName).join(','),
            null => null,
          },
          'cursor': cursor,
          'limit': pageSize,
        },
      ) as Json;
      orders.addAll(data.list('items').map(OrderApiMappers.order));
      cursor = data.strOrNull('nextCursor');
      if (cursor == null) break;
    }
    return orders;
  });

  @override
  Future<Result<Order>> getOrder(String id) => guardApi(
    () async => OrderApiMappers.order(await _client.get('/orders/$id') as Json),
  );

  @override
  Stream<OrderEvent> watch() {
    final List<StreamSubscription<Object?>> subscriptions =
        <StreamSubscription<Object?>>[];
    late final StreamController<OrderEvent> controller;
    controller = StreamController<OrderEvent>(
      onListen: () => subscriptions.addAll(<StreamSubscription<Object?>>[
        _realtime.events.listen((RealtimeEvent event) {
          final OrderEvent? mapped = _event(event);
          if (mapped != null) controller.add(mapped);
        }),
        _realtime.resynced.listen(
          (_) => controller.add(const OrdersResynced()),
        ),
      ]),
      onCancel: () => Future.wait(<Future<void>>[
        for (final StreamSubscription<Object?> s in subscriptions) s.cancel(),
      ]),
    );
    return controller.stream;
  }

  /// Orders of the active branch only, in case the event raced a switch.
  OrderEvent? _event(RealtimeEvent event) {
    final String? branchId = event.data.strOrNull('branchId');
    if (branchId != null && branchId != _session.branchId) return null;
    return switch (event.name) {
      'order.created' => OrderCreated(OrderApiMappers.order(event.data)),
      'order.updated' => OrderUpdated(OrderApiMappers.order(event.data)),
      _ => null,
    };
  }

  @override
  Future<Result<Order>> changeStatus(String id, OrderStatusUpdate update) =>
      guardApi(() async {
        final Json data = await _client.post(
          '/orders/$id/status',
          body: <String, Object?>{
            'to': OrderApiMappers.statusName(update.to),
            'note': ?update.note,
            'deliveryFee': ?update.deliveryFee,
          },
        ) as Json;
        return OrderApiMappers.order(data);
      });

  /// Sends only the lines whose quantity changed (0 removes one).
  @override
  Future<Result<Order>> editOrder(String id, OrderEdit edit) =>
      guardApi(() async {
        final Order current = OrderApiMappers.order(
          await _client.get('/orders/$id') as Json,
        );
        final Json data = await _client.patch(
          '/orders/$id',
          body: <String, Object?>{
            'lines': <Json>[
              for (final (int i, OrderLine line) in current.lines.indexed)
                if (i < edit.quantities.length &&
                    edit.quantities[i] != line.quantity)
                  <String, Object?>{
                    'id': line.id,
                    'quantity': edit.quantities[i],
                  },
            ],
            if (edit.deliveryFee != current.deliveryFee)
              'deliveryFee': edit.deliveryFee,
          },
        ) as Json;
        return OrderApiMappers.order(data);
      });

  @override
  Future<Result<Sale>> checkout(Order order, SaleDraft draft) => guardApi(
    () async {
      final String saleId = ApiClient.newId();
      final Json data = await _client.post(
        '/orders/${order.id}/checkout',
        body: <String, Object?>{
          'saleId': saleId,
          'cashSessionId': draft.cashSessionId,
          'soldAt': (draft.soldAt ?? DateTime.now()).toUtc().toIso8601String(),
          'payments': <Json>[
            for (final SalePayment payment in draft.payments)
              <String, Object?>{
                'paymentMethodId': payment.method.id,
                'amount': payment.amount,
                'tendered': ?payment.tendered,
                'reference': ?payment.reference,
              },
          ],
        },
        idempotencyKey: saleId,
      ) as Json;
      return SalesApiMappers.sale(data.obj('sale'), orderNumber: order.number);
    },
  );
}

/// JSON of the orders API (`OrderDto`) → entities.
abstract final class OrderApiMappers {
  /// `new` in the API.
  static String statusName(OrderStatus status) =>
      status == OrderStatus.newOrder ? 'new' : status.name;

  static OrderStatus status(String name) => name == 'new'
      ? OrderStatus.newOrder
      : OrderStatus.values.asNameMap()[name] ?? OrderStatus.newOrder;

  static Order order(Json json) {
    final Json customer = json.obj('customer');
    return Order(
      id: json.str('id'),
      number: json.integer('number'),
      createdAt: json.date('createdAt'),
      status: status(json.str('status')),
      fulfillment: json.strOrNull('fulfillment') == 'delivery'
          ? Fulfillment.delivery
          : Fulfillment.pickup,
      customer: OrderCustomer(
        name: customer.str('name'),
        phone: customer.strOrNull('phone') ?? '',
        address: customer.strOrNull('address') ?? '',
        note: customer.strOrNull('note') ?? '',
      ),
      paymentMethod: SalesApiMappers.method(json.obj('paymentMethod')),
      lines: <OrderLine>[
        for (final Json line in json.list('lines'))
          OrderLine(
            id: line.str('id'),
            productId: line.str('productId'),
            productName: line.str('productName'),
            variantId: line.strOrNull('variantId'),
            variantLabel: line.strOrNull('variantLabel'),
            unitPrice: line.number('unitPrice'),
            quantity: line.integer('quantity'),
          ),
      ],
      publicToken: json.strOrNull('publicToken') ?? '',
      deliveryFee: json.numberOrNull('deliveryFee') ?? 0,
      saleId: json.strOrNull('saleId'),
      cancelReason: json.strOrNull('cancelReason'),
      history: <OrderStatusChange>[
        for (final Json change in json.list('history'))
          OrderStatusChange(
            from: switch (change.strOrNull('from')) {
              final String from => status(from),
              null => null,
            },
            to: status(change.str('to')),
            at: change.date('at'),
            byName: change.strOrNull('byName'),
            note: change.strOrNull('note'),
            isEdit: change.flag('isEdit'),
          ),
      ],
    );
  }
}

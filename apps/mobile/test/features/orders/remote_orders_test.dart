import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/network/api_session.dart';
import 'package:cumavi_pos_mobile/core/network/json.dart';
import 'package:cumavi_pos_mobile/core/network/realtime_client.dart';
import 'package:cumavi_pos_mobile/core/network/token_store.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_session.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/repositories/cash_register_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/repositories/product_repository.dart';
import 'package:cumavi_pos_mobile/features/orders/data/remote_order_repository.dart';
import 'package:cumavi_pos_mobile/features/orders/domain/entities/order.dart';
import 'package:cumavi_pos_mobile/features/orders/domain/entities/order_requests.dart';
import 'package:cumavi_pos_mobile/features/orders/domain/repositories/order_repository.dart';
import 'package:cumavi_pos_mobile/features/orders/domain/usecases/order_usecases.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/cart.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_draft.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_payment.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

Map<String, Object?> orderDto({
  String id = 'o1',
  String status = 'new',
  String branchId = 'c1',
  double deliveryFee = 0,
}) => <String, Object?>{
  'id': id,
  'number': 1001,
  'displayNumber': '#1001',
  'branchId': branchId,
  'status': status,
  'fulfillment': 'delivery',
  'customer': <String, Object?>{
    'id': null,
    'name': 'Ana Pérez',
    'phone': '76543210',
    'address': null,
    'note': null,
  },
  'paymentMethod': <String, Object?>{'id': 'pm-qr', 'name': 'QR', 'type': 'qr'},
  'lines': <Object?>[
    <String, Object?>{
      'id': 'l1',
      'position': 1,
      'productId': 'p1',
      'variantId': null,
      'productName': 'Polera',
      'variantLabel': null,
      'unitPrice': 75,
      'quantity': 2,
      'lineTotal': 150,
    },
    <String, Object?>{
      'id': 'l2',
      'position': 2,
      'productId': 'p2',
      'variantId': 'v2',
      'productName': 'Gorra',
      'variantLabel': 'Negra',
      'unitPrice': 40,
      'quantity': 1,
      'lineTotal': 40,
    },
  ],
  'subtotal': 190,
  'deliveryFee': deliveryFee,
  'total': 190 + deliveryFee,
  'publicToken': 'tok',
  'source': 'web',
  'saleId': null,
  'cancelReason': null,
  'createdAt': '2026-10-15T14:00:00.000Z',
  'updatedAt': '2026-10-15T14:00:00.000Z',
  'history': <Object?>[
    <String, Object?>{
      'from': null,
      'to': 'new',
      'at': '2026-10-15T14:00:00.000Z',
      'byName': null,
      'note': null,
      'isEdit': false,
    },
  ],
};

Map<String, Object?> saleDto() => <String, Object?>{
  'id': 's1',
  'number': 7,
  'soldAt': '2026-10-15T15:00:00.000Z',
  'lines': <Object?>[],
  'discount': 0,
  'deliveryFee': 15,
  'payments': <Object?>[],
  'channel': 'onlineOrder',
  'orderId': 'o1',
  'note': 'Pedido #1001',
  'status': 'completed',
};

/// A socket that connects at once and answers every subscribe.
final class FakeSocket implements RealtimeSocket {
  @override
  bool connected = false;
  int connects = 0;
  String? url;
  String? Function()? token;
  Object? ackReply = <String, Object?>{'ok': true};
  final List<(String, Json)> emitted = <(String, Json)>[];
  void Function()? _onConnect;
  void Function()? _onDisconnect;
  final Map<String, void Function(Object?)> _handlers =
      <String, void Function(Object?)>{};

  @override
  void connect() {
    connects++;
    connected = true;
    _onConnect?.call();
  }

  @override
  void disconnect() {
    connected = false;
    _onDisconnect?.call();
  }

  /// The network dropped and came back.
  void reconnect() {
    disconnect();
    connect();
  }

  void push(String event, Object? data) => _handlers[event]?.call(data);

  @override
  void onConnect(void Function() handler) => _onConnect = handler;

  @override
  void onDisconnect(void Function() handler) => _onDisconnect = handler;

  @override
  void on(String event, void Function(Object? data) handler) =>
      _handlers[event] = handler;

  @override
  void emitWithAck(String event, Json data, void Function(Object? ack) ack) {
    emitted.add((event, data));
    ack(ackReply);
  }

  @override
  void dispose() {}
}

Future<ApiSession> signedIn({FakeAdapter? refresh}) async {
  final ApiSession session = ApiSession(
    baseUrl: 'http://api.test',
    store: InMemoryTokenStore(),
    dio: refresh == null ? null : dioWith(refresh, validateAll: false),
  );
  await session.start(sessionDto('a1'));
  await session.setContext(businessId: 'b1', branchId: 'c1');
  return session;
}

RealtimeClient realtimeWith(ApiSession session, FakeSocket socket) =>
    RealtimeClient(
      baseUrl: 'http://api.test',
      session: session,
      socketFactory: (String url, String? Function() token) => socket
        ..url = url
        ..token = token,
    );

final class _NoDrawer extends Fake implements CashRegisterRepository {
  @override
  Future<Result<CashSession?>> getCurrentSession() async =>
      const Success<CashSession?>(null);
}

final class _ReadyOrder extends Fake implements OrderRepository {
  @override
  Future<Result<Order>> getOrder(String id) async =>
      Success<Order>(OrderApiMappers.order(orderDto(status: 'ready')));
}

void main() {
  test('OrderDto maps to an order', () {
    final Order order = OrderApiMappers.order(orderDto(deliveryFee: 15));

    expect(order.status, OrderStatus.newOrder);
    expect(order.isDelivery, isTrue);
    expect(order.customer.address, '');
    expect(order.paymentMethod.type, PaymentMethodType.qr);
    expect(order.lines.map((OrderLine l) => l.id), <String>['l1', 'l2']);
    expect(order.lines.last.variantLabel, 'Negra');
    expect(order.total, 205);
    expect(order.history.single.to, OrderStatus.newOrder);
    expect(order.history.single.from, isNull);
    expect(OrderApiMappers.statusName(OrderStatus.newOrder), 'new');
  });

  group('against the API', () {
    Future<RemoteOrderRepository> repositoryWith(FakeAdapter adapter) async =>
        RemoteOrderRepository(
          client: await fakeClient(adapter),
          session: await signedIn(),
          realtime: realtimeWith(await signedIn(), FakeSocket()),
        );

    test('lists by status and follows the pages', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          'items': <Object?>[
            orderDto(id: request.uri.queryParameters['cursor'] ?? 'o1'),
          ],
          'nextCursor': request.uri.queryParameters['cursor'] == null
              ? 'o2'
              : null,
        }),
      );
      final RemoteOrderRepository repository = await repositoryWith(adapter);

      final List<Order> orders = (await repository.getOrders(
        const OrderQuery(
          statuses: <OrderStatus>{OrderStatus.newOrder, OrderStatus.ready},
        ),
      )).valueOrNull!;

      expect(orders.map((Order o) => o.id), <String>['o1', 'o2']);
      expect(adapter.requests.first.uri.queryParameters, <String, String>{
        'status': 'new,ready',
        'limit': '100',
      });
      expect(adapter.requests.last.uri.queryParameters['cursor'], 'o2');
    });

    test('confirms with the fee and cancels with the reason', () async {
      final FakeAdapter adapter = FakeAdapter(
        (_) => ok(orderDto(status: 'confirmed', deliveryFee: 15)),
      );
      final RemoteOrderRepository repository = await repositoryWith(adapter);

      await repository.changeStatus(
        'o1',
        const OrderStatusUpdate(to: OrderStatus.confirmed, deliveryFee: 15),
      );
      await repository.changeStatus(
        'o1',
        const OrderStatusUpdate(to: OrderStatus.cancelled, note: 'Sin stock'),
      );

      expect(adapter.requests.first.uri.path, '/v1/orders/o1/status');
      expect(adapter.requests.first.data, <String, Object?>{
        'to': 'confirmed',
        'deliveryFee': 15.0,
      });
      expect(adapter.requests.last.data, <String, Object?>{
        'to': 'cancelled',
        'note': 'Sin stock',
      });
    });

    test('an edit sends only the lines that changed', () async {
      final FakeAdapter adapter = FakeAdapter((_) => ok(orderDto()));
      final RemoteOrderRepository repository = await repositoryWith(adapter);

      await repository.editOrder(
        'o1',
        const OrderEdit(quantities: <int>[2, 0], deliveryFee: 10),
      );

      expect(adapter.requests.last.method, 'PATCH');
      expect(adapter.requests.last.data, <String, Object?>{
        'lines': <Object?>[
          <String, Object?>{'id': 'l2', 'quantity': 0},
        ],
        'deliveryFee': 10.0,
      });
    });

    test('charging is the order checkout, idempotent', () async {
      final FakeAdapter adapter = FakeAdapter(
        (_) => ok(<String, Object?>{
          'order': orderDto(status: 'delivered'),
          'sale': saleDto(),
        }),
      );
      final RemoteOrderRepository repository = await repositoryWith(adapter);
      final Order order = OrderApiMappers.order(orderDto(status: 'ready'));

      final Sale sale = (await repository.checkout(
        order,
        SaleDraft(
          cart: const Cart(deliveryFee: 15),
          payments: <SalePayment>[
            SalePayment(method: order.paymentMethod, amount: 205),
          ],
          cashSessionId: 'cs1',
          soldAt: DateTime.utc(2026, 10, 15, 15),
        ),
      )).valueOrNull!;

      final RequestOptions sent = adapter.requests.single;
      final Json body = sent.data as Json;
      expect(sent.uri.path, '/v1/orders/o1/checkout');
      expect(sent.headers['Idempotency-Key'], body['saleId']);
      expect(body['cashSessionId'], 'cs1');
      expect(body['payments'], <Object?>[
        <String, Object?>{'paymentMethodId': 'pm-qr', 'amount': 205.0},
      ]);
      expect(sale.channel, SaleChannel.onlineOrder);
      expect(sale.orderNumber, 1001);
      expect(sale.deliveryFee, 15);
    });
  });

  group('charging an order', () {
    test('needs an open drawer, even if the business sells without', () async {
      final Order order = OrderApiMappers.order(orderDto(status: 'ready'));
      final Result<Sale> result =
          await CheckoutOrder(
            orderRepository: _ReadyOrder(),
            cashRegisterRepository: _NoDrawer(),
            orderId: 'o1',
          )(
            SaleDraft(
              cart: const Cart(deliveryFee: 15),
              payments: <SalePayment>[
                SalePayment(method: order.paymentMethod, amount: 15),
              ],
            ),
          );

      expect(result.failureOrNull?.code, FailureCode.cashSessionRequired);
    });

    test('"Cobrar" says to open the drawer first', () async {
      final Result<OrderCheckout> result = await PrepareOrderCheckout(
        orderRepository: _ReadyOrder(),
        productRepository: _NoProducts(),
        cashRegisterRepository: _NoDrawer(),
      )('o1');

      expect(result.failureOrNull?.code, FailureCode.orderCheckoutNeedsDrawer);
    });
  });

  group('realtime', () {
    test('subscribes to the active business and branch', () async {
      final FakeSocket socket = FakeSocket();
      final ApiSession session = await signedIn();
      realtimeWith(session, socket);

      expect(socket.url, 'http://api.test/realtime');
      expect(socket.token!(), 'a1');
      expect(socket.emitted.single.$1, 'subscribe');
      expect(socket.emitted.single.$2, <String, Object?>{
        'businessId': 'b1',
        'branchId': 'c1',
      });

      // Another branch: the rooms change without reconnecting.
      await session.setContext(branchId: 'c2');
      await pumpEventQueue();
      expect(socket.connects, 1);
      expect(socket.emitted.last.$2['branchId'], 'c2');

      // Signed out: no socket.
      await session.end();
      await pumpEventQueue();
      expect(socket.connected, isFalse);
    });

    test(
      'orders of the branch become events; a reconnection resyncs',
      () async {
        final FakeSocket socket = FakeSocket();
        final ApiSession session = await signedIn();
        final RemoteOrderRepository repository = RemoteOrderRepository(
          client: await fakeClient(FakeAdapter((_) => ok(null))),
          session: session,
          realtime: realtimeWith(session, socket),
        );
        final List<OrderEvent> events = <OrderEvent>[];
        repository.watch().listen(events.add);
        await pumpEventQueue();

        socket
          ..push('order.created', orderDto())
          ..push('order.created', orderDto(id: 'other', branchId: 'c9'))
          ..push('order.updated', orderDto(status: 'confirmed'))
          ..reconnect();
        await pumpEventQueue();

        // The other branch's order is left out; the two streams interleave.
        expect(events, hasLength(3));
        expect(
          events.whereType<OrderCreated>().single.order.status,
          OrderStatus.newOrder,
        );
        expect(
          events.whereType<OrderUpdated>().single.order.status,
          OrderStatus.confirmed,
        );
        expect(events, contains(const OrdersResynced()));
      },
    );

    test('a rejected token is renewed and the socket comes back', () async {
      final FakeAdapter auth = FakeAdapter((_) => ok(sessionDto('a2')));
      final FakeSocket socket = FakeSocket();
      final ApiSession session = await signedIn(refresh: auth);
      realtimeWith(session, socket);

      socket
        ..disconnect()
        ..push('error', <String, Object?>{'code': 'unauthenticated'});
      await pumpEventQueue();

      expect(auth.requests.single.uri.path, '/v1/auth/refresh');
      expect(socket.connected, isTrue);
      expect(socket.token!(), 'a2');
    });
  });
}

final class _NoProducts extends Fake implements ProductRepository {}

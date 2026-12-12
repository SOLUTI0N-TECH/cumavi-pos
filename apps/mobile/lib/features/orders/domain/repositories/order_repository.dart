import '../../../../core/utils/result.dart';
import '../../../sales/domain/entities/sale.dart';
import '../../../sales/domain/entities/sale_draft.dart';
import '../entities/order.dart';
import '../entities/order_requests.dart';

/// The orders of the active branch: `/v1/orders` and its socket, or the
/// demo's in memory (`docs/modulos/ecommerce.md`).
abstract interface class OrderRepository {
  /// `GET /orders`: newest first.
  Future<Result<List<Order>>> getOrders(OrderQuery query);

  /// `GET /orders/{id}`, with its history.
  Future<Result<Order>> getOrder(String id);

  /// Orders created or changed, from this device or another one (the
  /// socket of the branch).
  Stream<OrderEvent> watch();

  /// `POST /orders/{id}/status`. The transition is checked before calling.
  Future<Result<Order>> changeStatus(String id, OrderStatusUpdate update);

  /// `PATCH /orders/{id}`.
  Future<Result<Order>> editOrder(String id, OrderEdit edit);

  /// `POST /orders/{id}/checkout`: the sale of [order] with [draft]'s
  /// payments, at the order's prices; the order ends delivered and linked
  /// to it. [draft] already carries the open drawer session.
  Future<Result<Sale>> checkout(Order order, SaleDraft draft);
}

/// The demo's way of getting orders while nothing arrives from the web: a
/// realistic new one, or one pasted from a WhatsApp link. Only registered
/// without the API.
abstract interface class DemoOrderSimulator {
  Future<Result<Order>> simulateNewOrder();

  /// Stores an order that came in a WhatsApp link; importing the same order
  /// twice returns the one already stored.
  Future<Result<Order>> importOrder(Order order);
}

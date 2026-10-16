import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../catalog/domain/entities/product.dart';
import '../../../catalog/domain/entities/product_variant.dart';
import '../../domain/entities/cart.dart';
import 'cart_state.dart';

/// Holds the sale in progress. Lives as long as the app session so moving
/// between the cart, the catalog and the checkout keeps the same cart.
class CartCubit extends Cubit<CartState> {
  CartCubit() : super(const CartState());

  /// Adds [quantity] units of [product], in [variant] when the product has
  /// variants. Returns `false` when the stock does not allow it, so the
  /// caller can explain why nothing happened.
  bool addProduct(
    Product product, {
    ProductVariant? variant,
    int quantity = 1,
  }) {
    final Cart next = state.cart.addProduct(
      product,
      variant: variant,
      quantity: quantity,
    );
    if (next == state.cart) return false;
    emit(state.copyWith(cart: next));
    return true;
  }

  /// Adds one unit to a line already in the cart. Returns `false` when the
  /// stock is exhausted.
  bool increment(String lineKey) {
    final Cart next = state.cart.incrementLine(lineKey);
    if (next == state.cart) return false;
    emit(state.copyWith(cart: next));
    return true;
  }

  void decrement(String lineKey) {
    emit(state.copyWith(cart: state.cart.decrementLine(lineKey)));
  }

  void remove(String lineKey) {
    emit(state.copyWith(cart: state.cart.removeLine(lineKey)));
  }

  void applyDiscount(double amount) {
    emit(state.copyWith(cart: state.cart.applyDiscount(amount)));
  }

  /// Empties the cart for the next sale.
  Future<void> startNewSale() async => clear();

  void clear() => emit(const CartState());
}

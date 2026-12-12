import 'package:equatable/equatable.dart';

import '../../domain/entities/cart.dart';

/// The sale in progress. Its number is known once it is saved: the store
/// gives it.
final class CartState extends Equatable {
  const CartState({this.cart = const Cart.empty()});

  final Cart cart;

  CartState copyWith({Cart? cart}) => CartState(cart: cart ?? this.cart);

  @override
  List<Object?> get props => <Object?>[cart];
}

import 'package:equatable/equatable.dart';

/// Where a transfer is: drafted at the origin, on its way, received at the
/// destination, or cancelled before leaving.
enum TransferStatus { draft, sent, received, cancelled }

/// Transfers seen from the active branch.
enum TransferDirection {
  /// Coming to this branch.
  incoming,

  /// Leaving this branch.
  outgoing,
}

final class TransferBranch extends Equatable {
  const TransferBranch({required this.id, required this.name});

  final String id;
  final String name;

  @override
  List<Object?> get props => <Object?>[id, name];
}

/// A product (or variant) of a transfer. Names are copied, like the stock
/// history.
final class StockTransferLine extends Equatable {
  const StockTransferLine({
    required this.productId,
    required this.productName,
    required this.quantitySent,
    this.variantId,
    this.variantLabel,
    this.quantityReceived,
    this.shortage = 0,
  });

  final String productId;
  final String? variantId;
  final String productName;

  /// `Rojo · 40`
  final String? variantLabel;
  final int quantitySent;

  /// `null` until it is received.
  final int? quantityReceived;

  /// Units lost on the way (sent − received).
  final int shortage;

  @override
  List<Object?> get props => <Object?>[
    productId,
    variantId,
    productName,
    variantLabel,
    quantitySent,
    quantityReceived,
    shortage,
  ];
}

/// Units moved from one branch of the business to another. Sending takes
/// them out of the origin; receiving puts what arrived into the destination.
final class StockTransfer extends Equatable {
  const StockTransfer({
    required this.id,
    required this.number,
    required this.displayNumber,
    required this.status,
    required this.fromBranch,
    required this.toBranch,
    required this.lines,
    required this.createdAt,
    this.note,
    this.sentAt,
    this.receivedAt,
  });

  final String id;
  final int number;

  /// `TR-1001`
  final String displayNumber;
  final TransferStatus status;
  final TransferBranch fromBranch;
  final TransferBranch toBranch;
  final String? note;
  final List<StockTransferLine> lines;
  final DateTime createdAt;
  final DateTime? sentAt;
  final DateTime? receivedAt;

  int get totalUnits => lines.fold(
    0,
    (int sum, StockTransferLine line) => sum + line.quantitySent,
  );

  int get totalShortage =>
      lines.fold(0, (int sum, StockTransferLine line) => sum + line.shortage);

  @override
  List<Object?> get props => <Object?>[
    id,
    number,
    displayNumber,
    status,
    fromBranch,
    toBranch,
    note,
    lines,
    createdAt,
    sentAt,
    receivedAt,
  ];
}

/// A line of a new transfer.
final class TransferDraftLine extends Equatable {
  const TransferDraftLine({
    required this.productId,
    required this.quantity,
    this.variantId,
  });

  final String productId;
  final String? variantId;
  final int quantity;

  @override
  List<Object?> get props => <Object?>[productId, variantId, quantity];
}

/// A new transfer from the active branch.
final class TransferDraft extends Equatable {
  const TransferDraft({
    required this.toBranchId,
    required this.lines,
    this.note,
  });

  final String? toBranchId;
  final List<TransferDraftLine> lines;
  final String? note;

  @override
  List<Object?> get props => <Object?>[toBranchId, lines, note];
}

/// Units that arrived of one line; lines left out arrived complete.
final class TransferLineReceipt extends Equatable {
  const TransferLineReceipt({
    required this.productId,
    required this.quantityReceived,
    this.variantId,
  });

  final String productId;
  final String? variantId;
  final int quantityReceived;

  @override
  List<Object?> get props => <Object?>[productId, variantId, quantityReceived];
}

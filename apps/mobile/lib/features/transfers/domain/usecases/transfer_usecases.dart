import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/stock_transfer.dart';
import '../repositories/transfer_repository.dart';

/// "Por recibir" or "Enviadas" of the active branch.
final class GetTransfers
    implements UseCase<List<StockTransfer>, TransferDirection> {
  const GetTransfers(this._repository);

  final TransferRepository _repository;

  @override
  Future<Result<List<StockTransfer>>> call(TransferDirection input) =>
      _repository.getTransfers(direction: input);
}

final class GetTransfer implements UseCase<StockTransfer, String> {
  const GetTransfer(this._repository);

  final TransferRepository _repository;

  @override
  Future<Result<StockTransfer>> call(String input) =>
      _repository.getTransfer(input);
}

final class GetTransferDestinations
    implements UseCase<List<TransferBranch>, NoParams> {
  const GetTransferDestinations(this._repository);

  final TransferRepository _repository;

  @override
  Future<Result<List<TransferBranch>>> call(NoParams input) =>
      _repository.getDestinations();
}

/// A new transfer: a destination and at least one line of whole units.
final class CreateTransfer implements UseCase<StockTransfer, TransferDraft> {
  const CreateTransfer(this._repository);

  final TransferRepository _repository;

  @override
  Future<Result<StockTransfer>> call(TransferDraft input) async {
    if (input.toBranchId == null) {
      return const Failed<StockTransfer>(
        ValidationFailure(FailureCode.transferDestinationRequired),
      );
    }
    if (input.lines.isEmpty) {
      return const Failed<StockTransfer>(
        ValidationFailure(FailureCode.emptyTransfer),
      );
    }
    if (input.lines.any((TransferDraftLine line) => line.quantity <= 0)) {
      return const Failed<StockTransfer>(
        ValidationFailure(FailureCode.invalidStockQuantity),
      );
    }
    final String note = input.note?.trim() ?? '';
    return _repository.create(
      TransferDraft(
        toBranchId: input.toBranchId,
        lines: input.lines,
        note: note.isEmpty ? null : note,
      ),
    );
  }
}

final class SendTransfer implements UseCase<StockTransfer, String> {
  const SendTransfer(this._repository);

  final TransferRepository _repository;

  @override
  Future<Result<StockTransfer>> call(String input) => _repository.send(input);
}

final class CancelTransfer implements UseCase<StockTransfer, String> {
  const CancelTransfer(this._repository);

  final TransferRepository _repository;

  @override
  Future<Result<StockTransfer>> call(String input) => _repository.cancel(input);
}

/// What arrived of [transfer]: [received] has the units of each line, in
/// the order of its lines.
typedef TransferArrival = ({StockTransfer transfer, List<int> received});

/// Receives a transfer; each line takes between 0 and the units sent, and
/// what is missing stays as a shortage.
final class ReceiveTransfer implements UseCase<StockTransfer, TransferArrival> {
  const ReceiveTransfer(this._repository);

  final TransferRepository _repository;

  @override
  Future<Result<StockTransfer>> call(TransferArrival input) async {
    final List<StockTransferLine> lines = input.transfer.lines;
    if (input.received.length != lines.length) {
      return const Failed<StockTransfer>(
        ValidationFailure(FailureCode.invalidStockQuantity),
      );
    }
    final List<TransferLineReceipt> partial = <TransferLineReceipt>[];
    for (int i = 0; i < lines.length; i++) {
      final int received = input.received[i];
      if (received < 0 || received > lines[i].quantitySent) {
        return const Failed<StockTransfer>(
          ValidationFailure(FailureCode.invalidStockQuantity),
        );
      }
      if (received != lines[i].quantitySent) {
        partial.add(
          TransferLineReceipt(
            productId: lines[i].productId,
            variantId: lines[i].variantId,
            quantityReceived: received,
          ),
        );
      }
    }
    return _repository.receive(input.transfer.id, lines: partial);
  }
}

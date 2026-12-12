import 'package:equatable/equatable.dart';

import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';
import '../../catalog/domain/entities/stock_level.dart';

/// How a goods receipt with a cost updates the product's cost.
enum CostUpdateMode {
  /// The last cost paid.
  last,

  /// Weighted average with the stock of every branch.
  average,

  /// It never changes by itself.
  manual,
}

/// The business's own rules (`GET /business/settings`), which the app used
/// to hardcode.
final class BusinessRules extends Equatable {
  const BusinessRules({
    this.costUpdateMode = CostUpdateMode.last,
    this.returnWindowDays = 30,
    this.lowStockThreshold = 5,
    this.allowSaleWithoutSession = false,
  });

  static const BusinessRules defaults = BusinessRules();

  static const int maxReturnWindowDays = 365;
  static const int maxLowStockThreshold = 100000;

  final CostUpdateMode costUpdateMode;

  /// Days after the sale a customer can still return units.
  final int returnWindowDays;

  /// At or below this quantity a product is reported as low stock.
  final int lowStockThreshold;

  /// Selling without an open drawer (those sales count for no register).
  final bool allowSaleWithoutSession;

  /// Makes these the rules the whole app follows (the stock level of every
  /// product reads the threshold).
  void apply() => StockRules.lowStockThreshold = lowStockThreshold;

  BusinessRules copyWith({
    CostUpdateMode? costUpdateMode,
    int? returnWindowDays,
    int? lowStockThreshold,
    bool? allowSaleWithoutSession,
  }) => BusinessRules(
    costUpdateMode: costUpdateMode ?? this.costUpdateMode,
    returnWindowDays: returnWindowDays ?? this.returnWindowDays,
    lowStockThreshold: lowStockThreshold ?? this.lowStockThreshold,
    allowSaleWithoutSession:
        allowSaleWithoutSession ?? this.allowSaleWithoutSession,
  );

  @override
  List<Object?> get props => <Object?>[
    costUpdateMode,
    returnWindowDays,
    lowStockThreshold,
    allowSaleWithoutSession,
  ];
}

/// The business's rules: in memory for the demo, `/v1/business/settings`
/// otherwise. [current] is what was last loaded (the defaults until then).
abstract interface class BusinessRulesRepository {
  BusinessRules get current;

  Future<Result<BusinessRules>> load();

  /// Saves them whole (the backend takes a partial change).
  Future<Result<BusinessRules>> save(BusinessRules rules);
}

final class GetBusinessRules implements UseCase<BusinessRules, NoParams> {
  const GetBusinessRules(this._repository);

  final BusinessRulesRepository _repository;

  @override
  Future<Result<BusinessRules>> call(NoParams input) => _repository.load();
}

/// "Ajustes del negocio": in range, like the backend.
final class SaveBusinessRules implements UseCase<BusinessRules, BusinessRules> {
  const SaveBusinessRules(this._repository);

  final BusinessRulesRepository _repository;

  @override
  Future<Result<BusinessRules>> call(BusinessRules input) async {
    final bool inRange =
        input.returnWindowDays >= 0 &&
        input.returnWindowDays <= BusinessRules.maxReturnWindowDays &&
        input.lowStockThreshold >= 0 &&
        input.lowStockThreshold <= BusinessRules.maxLowStockThreshold;
    if (!inRange) {
      return const Failed<BusinessRules>(
        ValidationFailure(FailureCode.invalidSettingValue),
      );
    }
    return _repository.save(input);
  }
}

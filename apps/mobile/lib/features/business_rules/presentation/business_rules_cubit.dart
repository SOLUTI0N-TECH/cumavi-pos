import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';
import '../domain/business_rules.dart';

enum BusinessRulesStatus { loading, ready, saving, failure }

final class BusinessRulesState extends Equatable {
  const BusinessRulesState({
    this.status = BusinessRulesStatus.loading,
    this.rules = BusinessRules.defaults,
    this.failure,
  });

  final BusinessRulesStatus status;
  final BusinessRules rules;
  final Failure? failure;

  @override
  List<Object?> get props => <Object?>[status, rules, failure];
}

/// The business's rules for the whole session (the Ventas tab asks whether
/// it may sell without a drawer), and the "Ajustes del negocio" form.
class BusinessRulesCubit extends Cubit<BusinessRulesState> {
  BusinessRulesCubit({
    required GetBusinessRules getBusinessRules,
    required SaveBusinessRules saveBusinessRules,
  }) : _getBusinessRules = getBusinessRules,
       _saveBusinessRules = saveBusinessRules,
       super(const BusinessRulesState());

  final GetBusinessRules _getBusinessRules;
  final SaveBusinessRules _saveBusinessRules;

  /// Loads them for the active business (after signing in or switching).
  Future<void> load() async {
    final Result<BusinessRules> result = await _getBusinessRules(
      const NoParams(),
    );
    if (isClosed) return;
    emit(
      BusinessRulesState(
        status: result is Success<BusinessRules>
            ? BusinessRulesStatus.ready
            : BusinessRulesStatus.failure,
        rules: result.valueOrNull ?? state.rules,
        failure: result.failureOrNull,
      ),
    );
  }

  Future<bool> save(BusinessRules rules) async {
    emit(
      BusinessRulesState(
        status: BusinessRulesStatus.saving,
        rules: state.rules,
      ),
    );
    final Result<BusinessRules> result = await _saveBusinessRules(rules);
    emit(
      BusinessRulesState(
        status: BusinessRulesStatus.ready,
        rules: result.valueOrNull ?? state.rules,
        failure: result.failureOrNull,
      ),
    );
    return result is Success<BusinessRules>;
  }
}

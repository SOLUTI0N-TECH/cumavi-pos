import '../error/exceptions.dart';
import '../error/failure.dart';
import '../utils/result.dart';

/// Codes that mean "the current state doesn't allow it" (HTTP 409/403).
const Set<FailureCode> _conflicts = <FailureCode>{
  FailureCode.conflict,
  FailureCode.emailTaken,
  FailureCode.accountLocked,
  FailureCode.businessAlreadyRegistered,
  FailureCode.slugTaken,
  FailureCode.notAMember,
  FailureCode.businessSuspended,
  FailureCode.branchForbidden,
  FailureCode.permissionDenied,
  FailureCode.branchNameTaken,
  FailureCode.branchCodeTaken,
  FailureCode.lastActiveBranch,
  FailureCode.defaultBranchRequired,
  FailureCode.cashSessionHasPendingWork,
  FailureCode.cashRegisterNameTaken,
  FailureCode.categoryNameTaken,
  FailureCode.paymentMethodNameTaken,
  FailureCode.paymentMethodRequired,
  FailureCode.productCodeTaken,
  FailureCode.productArchived,
  FailureCode.insufficientStock,
  FailureCode.invalidTransferTransition,
  FailureCode.cashSessionAlreadyOpen,
  FailureCode.cashSessionNotOpen,
  FailureCode.cashSessionRequired,
  FailureCode.cashRegisterInactive,
  FailureCode.insufficientCash,
  FailureCode.priceChanged,
  FailureCode.saleAlreadyCancelled,
  FailureCode.saleHasReturns,
  FailureCode.saleCancelWindowClosed,
  FailureCode.returnWindowClosed,
  FailureCode.returnQuantityExceeded,
  FailureCode.lastOwnerCannotLeave,
  FailureCode.memberInOtherBusiness,
  FailureCode.roleInUse,
  FailureCode.roleNameTaken,
  FailureCode.systemRoleCannotBeDeleted,
  FailureCode.pinLocked,
  FailureCode.customerPhoneTaken,
  FailureCode.supplierNameTaken,
  FailureCode.supplierInactive,
  FailureCode.invalidPurchaseTransition,
  FailureCode.receiveQuantityExceeded,
  FailureCode.paymentExceedsDue,
  FailureCode.storeClosed,
  FailureCode.invalidOrderTransition,
  FailureCode.orderNotEditable,
  FailureCode.requestInProgress,
};

/// Codes the app can't act on (connection, session, server bugs).
const Set<FailureCode> _unexpected = <FailureCode>{
  FailureCode.unexpected,
  FailureCode.networkUnavailable,
  FailureCode.sessionExpired,
  FailureCode.unauthenticated,
  FailureCode.tooManyRequests,
};

/// The [Failure] subtype for an API error, by its code.
Failure failureFromApi(DataSourceException error) {
  final FailureCode code = error.code;
  final Map<String, Object?>? details = error.details;
  final String? detail = error.detail ?? _productOf(details);
  if (_unexpected.contains(code)) return UnexpectedFailure(code);
  if (code == FailureCode.notFound || code.name.endsWith('NotFound')) {
    return NotFoundFailure(code, detail: detail, details: details);
  }
  if (_conflicts.contains(code)) {
    return ConflictFailure(code, detail: detail, details: details);
  }
  return ValidationFailure(code, detail: detail, details: details);
}

/// "Polera básica · Negra · M" of the first line of an error about lines
/// (`insufficientStock`), for its message.
String? _productOf(Map<String, Object?>? details) {
  final Object? lines = details?['lines'];
  if (lines is! List<Object?> || lines.isEmpty) return null;
  final Object? line = lines.first;
  if (line is! Map<String, Object?>) return null;
  final Object? name = line['productName'];
  if (name is! String) return null;
  final Object? variant = line['variantLabel'];
  return variant is String ? '$name · $variant' : name;
}

/// Runs an API call and turns its [DataSourceException] into a [Failed].
Future<Result<T>> guardApi<T>(Future<T> Function() action) async {
  try {
    return Success<T>(await action());
  } on DataSourceException catch (error) {
    return Failed<T>(failureFromApi(error));
  }
}

import 'package:equatable/equatable.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/failure.dart';
import '../../domain/entities/business_profile.dart';

/// Where the registration flow currently is. The screens listen to it to
/// move forward, so navigation stays a consequence of the state.
enum RegistrationStatus {
  editing,
  submitting,
  accountReady,
  businessSaved,
  completed,
  failure,
}

final class RegistrationState extends Equatable {
  const RegistrationState({
    this.status = RegistrationStatus.editing,
    this.fullName = '',
    this.phoneNumber = '',
    this.email = '',
    this.password = '',
    this.acceptedTerms = true,
    this.businessName = '',
    this.businessType = BusinessType.clothingAndFootwear,
    this.department = BoliviaDepartment.laPaz,
    this.logoPath,
    this.selectedCategories = const <String>{},
    this.acceptedPaymentMethods = const <PaymentMethodType>{
      PaymentMethodType.cash,
      PaymentMethodType.qr,
    },
    this.taxId = '',
    this.failure,
  });

  final RegistrationStatus status;

  // Step 1 — account.
  final String fullName;
  final String phoneNumber;
  final String email;
  final String password;
  final bool acceptedTerms;

  // Step 3 — business.
  final String businessName;
  final BusinessType businessType;
  final BoliviaDepartment department;
  final String? logoPath;

  // Step 4 — how they sell.
  final Set<String> selectedCategories;
  final Set<PaymentMethodType> acceptedPaymentMethods;
  final String taxId;

  final Failure? failure;

  bool get isSubmitting => status == RegistrationStatus.submitting;

  bool get canSubmitAccount {
    if (isSubmitting || !acceptedTerms) return false;
    if (fullName.trim().split(RegExp(r'\s+')).length < 2) return false;
    final int phoneDigits = phoneNumber.replaceAll(RegExp(r'\D'), '').length;
    return email.contains('@') &&
        password.length >= 8 &&
        (phoneDigits == 0 || phoneDigits == 8);
  }

  bool get canSubmitBusiness =>
      !isSubmitting && businessName.trim().length >= 3;

  bool get canSubmitSetup =>
      !isSubmitting &&
      selectedCategories.isNotEmpty &&
      acceptedPaymentMethods.isNotEmpty;

  /// Categories proposed for the chosen business type.
  List<String> get suggestedCategories => businessType.suggestedCategories;

  RegistrationState copyWith({
    RegistrationStatus? status,
    String? fullName,
    String? phoneNumber,
    String? email,
    String? password,
    bool? acceptedTerms,
    String? businessName,
    BusinessType? businessType,
    BoliviaDepartment? department,
    String? logoPath,
    Set<String>? selectedCategories,
    Set<PaymentMethodType>? acceptedPaymentMethods,
    String? taxId,
    Failure? failure,
  }) {
    return RegistrationState(
      status: status ?? this.status,
      fullName: fullName ?? this.fullName,
      phoneNumber: phoneNumber ?? this.phoneNumber,
      email: email ?? this.email,
      password: password ?? this.password,
      acceptedTerms: acceptedTerms ?? this.acceptedTerms,
      businessName: businessName ?? this.businessName,
      businessType: businessType ?? this.businessType,
      department: department ?? this.department,
      logoPath: logoPath ?? this.logoPath,
      selectedCategories: selectedCategories ?? this.selectedCategories,
      acceptedPaymentMethods:
          acceptedPaymentMethods ?? this.acceptedPaymentMethods,
      taxId: taxId ?? this.taxId,
      failure: failure,
    );
  }

  @override
  List<Object?> get props => <Object?>[
    status,
    fullName,
    phoneNumber,
    email,
    password,
    acceptedTerms,
    businessName,
    businessType,
    department,
    logoPath,
    selectedCategories,
    acceptedPaymentMethods,
    taxId,
    failure,
  ];
}

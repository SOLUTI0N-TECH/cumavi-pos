import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../../account/domain/usecases/pick_business_logo.dart';
import '../../../catalog/domain/services/photo_capturer.dart';
import '../../domain/entities/business_profile.dart';
import '../../domain/entities/sales_setup.dart';
import '../../domain/entities/user_account.dart';
import '../../domain/repositories/auth_repository.dart';
import '../../domain/usecases/account_usecases.dart';
import '../../domain/usecases/save_business_profile.dart';
import 'registration_state.dart';

/// Self-onboarding: the account (step 1), the business (step 2) and how it
/// sells (step 3). The business is created at the end in one request, with
/// its categories and payment methods. One cubit spans the whole flow so a
/// back navigation never loses what was typed.
class RegistrationCubit extends Cubit<RegistrationState> {
  RegistrationCubit({
    required RegisterAccount registerAccount,
    required RegisterBusiness registerBusiness,
    required PickBusinessLogo pickBusinessLogo,
  }) : _registerAccount = registerAccount,
       _registerBusiness = registerBusiness,
       _pickBusinessLogo = pickBusinessLogo,
       super(const RegistrationState()) {
    _selectSuggestedCategories(state.businessType);
  }

  final RegisterAccount _registerAccount;
  final RegisterBusiness _registerBusiness;
  final PickBusinessLogo _pickBusinessLogo;

  // ---------------------------------------------------------------- step 1
  void fullNameChanged(String value) => emit(state.copyWith(fullName: value));

  void phoneNumberChanged(String value) =>
      emit(state.copyWith(phoneNumber: value));

  void emailChanged(String value) => emit(state.copyWith(email: value));

  void passwordChanged(String value) => emit(state.copyWith(password: value));

  void termsToggled(bool accepted) =>
      emit(state.copyWith(acceptedTerms: accepted));

  Future<void> submitAccount() async {
    if (!state.canSubmitAccount) return;
    emit(state.copyWith(status: RegistrationStatus.submitting));
    final String phone = state.phoneNumber.replaceAll(RegExp(r'\D'), '');
    switch (await _registerAccount(
      AccountDraft(
        fullName: state.fullName,
        email: state.email,
        password: state.password,
        phoneNumber: phone.isEmpty ? null : phone,
      ),
    )) {
      case Success<UserAccount>():
        emit(state.copyWith(status: RegistrationStatus.accountReady));
      case Failed<UserAccount>(:final failure):
        _fail(failure);
    }
  }

  // ---------------------------------------------------------------- step 2
  void businessNameChanged(String value) =>
      emit(state.copyWith(businessName: value));

  void businessTypeSelected(BusinessType type) {
    emit(state.copyWith(businessType: type));
    _selectSuggestedCategories(type);
  }

  void departmentSelected(BoliviaDepartment department) =>
      emit(state.copyWith(department: department));

  /// Takes or picks the logo with the camera or the gallery. Returns the
  /// failure (e.g. camera permission denied) so the screen can explain it;
  /// cancelling the picker keeps the current logo.
  Future<Failure?> pickLogo(PhotoSource source) async {
    switch (await _pickBusinessLogo(source)) {
      case Success<String?>(:final String? value):
        if (value != null) emit(state.copyWith(logoPath: value));
        return null;
      case Failed<String?>(:final failure):
        return failure;
    }
  }

  /// Checks the business data; it is created with the setup on step 3.
  Future<void> submitBusiness() async {
    if (!state.canSubmitBusiness) return;
    final Failure? failure = SaveBusinessProfile.validate(_profileDraft());
    if (failure != null) return _fail(failure);
    emit(state.copyWith(status: RegistrationStatus.businessSaved));
  }

  // ---------------------------------------------------------------- step 3
  void categoryToggled(String category) {
    final Set<String> updated = Set<String>.of(state.selectedCategories);
    if (!updated.remove(category)) updated.add(category);
    emit(state.copyWith(selectedCategories: updated));
  }

  void paymentMethodToggled(PaymentMethodType method) {
    final Set<PaymentMethodType> updated = Set<PaymentMethodType>.of(
      state.acceptedPaymentMethods,
    );
    if (!updated.remove(method)) updated.add(method);
    emit(state.copyWith(acceptedPaymentMethods: updated));
  }

  void taxIdChanged(String value) => emit(state.copyWith(taxId: value));

  Future<void> submitSetup() async {
    if (!state.canSubmitSetup) return;
    emit(state.copyWith(status: RegistrationStatus.submitting));

    final Result<BusinessProfile> result = await _registerBusiness(
      BusinessRegistration(
        profile: _profileDraft(),
        setup: SalesSetup(
          categoryNames: state.selectedCategories.toList(),
          acceptedPaymentMethods: state.acceptedPaymentMethods,
          taxId: state.taxId.trim().isEmpty ? null : state.taxId.trim(),
        ),
      ),
    );

    switch (result) {
      case Success<BusinessProfile>():
        emit(state.copyWith(status: RegistrationStatus.completed));
      case Failed<BusinessProfile>(:final failure):
        _fail(failure);
    }
  }

  BusinessProfileDraft _profileDraft() => BusinessProfileDraft(
    name: state.businessName,
    type: state.businessType,
    department: state.department,
    logoPath: state.logoPath,
  );

  void _selectSuggestedCategories(BusinessType type) {
    emit(
      state.copyWith(
        selectedCategories: type.suggestedCategories.take(3).toSet(),
      ),
    );
  }

  void _fail(Failure failure) => emit(
    state.copyWith(status: RegistrationStatus.failure, failure: failure),
  );
}

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/error/failure.dart';
import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/utils/result.dart';
import '../../../core/widgets/labeled_field.dart';
import '../../../core/widgets/primary_button.dart';
import '../../../core/widgets/screen_header.dart';
import '../domain/quick_switch.dart';

/// "Mi PIN": 4 to 6 digits, twice, and the account password.
class SetPinScreen extends StatefulWidget {
  const SetPinScreen({
    required this.hasPin,
    required this.onSave,
    required this.onSaved,
    required this.onBack,
    super.key,
  });

  /// Changes it instead of creating it.
  final bool hasPin;
  final Future<Result<void>> Function(PinChange change) onSave;
  final VoidCallback onSaved;
  final VoidCallback onBack;

  @override
  State<SetPinScreen> createState() => _SetPinScreenState();
}

class _SetPinScreenState extends State<SetPinScreen> {
  final TextEditingController _pin = TextEditingController();
  final TextEditingController _confirmation = TextEditingController();
  final TextEditingController _password = TextEditingController();
  bool _busy = false;
  Failure? _failure;

  @override
  void dispose() {
    _pin.dispose();
    _confirmation.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _failure = null;
    });
    final Result<void> result = await widget.onSave((
      pin: _pin.text,
      confirmation: _confirmation.text,
      currentPassword: _password.text,
    ));
    if (!mounted) return;
    setState(() {
      _busy = false;
      _failure = result.failureOrNull;
    });
    if (result is Success<void>) widget.onSaved();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final bool canSave =
        !_busy &&
        _pin.text.length >= PinRules.minLength &&
        _confirmation.text.isNotEmpty &&
        _password.text.isNotEmpty;
    final List<TextInputFormatter> digits = <TextInputFormatter>[
      FilteringTextInputFormatter.digitsOnly,
      LengthLimitingTextInputFormatter(PinRules.maxLength),
    ];

    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.pageHorizontal,
                AppSpacing.xl,
                AppSpacing.pageHorizontal,
                AppSpacing.lg,
              ),
              child: PushedScreenHeader(
                title: l10n.pinFormTitle,
                subtitle: widget.hasPin
                    ? l10n.pinFormSubtitleChange
                    : l10n.pinFormSubtitleNew,
                onBack: widget.onBack,
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.pageHorizontal,
                  0,
                  AppSpacing.pageHorizontal,
                  AppSpacing.xxl,
                ),
                children: <Widget>[
                  Text(l10n.pinFormIntro, style: AppTextStyles.bodySmall),
                  const SizedBox(height: AppSpacing.lg),
                  LabeledField(
                    label: l10n.pinFormPinLabel,
                    child: TextField(
                      controller: _pin,
                      obscureText: true,
                      keyboardType: TextInputType.number,
                      inputFormatters: digits,
                      onChanged: (_) => setState(() {}),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.pinFormConfirmLabel,
                    child: TextField(
                      controller: _confirmation,
                      obscureText: true,
                      keyboardType: TextInputType.number,
                      inputFormatters: digits,
                      onChanged: (_) => setState(() {}),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.pinFormPasswordLabel,
                    child: TextField(
                      controller: _password,
                      obscureText: true,
                      autocorrect: false,
                      onChanged: (_) => setState(() {}),
                    ),
                  ),
                  if (_failure case final Failure failure) ...<Widget>[
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      failure.localizedMessage(l10n),
                      style: AppTextStyles.bodySmall.copyWith(
                        color: AppColors.errorText,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.pageHorizontal,
                AppSpacing.sm,
                AppSpacing.pageHorizontal,
                AppSpacing.xxl,
              ),
              child: PrimaryButton(
                label: l10n.pinFormSave,
                icon: Icons.pin_outlined,
                isLoading: _busy,
                onPressed: canSave ? _save : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

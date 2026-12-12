import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/theme/app_radius.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_bottom_sheet.dart';
import '../../../core/widgets/brand_mark.dart';
import '../../../core/widgets/empty_state_view.dart';
import '../domain/quick_switch.dart';
import 'quick_switch_cubit.dart';

/// What to say about the last PIN: tries left, how long it is locked, or
/// the failure itself.
String quickSwitchFailureText(AppLocalizations l10n, Failure failure) {
  final Map<String, Object?> details =
      failure.details ?? const <String, Object?>{};
  return switch (failure.code) {
    FailureCode.invalidPin when details['attemptsLeft'] is num =>
      l10n.quickSwitchAttemptsLeft((details['attemptsLeft']! as num).toInt()),
    FailureCode.pinLocked when details['retryAfterSeconds'] is num =>
      l10n.quickSwitchLockedFor(
        ((details['retryAfterSeconds']! as num) / 60).ceil(),
      ),
    _ => failure.localizedMessage(l10n),
  };
}

/// "¿Quién usa el celular?": the people with a PIN, then the PIN pad of the
/// one chosen. Needs a [QuickSwitchCubit] above.
class QuickSwitchView extends StatelessWidget {
  const QuickSwitchView({
    required this.onSwitched,
    required this.onSignInWithEmail,
    super.key,
  });

  /// The phone is someone else's now (or the same person's, unlocked).
  final ValueChanged<PinUser> onSwitched;

  /// "Entrar con correo y contraseña": for those without a PIN.
  final VoidCallback onSignInWithEmail;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return BlocConsumer<QuickSwitchCubit, QuickSwitchState>(
      listenWhen: (QuickSwitchState before, QuickSwitchState now) =>
          !before.switched && now.switched,
      listener: (BuildContext context, QuickSwitchState state) =>
          onSwitched(state.selected!),
      builder: (BuildContext context, QuickSwitchState state) {
        final PinUser? selected = state.selected;
        if (selected != null) return _PinEntry(user: selected, state: state);
        return Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            switch (state.status) {
              QuickSwitchStatus.loading => const Padding(
                padding: EdgeInsets.all(AppSpacing.xxl),
                child: Center(child: CircularProgressIndicator()),
              ),
              QuickSwitchStatus.failure => EmptyStateView(
                icon: Icons.cloud_off_rounded,
                title: l10n.quickSwitchLoadFailed,
                message: state.failure?.localizedMessage(l10n) ?? '',
              ),
              QuickSwitchStatus.ready when state.users.isEmpty => Padding(
                padding: const EdgeInsets.symmetric(vertical: AppSpacing.lg),
                child: Text(
                  l10n.quickSwitchEmpty,
                  textAlign: TextAlign.center,
                  style: AppTextStyles.bodySmall,
                ),
              ),
              QuickSwitchStatus.ready => Wrap(
                alignment: WrapAlignment.center,
                spacing: AppSpacing.md,
                runSpacing: AppSpacing.md,
                children: <Widget>[
                  for (final PinUser user in state.users)
                    _UserChoice(
                      user: user,
                      onTap: () =>
                          context.read<QuickSwitchCubit>().select(user),
                    ),
                ],
              ),
            },
            const SizedBox(height: AppSpacing.lg),
            TextButton.icon(
              onPressed: onSignInWithEmail,
              icon: const Icon(Icons.alternate_email_rounded),
              label: Text(l10n.quickSwitchSignInWithEmail),
            ),
          ],
        );
      },
    );
  }
}

class _UserChoice extends StatelessWidget {
  const _UserChoice({required this.user, required this.onTap});

  final PinUser user;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return SizedBox(
      width: 96,
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.lg),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.xs),
          child: Column(
            children: <Widget>[
              BusinessAvatar(
                initials: user.initials,
                size: 56,
                borderRadius: 28,
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                user.name,
                maxLines: 2,
                textAlign: TextAlign.center,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.bodySmall,
              ),
              Text(
                user.isCurrent ? l10n.quickSwitchYou : user.roleName,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: AppTextStyles.captionSmall,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PinEntry extends StatelessWidget {
  const _PinEntry({required this.user, required this.state});

  final PinUser user;
  final QuickSwitchState state;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final QuickSwitchCubit cubit = context.read<QuickSwitchCubit>();
    final Failure? failure = state.failure;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Text(
          l10n.quickSwitchEnterPin(user.name),
          textAlign: TextAlign.center,
          style: AppTextStyles.bodyStrong,
        ),
        const SizedBox(height: AppSpacing.md),
        PinDots(length: state.pin.length),
        SizedBox(
          height: 40,
          child: Center(
            child: state.isBusy
                ? const SizedBox.square(
                    dimension: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : failure == null
                ? null
                : Text(
                    quickSwitchFailureText(l10n, failure),
                    textAlign: TextAlign.center,
                    style: AppTextStyles.bodySmall.copyWith(
                      color: AppColors.errorText,
                    ),
                  ),
          ),
        ),
        PinPad(
          onDigit: cubit.typeDigit,
          onErase: cubit.erase,
          onConfirm: state.canSubmit ? cubit.submit : null,
        ),
        const SizedBox(height: AppSpacing.sm),
        TextButton(
          onPressed: state.isBusy ? null : cubit.unselect,
          child: Text(l10n.quickSwitchBack),
        ),
      ],
    );
  }
}

/// One dot per digit typed (up to six), the PIN never shown.
class PinDots extends StatelessWidget {
  const PinDots({required this.length, super.key});

  final int length;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.center,
      children: <Widget>[
        for (int i = 0; i < PinRules.maxLength; i++)
          Container(
            margin: const EdgeInsets.symmetric(horizontal: 6),
            height: 14,
            width: 14,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: i < length ? AppColors.ink : Colors.transparent,
              border: Border.all(
                color: i < PinRules.minLength || i < length
                    ? AppColors.ink
                    : AppColors.border,
                width: 1.5,
              ),
            ),
          ),
      ],
    );
  }
}

/// 1–9, then erase, 0 and confirm (enabled from four digits).
class PinPad extends StatelessWidget {
  const PinPad({
    required this.onDigit,
    required this.onErase,
    required this.onConfirm,
    super.key,
  });

  final ValueChanged<int> onDigit;
  final VoidCallback onErase;
  final VoidCallback? onConfirm;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    Widget key(Widget child, VoidCallback? onTap, {String? tooltip}) =>
        Expanded(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.xs),
            child: SizedBox(
              height: 56,
              child: Tooltip(
                message: tooltip ?? '',
                excludeFromSemantics: tooltip == null,
                child: Material(
                  color: AppColors.surfaceMuted,
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(AppRadius.lg),
                    onTap: onTap,
                    child: Center(child: child),
                  ),
                ),
              ),
            ),
          ),
        );
    Widget digit(int value) => key(
      Text('$value', style: AppTextStyles.bodyLargeStrong),
      () => onDigit(value),
    );
    return Column(
      children: <Widget>[
        for (final List<int> row in const <List<int>>[
          <int>[1, 2, 3],
          <int>[4, 5, 6],
          <int>[7, 8, 9],
        ])
          Row(children: <Widget>[for (final int value in row) digit(value)]),
        Row(
          children: <Widget>[
            key(
              const Icon(Icons.backspace_outlined),
              onErase,
              tooltip: l10n.quickSwitchErase,
            ),
            digit(0),
            key(
              Icon(
                Icons.check_rounded,
                color: onConfirm == null
                    ? AppColors.textPlaceholder
                    : AppColors.successText,
              ),
              onConfirm,
              tooltip: l10n.quickSwitchConfirm,
            ),
          ],
        ),
      ],
    );
  }
}

/// [QuickSwitchView] as a sheet, from "Cambiar usuario".
abstract final class QuickSwitchSheet {
  static Future<void> show(
    BuildContext context, {
    required QuickSwitchCubit Function() createCubit,
    required ValueChanged<PinUser> onSwitched,
    required VoidCallback onSignInWithEmail,
  }) {
    final AppLocalizations l10n = context.l10n;
    return AppBottomSheet.show<void>(
      context: context,
      title: l10n.quickSwitchTitle,
      subtitle: l10n.quickSwitchSubtitle,
      builder: (BuildContext sheetContext) => BlocProvider<QuickSwitchCubit>(
        create: (_) => createCubit()..load(),
        child: QuickSwitchView(
          onSwitched: (PinUser user) {
            Navigator.of(sheetContext).pop();
            onSwitched(user);
          },
          onSignInWithEmail: () {
            Navigator.of(sheetContext).pop();
            onSignInWithEmail();
          },
        ),
      ),
    );
  }
}

/// The phone is locked: whoever takes it types their PIN (`/lock`).
class LockScreen extends StatelessWidget {
  const LockScreen({
    required this.onSwitched,
    required this.onSignInWithEmail,
    super.key,
  });

  final ValueChanged<PinUser> onSwitched;
  final VoidCallback onSignInWithEmail;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return PopScope(
      canPop: false,
      child: Scaffold(
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.pageHorizontal,
                vertical: AppSpacing.xl,
              ),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    const Icon(
                      Icons.lock_outline_rounded,
                      size: 40,
                      color: AppColors.textPrimary,
                    ),
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      l10n.lockTitle,
                      textAlign: TextAlign.center,
                      style: AppTextStyles.headline,
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      l10n.lockSubtitle,
                      textAlign: TextAlign.center,
                      style: AppTextStyles.bodySmall,
                    ),
                    const SizedBox(height: AppSpacing.xl),
                    QuickSwitchView(
                      onSwitched: onSwitched,
                      onSignInWithEmail: onSignInWithEmail,
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

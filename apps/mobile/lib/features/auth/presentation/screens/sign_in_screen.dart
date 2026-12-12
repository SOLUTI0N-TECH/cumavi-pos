import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/brand_mark.dart';
import '../../../../core/widgets/labeled_field.dart';
import '../../../../core/widgets/primary_button.dart';
import '../cubit/session_cubit.dart';
import '../cubit/sign_in_cubit.dart';
import '../cubit/sign_in_state.dart';

/// Sign-in screen: email and password.
class SignInScreen extends StatefulWidget {
  const SignInScreen({
    required this.onSignedIn,
    required this.onCreateAccount,
    super.key,
  });

  final VoidCallback onSignedIn;
  final VoidCallback onCreateAccount;

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  bool _obscurePassword = true;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.surface,
      body: SafeArea(
        child: BlocConsumer<SignInCubit, SignInState>(
          listener: (BuildContext context, SignInState state) {
            if (state.status == SignInStatus.success) {
              // The session must be loaded before the shell renders.
              context.read<SessionCubit>().refresh().then((_) {
                widget.onSignedIn();
              });
            }
            if (state.status == SignInStatus.failure && state.failure != null) {
              ScaffoldMessenger.of(context).showSnackBar(
                SnackBar(
                  content: Text(state.failure!.localizedMessage(context.l10n)),
                ),
              );
            }
          },
          builder: (BuildContext context, SignInState state) {
            final SignInCubit cubit = context.read<SignInCubit>();
            final AppLocalizations l10n = context.l10n;

            return ListView(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xl,
                AppSpacing.xxxl,
                AppSpacing.xl,
                AppSpacing.xl,
              ),
              children: <Widget>[
                const BrandMark(),
                const SizedBox(height: AppSpacing.xxxl + AppSpacing.md),
                Text(l10n.authSignInTitle, style: AppTextStyles.display),
                const SizedBox(height: 6),
                Text(
                  l10n.authSignInSubtitle,
                  style: AppTextStyles.body.copyWith(
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: AppSpacing.xxl),
                _EmailForm(
                  emailController: _emailController,
                  passwordController: _passwordController,
                  obscurePassword: _obscurePassword,
                  onToggleObscure: () =>
                      setState(() => _obscurePassword = !_obscurePassword),
                ),
                const SizedBox(height: AppSpacing.xxl),
                PrimaryButton(
                  label: l10n.authSignIn,
                  isLoading: state.isSubmitting,
                  onPressed: state.canSubmit ? cubit.signInWithEmail : null,
                ),
                const SizedBox(height: AppSpacing.xxl),
                Center(
                  child: Text.rich(
                    TextSpan(
                      text: '${l10n.authSignInNoAccountPrompt}  ',
                      style: AppTextStyles.body.copyWith(
                        color: AppColors.textSecondary,
                      ),
                      children: <InlineSpan>[
                        WidgetSpan(
                          alignment: PlaceholderAlignment.middle,
                          child: GestureDetector(
                            onTap: widget.onCreateAccount,
                            child: Text(
                              l10n.authCreateAccount,
                              style: AppTextStyles.body.copyWith(
                                fontWeight: FontWeight.w700,
                                decoration: TextDecoration.underline,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// There are no recovery emails: the owner (or Cumavi support) generates a
/// temporary password.
void _showPasswordReset(BuildContext context) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(content: Text(context.l10n.authSignInPasswordResetHelp)),
  );
}

class _EmailForm extends StatelessWidget {
  const _EmailForm({
    required this.emailController,
    required this.passwordController,
    required this.obscurePassword,
    required this.onToggleObscure,
  });

  final TextEditingController emailController;
  final TextEditingController passwordController;
  final bool obscurePassword;
  final VoidCallback onToggleObscure;

  @override
  Widget build(BuildContext context) {
    final SignInCubit cubit = context.read<SignInCubit>();
    final AppLocalizations l10n = context.l10n;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        LabeledField(
          label: l10n.authEmailLabel,
          child: TextField(
            controller: emailController,
            onChanged: cubit.emailChanged,
            keyboardType: TextInputType.emailAddress,
            autocorrect: false,
            decoration: InputDecoration(hintText: l10n.authEmailHint),
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        LabeledField(
          label: l10n.authPasswordLabel,
          child: TextField(
            controller: passwordController,
            onChanged: cubit.passwordChanged,
            obscureText: obscurePassword,
            decoration: InputDecoration(
              hintText: l10n.authSignInPasswordHint,
              suffixIcon: IconButton(
                onPressed: onToggleObscure,
                tooltip: obscurePassword
                    ? l10n.authSignInShowPassword
                    : l10n.authSignInHidePassword,
                icon: Icon(
                  obscurePassword
                      ? Icons.visibility_outlined
                      : Icons.visibility_off_outlined,
                  size: 20,
                ),
              ),
            ),
          ),
        ),
        Align(
          alignment: Alignment.centerRight,
          child: TextButton(
            onPressed: () => _showPasswordReset(context),
            child: Text(l10n.authSignInForgotPassword),
          ),
        ),
      ],
    );
  }
}

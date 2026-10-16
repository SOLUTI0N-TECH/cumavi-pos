import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/date_formatter.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../domain/entities/cash_register.dart';
import '../cubit/cash_registers_cubit.dart';

/// "Cajas": the registers of the active branch. Adding one lets two
/// cashiers sell at once; an open register cannot be turned off.
class CashRegistersScreen extends StatefulWidget {
  const CashRegistersScreen({required this.onBack, this.branchName, super.key});

  final VoidCallback onBack;
  final String? branchName;

  @override
  State<CashRegistersScreen> createState() => _CashRegistersScreenState();
}

class _CashRegistersScreenState extends State<CashRegistersScreen> {
  @override
  void initState() {
    super.initState();
    context.read<CashRegistersCubit>().load();
  }

  Future<void> _edit([CashRegister? register]) async {
    final AppLocalizations l10n = context.l10n;
    final CashRegistersCubit cubit = context.read<CashRegistersCubit>();
    final String? name = await showDialog<String>(
      context: context,
      builder: (_) => _NameDialog(
        title: register == null
            ? l10n.cashRegistersAddTitle
            : l10n.cashRegistersRenameTitle,
        initial: register?.name ?? '',
      ),
    );
    if (name == null || !mounted) return;
    final bool saved = register == null
        ? await cubit.create(name)
        : await cubit.rename(register, name);
    if (saved && mounted) _toast(l10n.cashRegistersSaved);
  }

  void _toast(String message) =>
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final CashRegistersCubit cubit = context.read<CashRegistersCubit>();

    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<CashRegistersCubit, CashRegistersState>(
          listenWhen:
              (CashRegistersState previous, CashRegistersState current) =>
                  current.failure != null &&
                  previous.failure != current.failure &&
                  current.status == CashRegistersStatus.ready,
          listener: (BuildContext context, CashRegistersState state) =>
              _toast(state.failure!.localizedMessage(l10n)),
          builder: (BuildContext context, CashRegistersState state) {
            return Column(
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
                    title: l10n.cashRegistersTitle,
                    subtitle: widget.branchName,
                    onBack: widget.onBack,
                    trailing: IconButton.filledTonal(
                      tooltip: l10n.cashRegistersAddTitle,
                      onPressed: state.isBusy ? null : _edit,
                      icon: const Icon(Icons.add_rounded),
                    ),
                  ),
                ),
                if (state.isBusy) const LinearProgressIndicator(minHeight: 2),
                Expanded(
                  child: switch (state.status) {
                    CashRegistersStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    CashRegistersStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.cashRegistersLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    CashRegistersStatus.ready => ListView.separated(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.pageHorizontal,
                        0,
                        AppSpacing.pageHorizontal,
                        AppSpacing.xxl,
                      ),
                      itemCount: state.registers.length,
                      separatorBuilder: (_, _) =>
                          const SizedBox(height: AppSpacing.sm),
                      itemBuilder: (BuildContext context, int index) {
                        final CashRegister register = state.registers[index];
                        return _RegisterTile(
                          register: register,
                          onTap: () => _edit(register),
                          onActiveChanged: state.isBusy
                              ? null
                              : (bool active) => cubit.activeChanged(
                                  register,
                                  active: active,
                                ),
                        );
                      },
                    ),
                  },
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _RegisterTile extends StatelessWidget {
  const _RegisterTile({
    required this.register,
    required this.onTap,
    required this.onActiveChanged,
  });

  final CashRegister register;
  final VoidCallback onTap;
  final ValueChanged<bool>? onActiveChanged;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final String caption = switch (register.openSession) {
      final OpenSessionRef open => l10n.cashRegisterPickerOpenBy(
        open.openedByName,
        DateFormatter.time(open.openedAt),
      ),
      null when !register.isActive => l10n.cashRegistersInactive,
      null => l10n.cashRegisterPickerClosed,
    };
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.lg,
            AppSpacing.md,
            AppSpacing.sm,
            AppSpacing.md,
          ),
          child: Row(
            children: <Widget>[
              Icon(
                register.isOpen
                    ? Icons.lock_open_rounded
                    : Icons.point_of_sale_rounded,
                color: register.isOpen
                    ? AppColors.successText
                    : AppColors.textSecondary,
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(register.name, style: AppTextStyles.bodyStrong),
                    Text(caption, style: AppTextStyles.captionSmall),
                  ],
                ),
              ),
              Switch(value: register.isActive, onChanged: onActiveChanged),
            ],
          ),
        ),
      ),
    );
  }
}

class _NameDialog extends StatefulWidget {
  const _NameDialog({required this.title, required this.initial});

  final String title;
  final String initial;

  @override
  State<_NameDialog> createState() => _NameDialogState();
}

class _NameDialogState extends State<_NameDialog> {
  late final TextEditingController _name = TextEditingController(
    text: widget.initial,
  );

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return AlertDialog(
      title: Text(widget.title),
      content: TextField(
        controller: _name,
        autofocus: true,
        maxLength: 40,
        textCapitalization: TextCapitalization.sentences,
        decoration: InputDecoration(
          hintText: l10n.cashRegistersNameHint,
          counterText: '',
        ),
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: Text(l10n.commonCancel),
        ),
        ListenableBuilder(
          listenable: _name,
          builder: (BuildContext context, _) => FilledButton(
            onPressed: _name.text.trim().length < 2
                ? null
                : () => Navigator.of(context).pop(_name.text),
            child: Text(l10n.commonSave),
          ),
        ),
      ],
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/labeled_field.dart';
import '../../../../core/widgets/primary_button.dart';
import '../../../../core/widgets/quantity_stepper.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../../core/widgets/tinted_banner.dart';
import '../../../auth/domain/entities/session_info.dart';
import '../../../auth/presentation/cubit/session_cubit.dart';
import '../../../inventory/presentation/widgets/product_picker_sheet.dart';
import '../../domain/entities/stock_transfer.dart';
import '../cubit/transfer_form_cubit.dart';

/// "Nueva transferencia": where the units go, which ones and why.
class TransferFormScreen extends StatefulWidget {
  const TransferFormScreen({
    required this.onClose,
    required this.onSaved,
    super.key,
  });

  final VoidCallback onClose;

  /// Called with the created transfer (sent or kept as a draft).
  final ValueChanged<StockTransfer> onSaved;

  @override
  State<TransferFormScreen> createState() => _TransferFormScreenState();
}

class _TransferFormScreenState extends State<TransferFormScreen> {
  final TextEditingController _note = TextEditingController();

  @override
  void initState() {
    super.initState();
    context.read<TransferFormCubit>().load();
  }

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _addProduct() async {
    final TransferFormCubit cubit = context.read<TransferFormCubit>();
    final PickedProduct? picked = await ProductPickerSheet.show(
      context,
      search: cubit.searchProducts,
    );
    if (picked != null) cubit.addLine(picked.product, variant: picked.variant);
  }

  void _onState(BuildContext context, TransferFormState state) {
    final AppLocalizations l10n = context.l10n;
    if (state.failure case final failure?) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(failure.localizedMessage(l10n))));
    }
    if (state.status == TransferFormStatus.saved && state.saved != null) {
      final StockTransfer saved = state.saved!;
      if (state.failure == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              saved.status == TransferStatus.sent
                  ? l10n.transferFormSent(saved.displayNumber)
                  : l10n.transferFormDrafted(saved.displayNumber),
            ),
          ),
        );
      }
      widget.onSaved(saved);
    }
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final TransferFormCubit cubit = context.read<TransferFormCubit>();
    final SessionInfo session = context.watch<SessionCubit>().state;

    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<TransferFormCubit, TransferFormState>(
          listenWhen: (TransferFormState previous, TransferFormState current) =>
              previous.status != current.status ||
              previous.failure != current.failure,
          listener: _onState,
          builder: (BuildContext context, TransferFormState state) {
            final bool isSaving = state.status == TransferFormStatus.saving;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    AppSpacing.xl,
                    AppSpacing.pageHorizontal,
                    0,
                  ),
                  child: PushedScreenHeader(
                    title: l10n.transferFormTitle,
                    subtitle: session.branch == null
                        ? null
                        : l10n.transfersFrom(session.branch!.name),
                    onBack: widget.onClose,
                    isCloseAction: true,
                  ),
                ),
                Expanded(
                  child: state.status == TransferFormStatus.loading
                      ? const Center(child: CircularProgressIndicator())
                      : ListView(
                          padding: const EdgeInsets.fromLTRB(
                            AppSpacing.pageHorizontal,
                            AppSpacing.lg,
                            AppSpacing.pageHorizontal,
                            AppSpacing.xxl,
                          ),
                          children: <Widget>[
                            LabeledField(
                              label: l10n.transferFormDestination,
                              child: state.destinations.isEmpty
                                  ? TintedBanner(
                                      title: l10n.transferFormNoDestinations,
                                      background: AppColors.warningSurface,
                                      foreground: AppColors.warningText,
                                    )
                                  : Wrap(
                                      spacing: AppSpacing.sm,
                                      runSpacing: AppSpacing.sm,
                                      children: <Widget>[
                                        for (final TransferBranch branch
                                            in state.destinations)
                                          ChoiceChip(
                                            label: Text(branch.name),
                                            selected:
                                                state.toBranchId == branch.id,
                                            onSelected: (_) => cubit
                                                .destinationSelected(branch.id),
                                          ),
                                      ],
                                    ),
                            ),
                            const SizedBox(height: AppSpacing.xl),
                            if (state.lines.isEmpty)
                              Padding(
                                padding: const EdgeInsets.only(
                                  bottom: AppSpacing.lg,
                                ),
                                child: EmptyStateView(
                                  icon: Icons.local_shipping_outlined,
                                  title: l10n.transferFormEmptyTitle,
                                  message: l10n.transferFormEmptyMessage,
                                ),
                              ),
                            for (int i = 0; i < state.lines.length; i++)
                              Padding(
                                padding: const EdgeInsets.only(
                                  bottom: AppSpacing.md,
                                ),
                                child: _LineCard(
                                  line: state.lines[i],
                                  onQuantity: (int quantity) =>
                                      cubit.quantityChanged(i, quantity),
                                  onRemove: () => cubit.removeLine(i),
                                ),
                              ),
                            OutlinedButton.icon(
                              onPressed: isSaving ? null : _addProduct,
                              icon: const Icon(Icons.add_rounded),
                              label: Text(l10n.transferFormAddProduct),
                            ),
                            const SizedBox(height: AppSpacing.lg),
                            LabeledField(
                              label: l10n.inventoryNoteLabel,
                              optionalText: l10n.catalogProductFormOptional,
                              child: TextField(
                                controller: _note,
                                onChanged: cubit.noteChanged,
                                textCapitalization:
                                    TextCapitalization.sentences,
                              ),
                            ),
                          ],
                        ),
                ),
                DecoratedBox(
                  decoration: const BoxDecoration(
                    color: AppColors.surface,
                    border: Border(top: BorderSide(color: AppColors.divider)),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(
                      AppSpacing.pageHorizontal,
                      AppSpacing.md,
                      AppSpacing.pageHorizontal,
                      AppSpacing.lg,
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: <Widget>[
                        PrimaryButton(
                          label: state.lines.isEmpty
                              ? l10n.transferFormSend
                              : l10n.transferFormSendUnits(state.totalUnits),
                          icon: Icons.local_shipping_outlined,
                          isLoading: isSaving,
                          onPressed: state.canSubmit
                              ? () => cubit.submit(send: true)
                              : null,
                        ),
                        TextButton(
                          onPressed: state.canSubmit
                              ? () => cubit.submit(send: false)
                              : null,
                          child: Text(l10n.transferFormSaveDraft),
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

class _LineCard extends StatelessWidget {
  const _LineCard({
    required this.line,
    required this.onQuantity,
    required this.onRemove,
  });

  final TransferFormLine line;
  final ValueChanged<int> onQuantity;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final bool exceeds = line.quantity > line.available;
    return AppCard(
      padding: const EdgeInsets.fromLTRB(
        AppSpacing.lg,
        AppSpacing.md,
        AppSpacing.sm,
        AppSpacing.md,
      ),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  line.product.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.bodyStrong,
                ),
                Text(
                  <String>[
                    ?line.variant?.label,
                    l10n.transferFormAvailable(line.available),
                  ].join(' · '),
                  style: AppTextStyles.captionSmall.copyWith(
                    color: exceeds ? AppColors.errorText : null,
                  ),
                ),
              ],
            ),
          ),
          QuantityStepper(
            quantity: line.quantity,
            buttonSize: 36,
            onIncrement: () => onQuantity(line.quantity + 1),
            onDecrement: () => onQuantity(line.quantity - 1),
          ),
          IconButton(
            tooltip: l10n.inventoryRemoveLine,
            onPressed: onRemove,
            icon: const Icon(Icons.close_rounded, size: 20),
          ),
        ],
      ),
    );
  }
}

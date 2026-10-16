import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/utils/date_formatter.dart';
import '../../../../core/utils/money_formatter.dart';
import '../../../../core/widgets/app_bottom_sheet.dart';
import '../../../../core/widgets/app_card.dart';
import '../../../../core/widgets/app_image.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/key_value_row.dart';
import '../../../../core/widgets/labeled_field.dart';
import '../../../../core/widgets/primary_button.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../catalog/domain/services/photo_capturer.dart';
import '../../../catalog/presentation/widgets/photo_source_sheet.dart';
import '../../domain/entities/cash_movement.dart';
import '../cubit/cash_movements_cubit.dart';

/// Name of each [CashMovementReason].
extension CashMovementReasonL10n on CashMovementReason {
  String label(AppLocalizations l10n) => switch (this) {
    CashMovementReason.changeFund => l10n.cashMovementReasonChangeFund,
    CashMovementReason.expense => l10n.cashMovementReasonExpense,
    CashMovementReason.withdrawal => l10n.cashMovementReasonWithdrawal,
    CashMovementReason.supplierPayment =>
      l10n.cashMovementReasonSupplierPayment,
    CashMovementReason.other => l10n.cashMovementReasonOther,
  };
}

/// "Entradas y salidas": cash put in (more change) or taken out (expenses,
/// withdrawals) of the open drawer, with an optional photo of the receipt.
class CashMovementsScreen extends StatefulWidget {
  const CashMovementsScreen({
    required this.onBack,
    this.cashRegisterName,
    super.key,
  });

  final VoidCallback onBack;
  final String? cashRegisterName;

  @override
  State<CashMovementsScreen> createState() => _CashMovementsScreenState();
}

class _CashMovementsScreenState extends State<CashMovementsScreen> {
  @override
  void initState() {
    super.initState();
    context.read<CashMovementsCubit>().load();
  }

  Future<void> _record() async {
    final CashMovementsCubit cubit = context.read<CashMovementsCubit>();
    final AppLocalizations l10n = context.l10n;
    final CashMovementDraft? draft =
        await AppBottomSheet.show<CashMovementDraft>(
          context: context,
          title: l10n.cashMovementsRecordTitle,
          builder: (_) => BlocProvider<CashMovementsCubit>.value(
            value: cubit,
            child: const _MovementSheet(),
          ),
        );
    if (draft == null || !mounted) return;
    if (await cubit.record(draft) && mounted) {
      _toast(
        draft.type == CashMovementType.cashIn
            ? l10n.cashMovementsInSaved(MoneyFormatter.format(draft.amount))
            : l10n.cashMovementsOutSaved(MoneyFormatter.format(draft.amount)),
      );
    }
  }

  void _toast(String message) =>
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<CashMovementsCubit, CashMovementsState>(
          listenWhen:
              (CashMovementsState previous, CashMovementsState current) =>
                  current.failure != null &&
                  previous.failure != current.failure &&
                  current.status == CashMovementsStatus.ready,
          listener: (BuildContext context, CashMovementsState state) =>
              _toast(state.failure!.localizedMessage(l10n)),
          builder: (BuildContext context, CashMovementsState state) {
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
                    title: l10n.cashMovementsTitle,
                    subtitle: widget.cashRegisterName,
                    onBack: widget.onBack,
                  ),
                ),
                Expanded(
                  child: switch (state.status) {
                    CashMovementsStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    CashMovementsStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.cashMovementsLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    CashMovementsStatus.ready => ListView(
                      padding: const EdgeInsets.fromLTRB(
                        AppSpacing.pageHorizontal,
                        0,
                        AppSpacing.pageHorizontal,
                        AppSpacing.xxl,
                      ),
                      children: <Widget>[
                        AppCard(
                          child: Column(
                            children: <Widget>[
                              KeyValueRow(
                                label: l10n.cashRegisterCashInLabel,
                                value:
                                    '+ ${MoneyFormatter.format(state.totalIn)}',
                              ),
                              const SizedBox(height: AppSpacing.sm),
                              KeyValueRow(
                                label: l10n.cashRegisterCashOutLabel,
                                value:
                                    '− ${MoneyFormatter.format(state.totalOut)}',
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: AppSpacing.lg),
                        if (state.movements.isEmpty)
                          EmptyStateView(
                            icon: Icons.swap_vert_rounded,
                            title: l10n.cashMovementsEmptyTitle,
                            message: l10n.cashMovementsEmptyMessage,
                          ),
                        for (final CashMovement movement in state.movements)
                          Padding(
                            padding: const EdgeInsets.only(
                              bottom: AppSpacing.sm,
                            ),
                            child: _MovementTile(movement: movement),
                          ),
                      ],
                    ),
                  },
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(
                    AppSpacing.pageHorizontal,
                    AppSpacing.sm,
                    AppSpacing.pageHorizontal,
                    AppSpacing.lg,
                  ),
                  child: PrimaryButton(
                    label: l10n.cashMovementsRecordTitle,
                    icon: Icons.add_rounded,
                    isLoading: state.isSaving,
                    onPressed: state.status == CashMovementsStatus.ready
                        ? _record
                        : null,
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

class _MovementTile extends StatelessWidget {
  const _MovementTile({required this.movement});

  final CashMovement movement;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final bool isIn = movement.type == CashMovementType.cashIn;
    return AppCard(
      padding: const EdgeInsets.all(AppSpacing.md),
      child: Row(
        children: <Widget>[
          if (movement.photoUrl case final String photo)
            ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.md),
              child: AppImage(photo, width: 44, height: 44),
            )
          else
            Icon(
              isIn ? Icons.south_west_rounded : Icons.north_east_rounded,
              color: isIn ? AppColors.successText : AppColors.errorText,
            ),
          const SizedBox(width: AppSpacing.md),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(
                  <String>[
                    movement.reason.label(l10n),
                    ?movement.description,
                  ].join(' · '),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.bodyStrong,
                ),
                Text(
                  '${movement.userName} · '
                  '${DateFormatter.time(movement.createdAt)}',
                  style: AppTextStyles.captionSmall,
                ),
              ],
            ),
          ),
          Text(
            '${isIn ? '+' : '−'} ${MoneyFormatter.format(movement.amount)}',
            style: AppTextStyles.bodyStrong.copyWith(
              color: isIn ? AppColors.successText : AppColors.errorText,
            ),
          ),
        ],
      ),
    );
  }
}

/// "Registrar": in or out, why, how much and the receipt's photo.
class _MovementSheet extends StatefulWidget {
  const _MovementSheet();

  @override
  State<_MovementSheet> createState() => _MovementSheetState();
}

class _MovementSheetState extends State<_MovementSheet> {
  CashMovementType _type = CashMovementType.cashOut;
  CashMovementReason _reason = CashMovementReason.expense;
  final TextEditingController _amount = TextEditingController();
  final TextEditingController _description = TextEditingController();
  String? _photo;

  @override
  void dispose() {
    _amount.dispose();
    _description.dispose();
    super.dispose();
  }

  double? get _value => MoneyFormatter.tryParse(_amount.text);

  void _typeChanged(CashMovementType type) => setState(() {
    _type = type;
    _reason = CashMovementReason.allowedFor(type).first;
  });

  Future<void> _takePhoto() async {
    final CashMovementsCubit cubit = context.read<CashMovementsCubit>();
    final AppLocalizations l10n = context.l10n;
    final PhotoSource? source = await PhotoSourceSheet.show(
      context,
      title: l10n.cashMovementsPhotoTitle,
      subtitle: l10n.cashMovementsPhotoSubtitle,
    );
    if (source == null) return;
    final String? photo = await cubit.pickPhoto(source);
    if (photo != null && mounted) setState(() => _photo = photo);
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        SegmentedButton<CashMovementType>(
          segments: <ButtonSegment<CashMovementType>>[
            ButtonSegment<CashMovementType>(
              value: CashMovementType.cashIn,
              icon: const Icon(Icons.south_west_rounded),
              label: Text(l10n.cashMovementsIn),
            ),
            ButtonSegment<CashMovementType>(
              value: CashMovementType.cashOut,
              icon: const Icon(Icons.north_east_rounded),
              label: Text(l10n.cashMovementsOut),
            ),
          ],
          selected: <CashMovementType>{_type},
          onSelectionChanged: (Set<CashMovementType> selection) =>
              _typeChanged(selection.single),
        ),
        const SizedBox(height: AppSpacing.lg),
        LabeledField(
          label: l10n.cashMovementsReasonLabel,
          child: Wrap(
            spacing: AppSpacing.sm,
            runSpacing: AppSpacing.sm,
            children: <Widget>[
              for (final CashMovementReason reason
                  in CashMovementReason.allowedFor(_type))
                ChoiceChip(
                  label: Text(reason.label(l10n)),
                  selected: _reason == reason,
                  onSelected: (_) => setState(() => _reason = reason),
                ),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.lg),
        LabeledField(
          label: l10n.cashMovementsAmountLabel,
          child: TextField(
            controller: _amount,
            autofocus: true,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              prefixText: '${MoneyFormatter.currencySymbol} ',
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        LabeledField(
          label: l10n.cashMovementsDescriptionLabel,
          optionalText: l10n.catalogProductFormOptional,
          child: TextField(
            controller: _description,
            maxLength: 300,
            textCapitalization: TextCapitalization.sentences,
            decoration: InputDecoration(
              hintText: l10n.cashMovementsDescriptionHint,
              counterText: '',
            ),
          ),
        ),
        Row(
          children: <Widget>[
            if (_photo case final String photo) ...<Widget>[
              ClipRRect(
                borderRadius: BorderRadius.circular(AppRadius.md),
                child: AppImage(photo, width: 56, height: 56),
              ),
              const SizedBox(width: AppSpacing.md),
            ],
            TextButton.icon(
              onPressed: _takePhoto,
              icon: const Icon(Icons.photo_camera_outlined),
              label: Text(
                _photo == null
                    ? l10n.cashMovementsAddPhoto
                    : l10n.cashMovementsChangePhoto,
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.md),
        PrimaryButton(
          label: l10n.commonSave,
          onPressed: (_value ?? 0) < 0.01
              ? null
              : () => Navigator.of(context).pop<CashMovementDraft>(
                  CashMovementDraft(
                    type: _type,
                    amount: _value!,
                    reason: _reason,
                    description: _description.text,
                    photoPath: _photo,
                  ),
                ),
        ),
      ],
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/l10n/l10n.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_spacing.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/widgets/app_bottom_sheet.dart';
import '../../../../core/widgets/app_image.dart';
import '../../../../core/widgets/empty_state_view.dart';
import '../../../../core/widgets/labeled_field.dart';
import '../../../../core/widgets/primary_button.dart';
import '../../../../core/widgets/screen_header.dart';
import '../../../catalog/domain/services/photo_capturer.dart';
import '../../../catalog/presentation/widgets/photo_source_sheet.dart';
import '../../../sales/presentation/view_data/payment_method_view_data.dart';
import '../../domain/repositories/payment_method_repository.dart';
import '../cubit/payment_methods_cubit.dart';

/// "Métodos de pago": the business's ways to get paid. Dragging sets the
/// order the checkout offers them; inactive ones are kept, not deleted.
class PaymentMethodsScreen extends StatefulWidget {
  const PaymentMethodsScreen({required this.onBack, super.key});

  final VoidCallback onBack;

  @override
  State<PaymentMethodsScreen> createState() => _PaymentMethodsScreenState();
}

class _PaymentMethodsScreenState extends State<PaymentMethodsScreen> {
  @override
  void initState() {
    super.initState();
    context.read<PaymentMethodsCubit>().load();
  }

  Future<void> _edit([PaymentMethod? method]) async {
    final PaymentMethodsCubit cubit = context.read<PaymentMethodsCubit>();
    final AppLocalizations l10n = context.l10n;
    final _MethodForm? form = await AppBottomSheet.show<_MethodForm>(
      context: context,
      title: method == null
          ? l10n.paymentMethodsAddTitle
          : l10n.paymentMethodsEditTitle,
      builder: (_) => _MethodSheet(method: method),
    );
    if (form == null || !mounted) return;
    final bool saved = method == null
        ? await cubit.create(
            PaymentMethodDraft(
              type: form.type,
              name: form.name,
              showOnline: form.showOnline,
              requiresReference: form.requiresReference,
              details: form.details,
            ),
          )
        : await cubit.update(
            method,
            PaymentMethodChanges(
              name: form.name,
              showOnline: form.showOnline,
              requiresReference: form.requiresReference,
              details: () => form.details,
            ),
          );
    if (saved && mounted) _toast(l10n.paymentMethodsSaved);
  }

  Future<void> _uploadQr(PaymentMethod method) async {
    final PaymentMethodsCubit cubit = context.read<PaymentMethodsCubit>();
    final AppLocalizations l10n = context.l10n;
    final PhotoSource? source = await PhotoSourceSheet.show(
      context,
      title: l10n.paymentMethodsQrTitle,
      subtitle: l10n.paymentMethodsQrSubtitle,
    );
    if (source == null || !mounted) return;
    if (await cubit.uploadQr(method, source) && mounted) {
      _toast(l10n.paymentMethodsQrSaved);
    }
  }

  void _toast(String message) =>
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final PaymentMethodsCubit cubit = context.read<PaymentMethodsCubit>();

    return Scaffold(
      body: SafeArea(
        child: BlocConsumer<PaymentMethodsCubit, PaymentMethodsState>(
          listenWhen:
              (PaymentMethodsState previous, PaymentMethodsState current) =>
                  current.failure != null &&
                  previous.failure != current.failure &&
                  current.status == PaymentMethodsStatus.ready,
          listener: (BuildContext context, PaymentMethodsState state) =>
              _toast(state.failure!.localizedMessage(l10n)),
          builder: (BuildContext context, PaymentMethodsState state) {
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
                    title: l10n.paymentMethodsTitle,
                    subtitle: l10n.paymentMethodsSubtitle,
                    onBack: widget.onBack,
                    trailing: IconButton.filledTonal(
                      tooltip: l10n.paymentMethodsAddTitle,
                      onPressed: state.isBusy ? null : _edit,
                      icon: const Icon(Icons.add_rounded),
                    ),
                  ),
                ),
                if (state.isBusy) const LinearProgressIndicator(minHeight: 2),
                Expanded(
                  child: switch (state.status) {
                    PaymentMethodsStatus.loading => const Center(
                      child: CircularProgressIndicator(),
                    ),
                    PaymentMethodsStatus.failure => Padding(
                      padding: const EdgeInsets.all(AppSpacing.xxl),
                      child: EmptyStateView(
                        icon: Icons.cloud_off_rounded,
                        title: l10n.paymentMethodsLoadFailed,
                        message: state.failure?.localizedMessage(l10n) ?? '',
                      ),
                    ),
                    PaymentMethodsStatus.ready => CustomScrollView(
                      slivers: <Widget>[
                        SliverPadding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.pageHorizontal,
                          ),
                          sliver: SliverReorderableList(
                            itemCount: state.active.length,
                            onReorderItem: cubit.reorder,
                            itemBuilder: (BuildContext context, int index) {
                              final PaymentMethod method = state.active[index];
                              return Padding(
                                key: ValueKey<String>(method.id),
                                padding: const EdgeInsets.only(
                                  bottom: AppSpacing.sm,
                                ),
                                child: _MethodTile(
                                  method: method,
                                  dragIndex: index,
                                  onTap: () => _edit(method),
                                  onUploadQr: () => _uploadQr(method),
                                  onActiveChanged: state.isBusy
                                      ? null
                                      : (bool active) => cubit.activeChanged(
                                          method,
                                          active: active,
                                        ),
                                ),
                              );
                            },
                          ),
                        ),
                        if (state.inactive.isNotEmpty)
                          SliverPadding(
                            padding: const EdgeInsets.fromLTRB(
                              AppSpacing.pageHorizontal,
                              AppSpacing.lg,
                              AppSpacing.pageHorizontal,
                              AppSpacing.xxl,
                            ),
                            sliver: SliverList.list(
                              children: <Widget>[
                                Text(
                                  l10n.paymentMethodsInactiveTitle,
                                  style: AppTextStyles.title,
                                ),
                                const SizedBox(height: AppSpacing.sm),
                                for (final PaymentMethod method
                                    in state.inactive)
                                  Padding(
                                    padding: const EdgeInsets.only(
                                      bottom: AppSpacing.sm,
                                    ),
                                    child: _MethodTile(
                                      method: method,
                                      onTap: () => _edit(method),
                                      onUploadQr: () => _uploadQr(method),
                                      onActiveChanged: state.isBusy
                                          ? null
                                          : (bool active) =>
                                                cubit.activeChanged(
                                                  method,
                                                  active: active,
                                                ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      ],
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

class _MethodTile extends StatelessWidget {
  const _MethodTile({
    required this.method,
    required this.onTap,
    required this.onUploadQr,
    required this.onActiveChanged,
    this.dragIndex,
  });

  final PaymentMethod method;
  final VoidCallback onTap;
  final VoidCallback onUploadQr;
  final ValueChanged<bool>? onActiveChanged;

  /// Set on the active ones, which can be dragged.
  final int? dragIndex;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final String caption = <String>[
      method.type.localizedName(l10n),
      if (method.showOnline) l10n.paymentMethodsOnlineTag,
      if (method.requiresReference) l10n.paymentMethodsReferenceTag,
    ].join(' · ');
    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.xl),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.sm,
            AppSpacing.xs,
            AppSpacing.sm,
          ),
          child: Row(
            children: <Widget>[
              if (dragIndex case final int index)
                ReorderableDragStartListener(
                  index: index,
                  child: const Padding(
                    padding: EdgeInsets.only(right: AppSpacing.sm),
                    child: Icon(
                      Icons.drag_indicator_rounded,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
              DecoratedBox(
                decoration: BoxDecoration(
                  color: method.tintSurface,
                  borderRadius: BorderRadius.circular(AppRadius.md),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.sm),
                  child: Icon(method.icon, color: method.tintColor, size: 20),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Text(method.name, style: AppTextStyles.bodyStrong),
                    Text(caption, style: AppTextStyles.captionSmall),
                  ],
                ),
              ),
              if (method.type == PaymentMethodType.qr)
                IconButton(
                  tooltip: l10n.paymentMethodsQrTitle,
                  onPressed: onUploadQr,
                  icon: Icon(
                    method.qrUrl == null
                        ? Icons.add_photo_alternate_outlined
                        : Icons.qr_code_2_rounded,
                  ),
                ),
              Switch(value: method.isActive, onChanged: onActiveChanged),
            ],
          ),
        ),
      ),
    );
  }
}

/// What the sheet saves.
typedef _MethodForm = ({
  PaymentMethodType type,
  String name,
  bool showOnline,
  bool requiresReference,
  String details,
});

class _MethodSheet extends StatefulWidget {
  const _MethodSheet({this.method});

  /// `null` adds a new one.
  final PaymentMethod? method;

  @override
  State<_MethodSheet> createState() => _MethodSheetState();
}

class _MethodSheetState extends State<_MethodSheet> {
  late PaymentMethodType _type = widget.method?.type ?? PaymentMethodType.qr;
  late final TextEditingController _name = TextEditingController(
    text: widget.method?.name ?? '',
  );
  late final TextEditingController _details = TextEditingController(
    text: widget.method?.details ?? '',
  );
  late bool _showOnline = widget.method?.showOnline ?? true;
  late bool _requiresReference = widget.method?.requiresReference ?? false;

  @override
  void dispose() {
    _name.dispose();
    _details.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final PaymentMethod? method = widget.method;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        if (method == null) ...<Widget>[
          LabeledField(
            label: l10n.paymentMethodsTypeLabel,
            child: Wrap(
              spacing: AppSpacing.sm,
              runSpacing: AppSpacing.sm,
              children: <Widget>[
                for (final PaymentMethodType type in PaymentMethodType.values)
                  if (type != PaymentMethodType.cash)
                    ChoiceChip(
                      avatar: Icon(type.icon, size: 18),
                      label: Text(type.localizedName(l10n)),
                      selected: _type == type,
                      onSelected: (_) => setState(() => _type = type),
                    ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
        ],
        LabeledField(
          label: l10n.paymentMethodsNameLabel,
          child: TextField(
            controller: _name,
            autofocus: method == null,
            maxLength: 40,
            textCapitalization: TextCapitalization.sentences,
            decoration: InputDecoration(
              hintText: l10n.paymentMethodsNameHint,
              counterText: '',
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        LabeledField(
          label: l10n.paymentMethodsDetailsLabel,
          optionalText: l10n.catalogProductFormOptional,
          child: TextField(
            controller: _details,
            maxLines: 3,
            minLines: 1,
            decoration: InputDecoration(
              hintText: l10n.paymentMethodsDetailsHint,
            ),
          ),
        ),
        _SwitchRow(
          title: l10n.paymentMethodsShowOnline,
          value: _showOnline,
          onChanged: (bool value) => setState(() => _showOnline = value),
        ),
        if (_type != PaymentMethodType.cash)
          _SwitchRow(
            title: l10n.paymentMethodsRequiresReference,
            caption: l10n.paymentMethodsRequiresReferenceHint,
            value: _requiresReference,
            onChanged: (bool value) =>
                setState(() => _requiresReference = value),
          ),
        if (method?.qrUrl case final String qr) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          Center(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(AppRadius.md),
              child: AppImage(qr, width: 140, height: 140),
            ),
          ),
        ],
        const SizedBox(height: AppSpacing.lg),
        ListenableBuilder(
          listenable: _name,
          builder: (BuildContext context, _) => PrimaryButton(
            label: l10n.commonSave,
            onPressed: _name.text.trim().length < 2
                ? null
                : () => Navigator.of(context).pop<_MethodForm>((
                    type: _type,
                    name: _name.text,
                    showOnline: _showOnline,
                    requiresReference: _requiresReference,
                    details: _details.text,
                  )),
          ),
        ),
      ],
    );
  }
}

/// A title (and caption) with a switch; the sheet paints its own surface,
/// so no `ListTile`.
class _SwitchRow extends StatelessWidget {
  const _SwitchRow({
    required this.title,
    required this.value,
    required this.onChanged,
    this.caption,
  });

  final String title;
  final String? caption;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: AppSpacing.xs),
      child: Row(
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(title, style: AppTextStyles.bodyStrong),
                if (caption case final String text)
                  Text(text, style: AppTextStyles.captionSmall),
              ],
            ),
          ),
          Switch(value: value, onChanged: onChanged),
        ],
      ),
    );
  }
}

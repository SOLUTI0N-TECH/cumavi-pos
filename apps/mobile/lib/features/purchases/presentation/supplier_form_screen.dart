import 'package:flutter/material.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/result.dart';
import '../../../core/widgets/labeled_field.dart';
import '../../../core/widgets/primary_button.dart';
import '../../../core/widgets/screen_header.dart';
import '../domain/suppliers.dart';

/// "Nuevo proveedor" or "Editar proveedor": only the name is required. An
/// edit can also deactivate it (it is never deleted).
class SupplierFormScreen extends StatefulWidget {
  const SupplierFormScreen({
    required this.onSave,
    required this.onSaved,
    this.initial,
    super.key,
  });

  /// Saves the form; a failure is shown and the form stays.
  final Future<Result<Supplier>> Function(SupplierDraft draft) onSave;

  /// Called with the saved supplier (the caller closes the form).
  final ValueChanged<Supplier> onSaved;

  /// The supplier being edited; `null` for a new one.
  final SupplierDraft? initial;

  @override
  State<SupplierFormScreen> createState() => _SupplierFormScreenState();
}

class _SupplierFormScreenState extends State<SupplierFormScreen> {
  late final TextEditingController _name = TextEditingController(
    text: widget.initial?.name,
  );
  late final TextEditingController _contact = TextEditingController(
    text: widget.initial?.contactName,
  );
  late final TextEditingController _phone = TextEditingController(
    text: widget.initial?.phone,
  );
  late final TextEditingController _nit = TextEditingController(
    text: widget.initial?.nit,
  );
  late final TextEditingController _email = TextEditingController(
    text: widget.initial?.email,
  );
  late final TextEditingController _address = TextEditingController(
    text: widget.initial?.address,
  );
  late final TextEditingController _note = TextEditingController(
    text: widget.initial?.note,
  );
  late bool _isActive = widget.initial?.isActive ?? true;
  bool _saving = false;

  @override
  void dispose() {
    for (final TextEditingController controller in <TextEditingController>[
      _name,
      _contact,
      _phone,
      _nit,
      _email,
      _address,
      _note,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final AppLocalizations l10n = context.l10n;
    setState(() => _saving = true);
    final Result<Supplier> result = await widget.onSave(
      SupplierDraft(
        name: _name.text,
        contactName: _contact.text,
        phone: _phone.text,
        nit: _nit.text,
        email: _email.text,
        address: _address.text,
        note: _note.text,
        isActive: _isActive,
      ),
    );
    if (!mounted) return;
    setState(() => _saving = false);
    switch (result) {
      case Success<Supplier>(:final Supplier value):
        widget.onSaved(value);
      case Failed<Supplier>(:final failure):
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(failure.localizedMessage(l10n))));
    }
  }

  Widget _field(
    String label,
    TextEditingController controller, {
    String? hint,
    bool optional = true,
    TextInputType? keyboardType,
    TextCapitalization capitalization = TextCapitalization.none,
    int? maxLines = 1,
  }) {
    final AppLocalizations l10n = context.l10n;
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: LabeledField(
        label: label,
        optionalText: optional ? l10n.catalogProductFormOptional : null,
        child: TextField(
          controller: controller,
          keyboardType: keyboardType,
          textCapitalization: capitalization,
          maxLines: maxLines,
          minLines: maxLines == null ? 2 : null,
          onChanged: optional ? null : (_) => setState(() {}),
          decoration: InputDecoration(hintText: hint),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final bool isEdit = widget.initial != null;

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
                title: isEdit ? l10n.supplierFormEditTitle : l10n.suppliersAdd,
                onBack: () => Navigator.of(context).pop(),
                isCloseAction: true,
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
                  _field(
                    l10n.supplierFormNameLabel,
                    _name,
                    hint: l10n.supplierFormNameHint,
                    optional: false,
                    capitalization: TextCapitalization.words,
                  ),
                  _field(
                    l10n.supplierFormContactLabel,
                    _contact,
                    capitalization: TextCapitalization.words,
                  ),
                  _field(
                    l10n.supplierFormPhoneLabel,
                    _phone,
                    hint: l10n.customerFormPhoneHint,
                    keyboardType: TextInputType.phone,
                  ),
                  _field(
                    l10n.receiptNitLabel,
                    _nit,
                    keyboardType: TextInputType.number,
                  ),
                  _field(
                    l10n.customerFormEmailLabel,
                    _email,
                    keyboardType: TextInputType.emailAddress,
                  ),
                  _field(
                    l10n.customerFormAddressLabel,
                    _address,
                    capitalization: TextCapitalization.sentences,
                  ),
                  _field(
                    l10n.customerFormNoteLabel,
                    _note,
                    hint: l10n.supplierFormNoteHint,
                    capitalization: TextCapitalization.sentences,
                    maxLines: 3,
                  ),
                  if (isEdit)
                    SwitchListTile.adaptive(
                      contentPadding: EdgeInsets.zero,
                      value: _isActive,
                      onChanged: (bool value) =>
                          setState(() => _isActive = value),
                      title: Text(l10n.supplierFormActiveLabel),
                      subtitle: Text(l10n.supplierFormActiveHint),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.pageHorizontal,
                0,
                AppSpacing.pageHorizontal,
                AppSpacing.xxl,
              ),
              child: PrimaryButton(
                label: l10n.supplierFormSave,
                icon: Icons.check_rounded,
                isLoading: _saving,
                onPressed: _name.text.trim().isNotEmpty && !_saving
                    ? _save
                    : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

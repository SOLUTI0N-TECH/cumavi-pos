import 'package:flutter/material.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/utils/result.dart';
import '../../../core/widgets/labeled_field.dart';
import '../../../core/widgets/primary_button.dart';
import '../../../core/widgets/screen_header.dart';
import '../domain/customers.dart';

/// "Nuevo cliente" or "Editar cliente": only the name is required.
class CustomerFormScreen extends StatefulWidget {
  const CustomerFormScreen({
    required this.onSave,
    required this.onSaved,
    this.initial,
    super.key,
  });

  /// Saves the form; a failure is shown and the form stays.
  final Future<Result<Customer>> Function(CustomerDraft draft) onSave;

  /// Called with the saved customer (the caller closes the form).
  final ValueChanged<Customer> onSaved;

  /// The customer being edited; `null` for a new one.
  final CustomerDraft? initial;

  @override
  State<CustomerFormScreen> createState() => _CustomerFormScreenState();
}

class _CustomerFormScreenState extends State<CustomerFormScreen> {
  late final TextEditingController _name = TextEditingController(
    text: widget.initial?.name,
  );
  late final TextEditingController _phone = TextEditingController(
    text: widget.initial?.phone,
  );
  late final TextEditingController _email = TextEditingController(
    text: widget.initial?.email,
  );
  late final TextEditingController _docNumber = TextEditingController(
    text: widget.initial?.docNumber,
  );
  late final TextEditingController _invoiceName = TextEditingController(
    text: widget.initial?.invoiceName,
  );
  late final TextEditingController _address = TextEditingController(
    text: widget.initial?.address,
  );
  late final TextEditingController _note = TextEditingController(
    text: widget.initial?.note,
  );
  late CustomerDocType _docType = widget.initial?.docType ?? CustomerDocType.ci;
  bool _saving = false;

  @override
  void dispose() {
    for (final TextEditingController controller in <TextEditingController>[
      _name,
      _phone,
      _email,
      _docNumber,
      _invoiceName,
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
    final Result<Customer> result = await widget.onSave(
      CustomerDraft(
        name: _name.text,
        phone: _phone.text,
        email: _email.text,
        docType: _docType,
        docNumber: _docNumber.text,
        invoiceName: _invoiceName.text,
        address: _address.text,
        note: _note.text,
      ),
    );
    if (!mounted) return;
    setState(() => _saving = false);
    switch (result) {
      case Success<Customer>(:final Customer value):
        widget.onSaved(value);
      case Failed<Customer>(:final failure):
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(failure.localizedMessage(l10n))));
    }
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
                title: isEdit ? l10n.customerFormEditTitle : l10n.customersAdd,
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
                  LabeledField(
                    label: l10n.customerFormNameLabel,
                    child: TextField(
                      controller: _name,
                      textCapitalization: TextCapitalization.words,
                      onChanged: (_) => setState(() {}),
                      decoration: InputDecoration(
                        hintText: l10n.customerFormNameHint,
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.customerFormPhoneLabel,
                    optionalText: l10n.catalogProductFormOptional,
                    child: TextField(
                      controller: _phone,
                      keyboardType: TextInputType.phone,
                      decoration: InputDecoration(
                        hintText: l10n.customerFormPhoneHint,
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.customerFormDocLabel,
                    optionalText: l10n.catalogProductFormOptional,
                    child: Row(
                      children: <Widget>[
                        SegmentedButton<CustomerDocType>(
                          showSelectedIcon: false,
                          segments: <ButtonSegment<CustomerDocType>>[
                            ButtonSegment<CustomerDocType>(
                              value: CustomerDocType.ci,
                              label: Text(l10n.receiptCiLabel),
                            ),
                            ButtonSegment<CustomerDocType>(
                              value: CustomerDocType.nit,
                              label: Text(l10n.receiptNitLabel),
                            ),
                          ],
                          selected: <CustomerDocType>{_docType},
                          onSelectionChanged: (Set<CustomerDocType> value) =>
                              setState(() => _docType = value.single),
                        ),
                        const SizedBox(width: AppSpacing.sm),
                        Expanded(
                          child: TextField(
                            controller: _docNumber,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              hintText: l10n.customerFormDocNumberHint,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.customerFormInvoiceNameLabel,
                    optionalText: l10n.catalogProductFormOptional,
                    child: TextField(
                      controller: _invoiceName,
                      textCapitalization: TextCapitalization.words,
                      decoration: InputDecoration(
                        hintText: l10n.customerFormInvoiceNameHint,
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.customerFormEmailLabel,
                    optionalText: l10n.catalogProductFormOptional,
                    child: TextField(
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autocorrect: false,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.customerFormAddressLabel,
                    optionalText: l10n.catalogProductFormOptional,
                    child: TextField(
                      controller: _address,
                      textCapitalization: TextCapitalization.sentences,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),
                  LabeledField(
                    label: l10n.customerFormNoteLabel,
                    optionalText: l10n.catalogProductFormOptional,
                    child: TextField(
                      controller: _note,
                      maxLines: 3,
                      minLines: 2,
                      textCapitalization: TextCapitalization.sentences,
                    ),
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
                label: l10n.customerFormSave,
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

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/l10n/l10n.dart';
import '../../../core/theme/app_spacing.dart';
import '../../../core/theme/app_text_styles.dart';
import '../../../core/widgets/app_card.dart';
import '../../../core/widgets/primary_button.dart';
import '../../../core/widgets/screen_header.dart';
import '../domain/business_rules.dart';
import 'business_rules_cubit.dart';

/// "Ajustes del negocio": the days to return, when stock is low, selling
/// without a drawer and how a receipt updates the cost.
class BusinessRulesScreen extends StatefulWidget {
  const BusinessRulesScreen({required this.onBack, super.key});

  final VoidCallback onBack;

  @override
  State<BusinessRulesScreen> createState() => _BusinessRulesScreenState();
}

class _BusinessRulesScreenState extends State<BusinessRulesScreen> {
  late BusinessRules _rules = context.read<BusinessRulesCubit>().state.rules;
  late final TextEditingController _days = TextEditingController(
    text: '${_rules.returnWindowDays}',
  );
  late final TextEditingController _threshold = TextEditingController(
    text: '${_rules.lowStockThreshold}',
  );

  @override
  void initState() {
    super.initState();
    context.read<BusinessRulesCubit>().load().then((_) {
      if (!mounted) return;
      final BusinessRules loaded = context
          .read<BusinessRulesCubit>()
          .state
          .rules;
      setState(() => _rules = loaded);
      _days.text = '${loaded.returnWindowDays}';
      _threshold.text = '${loaded.lowStockThreshold}';
    });
  }

  @override
  void dispose() {
    _days.dispose();
    _threshold.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final BusinessRulesCubit cubit = context.read<BusinessRulesCubit>();
    final AppLocalizations l10n = context.l10n;
    final bool saved = await cubit.save(_rules);
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          saved
              ? l10n.settingsSaved
              : cubit.state.failure!.localizedMessage(l10n),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final BusinessRulesState state = context.watch<BusinessRulesCubit>().state;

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
                title: l10n.settingsTitle,
                subtitle: l10n.settingsSubtitle,
                onBack: widget.onBack,
              ),
            ),
            if (state.status == BusinessRulesStatus.loading)
              const LinearProgressIndicator(minHeight: 2),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.pageHorizontal,
                  0,
                  AppSpacing.pageHorizontal,
                  AppSpacing.xxl,
                ),
                children: <Widget>[
                  _Section(
                    title: l10n.settingsReturnDaysTitle,
                    caption: l10n.settingsReturnDaysCaption,
                    child: _NumberField(
                      key: const ValueKey<String>('return-days'),
                      controller: _days,
                      suffix: l10n.settingsDaysSuffix,
                      onChanged: (int value) => setState(
                        () => _rules = _rules.copyWith(returnWindowDays: value),
                      ),
                    ),
                  ),
                  _Section(
                    title: l10n.settingsLowStockTitle,
                    caption: l10n.settingsLowStockCaption,
                    child: _NumberField(
                      key: const ValueKey<String>('low-stock'),
                      controller: _threshold,
                      suffix: l10n.settingsUnitsSuffix,
                      onChanged: (int value) => setState(
                        () =>
                            _rules = _rules.copyWith(lowStockThreshold: value),
                      ),
                    ),
                  ),
                  _Section(
                    title: l10n.settingsSaleWithoutDrawerTitle,
                    caption: l10n.settingsSaleWithoutDrawerCaption,
                    trailing: Switch(
                      value: _rules.allowSaleWithoutSession,
                      onChanged: (bool value) => setState(
                        () => _rules = _rules.copyWith(
                          allowSaleWithoutSession: value,
                        ),
                      ),
                    ),
                  ),
                  _Section(
                    title: l10n.settingsCostModeTitle,
                    caption: switch (_rules.costUpdateMode) {
                      CostUpdateMode.last => l10n.settingsCostModeLastCaption,
                      CostUpdateMode.average =>
                        l10n.settingsCostModeAverageCaption,
                      CostUpdateMode.manual =>
                        l10n.settingsCostModeManualCaption,
                    },
                    child: SegmentedButton<CostUpdateMode>(
                      segments: <ButtonSegment<CostUpdateMode>>[
                        ButtonSegment<CostUpdateMode>(
                          value: CostUpdateMode.last,
                          label: Text(l10n.settingsCostModeLast),
                        ),
                        ButtonSegment<CostUpdateMode>(
                          value: CostUpdateMode.average,
                          label: Text(l10n.settingsCostModeAverage),
                        ),
                        ButtonSegment<CostUpdateMode>(
                          value: CostUpdateMode.manual,
                          label: Text(l10n.settingsCostModeManual),
                        ),
                      ],
                      selected: <CostUpdateMode>{_rules.costUpdateMode},
                      onSelectionChanged: (Set<CostUpdateMode> mode) =>
                          setState(
                            () => _rules = _rules.copyWith(
                              costUpdateMode: mode.single,
                            ),
                          ),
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
                label: l10n.commonSave,
                isLoading: state.status == BusinessRulesStatus.saving,
                onPressed: _rules == state.rules ? null : _save,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section({
    required this.title,
    required this.caption,
    this.child,
    this.trailing,
  });

  final String title;
  final String caption;
  final Widget? child;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: AppCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Row(
              children: <Widget>[
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: <Widget>[
                      Text(title, style: AppTextStyles.bodyStrong),
                      const SizedBox(height: AppSpacing.xxs),
                      Text(caption, style: AppTextStyles.captionSmall),
                    ],
                  ),
                ),
                ?trailing,
              ],
            ),
            if (child case final Widget child) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              child,
            ],
          ],
        ),
      ),
    );
  }
}

class _NumberField extends StatelessWidget {
  const _NumberField({
    required this.controller,
    required this.suffix,
    required this.onChanged,
    super.key,
  });

  final TextEditingController controller;
  final String suffix;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    return TextField(
      controller: controller,
      keyboardType: TextInputType.number,
      inputFormatters: <TextInputFormatter>[
        FilteringTextInputFormatter.digitsOnly,
        LengthLimitingTextInputFormatter(6),
      ],
      onChanged: (String value) => onChanged(int.tryParse(value) ?? 0),
      decoration: InputDecoration(suffixText: suffix),
    );
  }
}

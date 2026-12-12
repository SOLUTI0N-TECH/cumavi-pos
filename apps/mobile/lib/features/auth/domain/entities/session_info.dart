import 'package:equatable/equatable.dart';

import 'business_profile.dart';
import 'membership.dart';
import 'user_account.dart';

/// Who is signed in, which business and branch the POS is operating and
/// what the user may do there.
final class SessionInfo extends Equatable {
  const SessionInfo({
    this.user,
    this.business,
    this.membership,
    this.branch,
    this.memberships = const <Membership>[],
  });

  const SessionInfo.empty() : this();

  final UserAccount? user;
  final BusinessProfile? business;
  final Membership? membership;
  final BranchRef? branch;
  final List<Membership> memberships;

  bool get isSignedIn => user != null;

  /// Whether the user may do [permission] (`sale.cancel`…). The screens hide
  /// what they can't do; the server checks it anyway.
  bool can(String permission) => membership?.can(permission) ?? false;

  /// More than one business or branch to choose from.
  bool get canSwitchContext =>
      memberships.length > 1 || (membership?.branches.length ?? 0) > 1;

  @override
  List<Object?> get props => <Object?>[
    user,
    business,
    membership,
    branch,
    memberships,
  ];
}

import 'package:equatable/equatable.dart';

/// A branch the user can work in.
final class BranchRef extends Equatable {
  const BranchRef({
    required this.id,
    required this.name,
    required this.code,
    this.isDefault = false,
  });

  final String id;
  final String name;

  /// `C1`, `C2`… (shown next to the name).
  final String code;
  final bool isDefault;

  @override
  List<Object?> get props => <Object?>[id, name, code, isDefault];
}

/// The user's place in a business: role, permissions and branches.
final class Membership extends Equatable {
  const Membership({
    required this.id,
    required this.businessId,
    required this.businessName,
    required this.roleName,
    required this.permissions,
    required this.branches,
    this.isOwner = false,
    this.businessSlug = '',
    this.logoUrl,
    this.roleTemplate,
    this.hasPin = false,
  });

  final String id;
  final String businessId;
  final String businessName;
  final String businessSlug;
  final String? logoUrl;
  final bool isOwner;
  final String roleName;

  /// `admin`, `branch_manager`, `cashier`, `stock` or null (custom role).
  final String? roleTemplate;

  /// Effective permission keys (`sale.cancel`…); the owner has all.
  final Set<String> permissions;

  /// Active branches the user may enter, the default one first.
  final List<BranchRef> branches;

  /// Set a quick-switch PIN in this business (it can lock the phone).
  final bool hasPin;

  Membership copyWith({bool? hasPin}) => Membership(
    id: id,
    businessId: businessId,
    businessName: businessName,
    businessSlug: businessSlug,
    logoUrl: logoUrl,
    isOwner: isOwner,
    roleName: roleName,
    roleTemplate: roleTemplate,
    permissions: permissions,
    branches: branches,
    hasPin: hasPin ?? this.hasPin,
  );

  bool can(String permission) => isOwner || permissions.contains(permission);

  @override
  List<Object?> get props => <Object?>[
    id,
    businessId,
    businessName,
    businessSlug,
    logoUrl,
    isOwner,
    roleName,
    roleTemplate,
    permissions,
    branches,
    hasPin,
  ];
}

import '../../../../core/network/json.dart';
import '../../domain/entities/business_profile.dart';
import '../../domain/entities/membership.dart';
import '../../domain/entities/user_account.dart';

/// JSON of the API → auth entities (and back for the business fields).
abstract final class AuthMappers {
  static UserAccount user(Json json) => UserAccount(
    id: json.str('id'),
    fullName: json.str('displayName'),
    provider: AuthProvider.email,
    email: json.strOrNull('email'),
    phoneNumber: _national(json.strOrNull('phone')),
  );

  static Membership membership(Json json) {
    final Json business = json.obj('business');
    final Json role = json.obj('role');
    return Membership(
      id: json.str('id'),
      businessId: business.str('id'),
      businessName: business.str('name'),
      businessSlug: business.strOrNull('slug') ?? '',
      logoUrl: business.strOrNull('logoUrl'),
      isOwner: json.flag('isOwner'),
      roleName: role.str('name'),
      roleTemplate: role.strOrNull('templateKey'),
      permissions: json.strings('permissions').toSet(),
      hasPin: json.flag('hasPin'),
      branches: <BranchRef>[
        for (final Json branch in json.list('branches'))
          BranchRef(
            id: branch.str('id'),
            name: branch.str('name'),
            code: branch.str('code'),
            isDefault: branch.flag('isDefault'),
          ),
      ],
    );
  }

  static List<Membership> memberships(Object? json) => <Membership>[
    for (final Json item in jsonList(json)) membership(item),
  ];

  static BusinessProfile business(Json json) => BusinessProfile(
    id: json.str('id'),
    name: json.str('name'),
    type: businessType(json.strOrNull('type')),
    department: department(json.strOrNull('department')),
    logoPath: json.strOrNull('logoUrl'),
    taxId: json.strOrNull('taxId'),
  );

  static const Map<String, BusinessType> _types = <String, BusinessType>{
    'clothing_and_footwear': BusinessType.clothingAndFootwear,
    'neighborhood_store': BusinessType.neighborhoodStore,
    'food_and_drinks': BusinessType.foodAndDrinks,
    'beauty_and_care': BusinessType.beautyAndCare,
    'technology': BusinessType.technology,
    'hardware': BusinessType.hardware,
    'pets': BusinessType.pets,
    'other': BusinessType.other,
  };

  static BusinessType businessType(String? value) =>
      _types[value] ?? BusinessType.other;

  static String businessTypeName(BusinessType type) => _types.entries
      .firstWhere((MapEntry<String, BusinessType> e) => e.value == type)
      .key;

  static const Map<String, BoliviaDepartment> _departments =
      <String, BoliviaDepartment>{
        'beni': BoliviaDepartment.beni,
        'chuquisaca': BoliviaDepartment.chuquisaca,
        'cochabamba': BoliviaDepartment.cochabamba,
        'la_paz': BoliviaDepartment.laPaz,
        'oruro': BoliviaDepartment.oruro,
        'pando': BoliviaDepartment.pando,
        'potosi': BoliviaDepartment.potosi,
        'santa_cruz': BoliviaDepartment.santaCruz,
        'tarija': BoliviaDepartment.tarija,
      };

  static BoliviaDepartment department(String? value) =>
      _departments[value] ?? BoliviaDepartment.laPaz;

  static String departmentName(BoliviaDepartment department) => _departments
      .entries
      .firstWhere(
        (MapEntry<String, BoliviaDepartment> e) => e.value == department,
      )
      .key;

  /// `+59176543210` → `76543210`.
  static String? _national(String? e164) =>
      e164?.replaceFirst(RegExp(r'^\+591'), '');
}

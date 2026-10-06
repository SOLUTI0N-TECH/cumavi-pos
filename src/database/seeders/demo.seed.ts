process.env.TZ = 'UTC';

import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  initializeTransactionalContext,
  StorageDriver,
} from 'typeorm-transactional';
import { AppModule } from '../../app.module';
import { BranchesService } from '../../business/branches.service';
import { BusinessesService } from '../../business/businesses.service';
import { Branch } from '../../business/entities/branch.entity';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import { toBolivianE164 } from '../../common/text/text';
import { envs } from '../../config/envs.config';
import { Membership } from '../../team/entities/membership.entity';
import { MembershipsService } from '../../team/memberships.service';
import type { RoleTemplate } from '../../team/permission-catalog';
import { RolesService } from '../../team/roles.service';
import { UsersService } from '../../users/users.service';

/**
 * Negocio de demo con los datos de "Illimani Store" del mock
 * (`cumavi-pos/packages/mock-catalog/catalog.json`): 2 sucursales y un
 * usuario por rol. Usa los servicios reales (mismo registro que la app).
 * Solo desarrollo. Entrar con POST /v1/auth/dev { phone }.
 */
const OWNER = { phone: '76543210', name: 'Carla Mamani' };
interface DemoStaff {
  phone: string;
  name: string;
  role: RoleTemplate['key'];
  branches: string[];
}

const STAFF: DemoStaff[] = [
  {
    phone: '76543211',
    name: 'Luis Quispe',
    role: 'branch_manager',
    branches: ['C1'],
  },
  { phone: '76543212', name: 'Ana Choque', role: 'cashier', branches: ['C1'] },
  {
    phone: '76543213',
    name: 'Jorge Rojas',
    role: 'stock',
    branches: ['C1', 'C2'],
  },
];

const WEEKDAYS_9_TO_8 = [1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  opens: '09:00',
  closes: '20:00',
}));

async function main() {
  if (envs.isProduction) {
    throw new Error('The demo seed never runs in production');
  }
  initializeTransactionalContext({ storageDriver: StorageDriver.AUTO });
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const users = app.get(UsersService);
    const businesses = app.get(BusinessesService);
    const branches = app.get(BranchesService);
    const roles = app.get(RolesService);
    const memberships = app.get(MembershipsService);
    const membershipRepo = app.get<Repository<Membership>>(
      getRepositoryToken(Membership),
    );
    const branchRepo = app.get<Repository<Branch>>(getRepositoryToken(Branch));

    const owner = await users.findOrCreateByPhone(
      toBolivianE164(OWNER.phone)!,
      OWNER.name,
    );
    if (
      await membershipRepo.exist({
        where: { user_id: owner.id, is_owner: true },
      })
    ) {
      console.log('Demo business already exists; nothing to do.');
      return;
    }

    const { business, membership } = await businesses.register(owner.id, {
      name: 'Illimani Store',
      type: 'clothing_and_footwear',
      department: 'la_paz',
      city: 'La Paz',
      taxId: '1020304050',
      categoryNames: ['Ropa', 'Calzado', 'Accesorios'],
      paymentMethods: ['cash', 'qr', 'bank_transfer'],
      branchName: 'Sopocachi',
    });

    const ctx: TenantContext = {
      userId: owner.id,
      businessId: business.id,
      membershipId: membership.id,
      isOwner: true,
      permissions: new Set(),
      branchIds: 'all',
    };

    const main = membership.branches[0];
    await branches.update(ctx, main.id, {
      zone: 'Sopocachi',
      address: 'Av. 20 de Octubre #2145, Sopocachi',
      lat: -16.5086,
      lng: -68.1262,
      whatsapp: '76543210',
      sellsOnline: true,
      pickupEnabled: true,
      deliveryEnabled: true,
    });
    await branches.setOpeningHours(ctx, main.id, WEEKDAYS_9_TO_8);

    const second = await branches.create(ctx, {
      name: 'Miraflores',
      department: 'la_paz',
      city: 'La Paz',
      zone: 'Miraflores',
      address: 'Av. Busch #1550, Miraflores',
      lat: -16.5016,
      lng: -68.1199,
      sellsOnline: true,
      pickupEnabled: true,
    });
    await branches.setOpeningHours(ctx, second.id, WEEKDAYS_9_TO_8);

    const branchByCode = new Map<string, string>(
      (await branchRepo.find({ where: { business_id: business.id } })).map(
        (b) => [b.code, b.id],
      ),
    );

    for (const person of STAFF) {
      const user = await users.findOrCreateByPhone(
        toBolivianE164(person.phone)!,
        person.name,
      );
      const role = await roles.findByTemplate(business.id, person.role);
      await memberships.add({
        businessId: business.id,
        userId: user.id,
        roleId: role!.id,
        allBranches: false,
        branchIds: person.branches.map((code) => branchByCode.get(code)!),
        invitedBy: owner.id,
      });
    }

    console.log(`Demo business "${business.name}" (${business.slug}) created:`);
    console.log(`  owner          ${OWNER.phone}  ${OWNER.name}`);
    for (const person of STAFF) {
      console.log(
        `  ${person.role.padEnd(14)} ${person.phone}  ${person.name} (${person.branches.join(', ')})`,
      );
    }
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

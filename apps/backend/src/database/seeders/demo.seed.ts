process.env.TZ = 'UTC';

import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  initializeTransactionalContext,
  StorageDriver,
} from 'typeorm-transactional';
import { AppModule } from '../../app.module';
import { PasswordService } from '../../auth/password.service';
import { BranchesService } from '../../business/branches.service';
import { BusinessesService } from '../../business/businesses.service';
import { Branch } from '../../business/entities/branch.entity';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import { envs } from '../../config/envs.config';
import { Membership } from '../../team/entities/membership.entity';
import { MembershipsService } from '../../team/memberships.service';
import type { RoleTemplate } from '../../team/permission-catalog';
import { RolesService } from '../../team/roles.service';
import { UsersService } from '../../users/users.service';
import { seedDemoCatalog } from './demo-catalog';
import { seedDemoSales } from './demo-sales';
import { seedDemoStore } from './demo-store';

/**
 * Negocio de demo con los datos de "Illimani Store" del mock
 * (`packages/mock-catalog/catalog.json` del monorepo): 2 sucursales y un
 * usuario por rol, con su catálogo, fotos, stock, caja y ventas. Usa los servicios reales
 * (mismo registro que la app).
 * Solo desarrollo. Todos entran con POST /v1/auth/login y la contraseña
 * `DEMO_PASSWORD`.
 */
const DEMO_PASSWORD = 'Demo1234';
const OWNER = {
  email: 'duena@illimani.test',
  phone: '76543210',
  name: 'Carla Mamani',
};
interface DemoStaff {
  email: string;
  phone: string;
  name: string;
  role: RoleTemplate['key'];
  branches: string[];
}

const STAFF: DemoStaff[] = [
  {
    email: 'encargado@illimani.test',
    phone: '76543211',
    name: 'Luis Quispe',
    role: 'branch_manager',
    branches: ['C1'],
  },
  {
    email: 'cajero@illimani.test',
    phone: '76543212',
    name: 'Ana Choque',
    role: 'cashier',
    branches: ['C1'],
  },
  {
    email: 'almacen@illimani.test',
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
    const passwords = app.get(PasswordService);
    const passwordHash = await passwords.hash(DEMO_PASSWORD);
    const account = async (person: {
      email: string;
      phone: string;
      name: string;
    }) =>
      (await users.findByEmailWithPassword(person.email)) ??
      users.createWithPassword({
        displayName: person.name,
        email: person.email,
        phone: person.phone,
        passwordHash,
      });
    const businesses = app.get(BusinessesService);
    const branches = app.get(BranchesService);
    const roles = app.get(RolesService);
    const memberships = app.get(MembershipsService);
    const membershipRepo = app.get<Repository<Membership>>(
      getRepositoryToken(Membership),
    );
    const branchRepo = app.get<Repository<Branch>>(getRepositoryToken(Branch));

    const owner = await account(OWNER);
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

    const staffIds = new Map<string, string>();
    for (const person of STAFF) {
      const user = await account(person);
      staffIds.set(person.role, user.id);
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
    console.log(`  owner          ${OWNER.email.padEnd(25)} ${OWNER.name}`);
    for (const person of STAFF) {
      console.log(
        `  ${person.role.padEnd(14)} ${person.email.padEnd(25)} ${person.name} (${person.branches.join(', ')})`,
      );
    }
    console.log(`  password       ${DEMO_PASSWORD}`);

    const productCount = await seedDemoCatalog(app, ctx, {
      main: branchByCode.get('C1')!,
      second: branchByCode.get('C2')!,
    });
    console.log(
      `  catalog        ${productCount} products with stock in C1; transfer C1 → C2 sent`,
    );

    const { sales } = await seedDemoSales(app, ctx, {
      branchId: branchByCode.get('C1')!,
      managerId: staffIds.get('branch_manager')!,
      cashierId: staffIds.get('cashier')!,
    });
    console.log(
      `  cash & sales   ${sales} sales in C1: closed session (manager), open session (cashier)`,
    );

    const store = await seedDemoStore(app, ctx, branchByCode.get('C1')!);
    console.log(
      `  online store   /${store.slug} enabled; ${store.orders} web orders in C1 (new, confirmed, ready)`,
    );
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

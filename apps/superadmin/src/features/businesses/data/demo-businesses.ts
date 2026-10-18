import type { BusinessStatus, BusinessType, Department } from '@cumavi-pos/api-client';

import type { AdminBusinessBranch, AdminBusinessDetail } from '../domain/admin-business';

// Demo businesses of the mock flavor. The first two match the business panel's
// demo data (Illimani Store, Veterinaria Patitas, owner 76543210).

interface Seed {
  id: string;
  slug: string;
  name: string;
  type: BusinessType;
  department: Department;
  city: string;
  status: BusinessStatus;
  taxId?: string;
  owner: [name: string, phone: string, email?: string];
  createdAt: string;
  branches: [name: string, zone: string][];
  members: number;
  products: number;
  sales: [count: number, amount: number];
  lastActivityAt: string | null;
  online?: boolean;
  suspended?: [at: string, reason: string];
}

const SEEDS: Seed[] = [
  {
    id: 'business-illimani',
    slug: 'illimani-store',
    name: 'Illimani Store',
    type: 'clothing_and_footwear',
    department: 'la_paz',
    city: 'La Paz',
    status: 'active',
    taxId: '1020304050',
    owner: ['Valeria Quispe', '+59176543210', 'valeria@illimani.test'],
    createdAt: '2026-09-25T14:10:00Z',
    branches: [
      ['Sopocachi', 'Sopocachi'],
      ['Miraflores', 'Miraflores'],
    ],
    members: 4,
    products: 14,
    sales: [186, 41_250.5],
    lastActivityAt: '2026-10-14T21:40:00Z',
    online: true,
  },
  {
    id: 'business-patitas',
    slug: 'veterinaria-patitas',
    name: 'Veterinaria Patitas',
    type: 'pets',
    department: 'santa_cruz',
    city: 'Santa Cruz de la Sierra',
    status: 'suspended',
    owner: ['Valeria Quispe', '+59176543210', 'valeria@illimani.test'],
    createdAt: '2026-09-30T16:00:00Z',
    branches: [['Equipetrol', 'Equipetrol']],
    members: 2,
    products: 38,
    sales: [12, 2_180],
    lastActivityAt: '2026-10-08T13:05:00Z',
    suspended: ['2026-10-09T15:00:00Z', 'Datos de contacto falsos en el registro; pedimos verificar el NIT.'],
  },
  {
    id: 'business-tornillo',
    slug: 'ferreteria-el-tornillo',
    name: 'Ferretería El Tornillo',
    type: 'hardware',
    department: 'santa_cruz',
    city: 'Santa Cruz de la Sierra',
    status: 'active',
    taxId: '4433221',
    owner: ['Marco Antonio Rojas', '+59170011223'],
    createdAt: '2026-10-01T12:30:00Z',
    branches: [
      ['Plan 3000', 'Plan 3000'],
      ['Villa 1ro de Mayo', 'Villa 1ro de Mayo'],
      ['Mercado Abasto', 'Abasto'],
    ],
    members: 7,
    products: 412,
    sales: [530, 96_430.75],
    lastActivityAt: '2026-10-14T19:12:00Z',
  },
  {
    id: 'business-dona-rosa',
    slug: 'tienda-dona-rosa',
    name: 'Tienda Doña Rosa',
    type: 'neighborhood_store',
    department: 'cochabamba',
    city: 'Cochabamba',
    status: 'active',
    owner: ['Rosa Flores', '+59171122334'],
    createdAt: '2026-10-03T09:45:00Z',
    branches: [['Cala Cala', 'Cala Cala']],
    members: 1,
    products: 160,
    sales: [912, 18_904],
    lastActivityAt: '2026-10-14T23:01:00Z',
    online: true,
  },
  {
    id: 'business-kanta',
    slug: 'kanta-belleza',
    name: 'Kanta Belleza',
    type: 'beauty_and_care',
    department: 'la_paz',
    city: 'El Alto',
    status: 'active',
    owner: ['Jhoselin Mamani', '+59172233445', 'jhoselin@kanta.test'],
    createdAt: '2026-10-04T18:20:00Z',
    branches: [['Ciudad Satélite', 'Ciudad Satélite']],
    members: 3,
    products: 74,
    sales: [143, 12_310],
    lastActivityAt: '2026-10-13T20:30:00Z',
    online: true,
  },
  {
    id: 'business-tecnomax',
    slug: 'tecnomax-bolivia',
    name: 'TecnoMax Bolivia',
    type: 'technology',
    department: 'santa_cruz',
    city: 'Santa Cruz de la Sierra',
    status: 'active',
    taxId: '99887766',
    owner: ['Carlos Gutiérrez', '+59173344556'],
    createdAt: '2026-10-05T11:00:00Z',
    branches: [
      ['Centro', 'Casco viejo'],
      ['Ventura Mall', 'Equipetrol Norte'],
    ],
    members: 6,
    products: 230,
    sales: [64, 148_900],
    lastActivityAt: '2026-10-14T17:45:00Z',
  },
  {
    id: 'business-espiga',
    slug: 'panaderia-la-espiga',
    name: 'Panadería La Espiga',
    type: 'food_and_drinks',
    department: 'tarija',
    city: 'Tarija',
    status: 'active',
    owner: ['Luis Aramayo', '+59174455667'],
    createdAt: '2026-10-06T07:15:00Z',
    branches: [['Mercado Central', 'Centro']],
    members: 2,
    products: 32,
    sales: [1_204, 9_870.5],
    lastActivityAt: '2026-10-14T12:00:00Z',
  },
  {
    id: 'business-sucre-colonial',
    slug: 'boutique-sucre-colonial',
    name: 'Boutique Sucre Colonial',
    type: 'clothing_and_footwear',
    department: 'chuquisaca',
    city: 'Sucre',
    status: 'active',
    owner: ['Paola Arce', '+59175566778', 'paola@sucrecolonial.test'],
    createdAt: '2026-10-07T15:40:00Z',
    branches: [['Plaza 25 de Mayo', 'Centro']],
    members: 2,
    products: 58,
    sales: [0, 0],
    lastActivityAt: '2026-10-07T16:10:00Z',
  },
  {
    id: 'business-mascotas-oruro',
    slug: 'mascotas-felices-oruro',
    name: 'Mascotas Felices',
    type: 'pets',
    department: 'oruro',
    city: 'Oruro',
    status: 'active',
    owner: ['Edwin Choque', '+59176677889'],
    createdAt: '2026-10-09T10:05:00Z',
    branches: [['Avenida 6 de Agosto', 'Centro']],
    members: 1,
    products: 21,
    sales: [27, 3_420],
    lastActivityAt: '2026-10-12T22:15:00Z',
  },
  {
    id: 'business-estudiante',
    slug: 'libreria-el-estudiante',
    name: 'Librería El Estudiante',
    type: 'other',
    department: 'potosi',
    city: 'Potosí',
    status: 'active',
    owner: ['Gladys Copa', '+59177788990'],
    createdAt: '2026-10-10T14:00:00Z',
    branches: [['Calle Bolívar', 'Centro']],
    members: 2,
    products: 310,
    sales: [88, 5_160],
    lastActivityAt: '2026-10-14T15:30:00Z',
  },
  {
    id: 'business-don-pepe',
    slug: 'saltenaria-don-pepe',
    name: 'Salteñería Don Pepe',
    type: 'food_and_drinks',
    department: 'cochabamba',
    city: 'Quillacollo',
    status: 'closed',
    owner: ['José Vargas', '+59178899001'],
    createdAt: '2026-09-27T08:00:00Z',
    branches: [['Plaza principal', 'Centro']],
    members: 1,
    products: 9,
    sales: [0, 0],
    lastActivityAt: '2026-10-02T11:00:00Z',
  },
  {
    id: 'business-amazonia',
    slug: 'calzados-amazonia',
    name: 'Calzados Amazonía',
    type: 'clothing_and_footwear',
    department: 'beni',
    city: 'Trinidad',
    status: 'suspended',
    owner: ['Fernando Suárez', '+59179900112'],
    createdAt: '2026-10-02T13:30:00Z',
    branches: [['Mercado Campesino', 'Centro']],
    members: 1,
    products: 45,
    sales: [3, 640],
    lastActivityAt: '2026-10-05T18:00:00Z',
    suspended: ['2026-10-06T10:00:00Z', 'Varios pedidos en línea reportados como estafa por los compradores.'],
  },
  {
    id: 'business-agro-pando',
    slug: 'agro-pando',
    name: 'Agro Pando',
    type: 'hardware',
    department: 'pando',
    city: 'Cobija',
    status: 'active',
    owner: ['Ruth Méndez', '+59160011223'],
    createdAt: '2026-10-12T16:45:00Z',
    branches: [['Barrio Junín', 'Junín']],
    members: 1,
    products: 0,
    sales: [0, 0],
    lastActivityAt: null,
  },
];

function branchesOf(seed: Seed): AdminBusinessBranch[] {
  return seed.branches.map(([name, zone], index) => ({
    id: `${seed.id}-branch-${index + 1}`,
    name,
    code: `C${index + 1}`,
    city: seed.city,
    zone,
    isActive: true,
    isDefault: index === 0,
  }));
}

/** Fresh copy of the demo businesses (the mock repository mutates its own copy). */
export function demoBusinesses(): AdminBusinessDetail[] {
  return SEEDS.map((seed) => ({
    id: seed.id,
    slug: seed.slug,
    name: seed.name,
    type: seed.type,
    department: seed.department,
    city: seed.city,
    status: seed.status,
    taxId: seed.taxId ?? null,
    owner: {
      id: `user-${seed.owner[1].slice(-8)}`,
      displayName: seed.owner[0],
      phone: seed.owner[1],
      email: seed.owner[2] ?? null,
    },
    ownerInvitation: null,
    createdAt: seed.createdAt,
    metrics: {
      branches: seed.branches.length,
      members: seed.members,
      products: seed.products,
      sales30d: { count: seed.sales[0], amount: seed.sales[1] },
      // About one sale in eight comes from the online store of those that have it.
      orders30d: seed.online
        ? { count: Math.round(seed.sales[0] / 8), amount: Math.round((seed.sales[1] / 8) * 100) / 100 }
        : { count: 0, amount: 0 },
      lastSaleAt: seed.sales[0] > 0 ? seed.lastActivityAt : null,
      onlineStore: seed.online ?? false,
      lastActivityAt: seed.lastActivityAt,
    },
    branches: branchesOf(seed),
    onlineStoreEnabled: seed.online ?? false,
    suspendedAt: seed.suspended?.[0] ?? null,
    suspendedReason: seed.suspended?.[1] ?? null,
  }));
}

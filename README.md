# CUMAVI POS

Un solo repositorio para el punto de venta, el catálogo de pedidos y su API:

| Carpeta | Qué es | Tecnología |
|---|---|---|
| `apps/backend` | API multi-negocio y multi-sucursal (`cumavi-shop-backend`): auth, catálogo, inventario, caja, ventas, tienda en línea, pedidos | NestJS 11 + PostgreSQL 16 + Redis (npm) |
| `apps/mobile` | App POS del dueño de la tienda: ventas, caja, inventario con variantes | Flutter 3.47.4 (fvm) |
| `apps/web` | Catálogo público de cada tienda (el cliente arma su pedido sin cuenta) y panel del negocio en `/panel` | Next.js 16 + TypeScript |
| `apps/superadmin` | Panel de plataforma del equipo de CUMAVI: negocios, usuarios, suscripciones | Next.js 16 + TypeScript |
| `packages/ui` | Componentes React compartidos de las webs, con el estilo del POS | React + Tailwind |
| `packages/api-client` | Cliente de la API: errores, idempotencia, sesión y rutas de sesión | TypeScript |
| `packages/mock-catalog` | Tiendas y productos de demo (los mismos del POS) + fotos | JSON |
| `packages/design-tokens` | Colores, radios y tema de Tailwind del POS para la web | CSS |

Las dos apps hablan con `apps/backend` y conservan datos simulados detrás
de las mismas interfaces (repositorios) para demos y pruebas.

Paneles de administración (negocio y plataforma): [`docs/paneles`](docs/paneles/README.md).

Novedades y plan de funciones nuevas: [`docs/roadmap.md`](docs/roadmap.md)
(app) y [`docs/backend-roadmap.md`](docs/backend-roadmap.md) (API).

## Requisitos

- Node 22 (`.nvmrc`) y pnpm 10. Una sola vez, en una terminal como
  administrador: `corepack enable` (Turborepo necesita `pnpm` en el PATH).
- Flutter con [fvm](https://fvm.app): `apps/mobile/.fvmrc` fija la versión.
- Backend: npm 10 y Docker (Postgres y Redis). `apps/backend` **no** es parte
  del workspace de pnpm ni de turbo: tiene su propio `package-lock.json`.

## Comandos

```bash
pnpm install            # dependencias de la web y los paquetes
pnpm dev                # catálogo en http://localhost:3000 y panel en /panel
pnpm dev:superadmin     # plataforma (superadmin) en http://localhost:3001
pnpm build              # build de producción de la web
pnpm lint               # ESLint
pnpm typecheck          # TypeScript
pnpm test               # pruebas (Vitest)

cd apps/mobile
fvm flutter pub get
fvm flutter run         # POS en el celular o emulador
fvm flutter test

cd apps/backend
cp .env.template .env   # y completar JWT_ACCESS_SECRET
docker compose up -d cumavi-postgres cumavi-redis   # Postgres en el puerto 5433
npm install
npm run migration:run && npm run seed && npm run seed:demo
npm run start:dev       # API en http://localhost:3000/v1, Swagger en /docs
```

Detalle del backend (usuarios de demo, pruebas, migraciones) en
`apps/backend/README.md`.

La tienda de demo está en `/illimani-store`. La raíz `/` lista las tiendas.

## Catálogo web (`apps/web`)

Recorrido del cliente, basado en el diseño de "pedido sin registro":

1. **Catálogo** `/<tienda>`: buscador (nombre, categoría, color o talla, sin
   importar tildes), categorías con conteo, vista en cuadrícula o lista.
   Los productos simples se agregan desde la tarjeta; los que tienen
   variantes abren el selector ("Elegir").
2. **Producto** `/<tienda>/p/<producto>`: galería, un valor por tipo de
   variante (color + talla), stock de esa combinación y cantidad. El link
   compartido por WhatsApp muestra foto, nombre y precio.
3. **Pedido** `/<tienda>/pedido`: líneas con la foto y la variante, resumen y
   "Finalizar pedido": nombre, celular boliviano, recojo o envío, nota y
   forma de pago.
4. **Confirmación**: con la API, `/<tienda>/pedido/confirmado?t=<token>`
   muestra el estado real del pedido (ya llegó a la bandeja del POS) y
   WhatsApp es opcional; con el mock, `?n=<n°>` y el botón que envía el
   pedido completo por WhatsApp a la tienda.

El carrito se guarda en el navegador (uno por tienda), así no se pierde al
recargar.

### Datos: mock o backend

- **Sin `NEXT_PUBLIC_API_URL`**: catálogo de `packages/mock-catalog` y
  pedidos en el navegador (export estático, como hasta ahora).
- **Con `NEXT_PUBLIC_API_URL=http://localhost:3000`** (`apps/backend`):
  tienda, sucursales, métodos de pago y productos de la API pública; las
  páginas se generan al visitarlas y se regeneran cada minuto (ISR). El
  pedido va a `POST /v1/public/stores/{slug}/orders`: el servidor recalcula
  precios y stock (`priceChanged`, `insufficientStock` se muestran en el
  checkout y recargan el catálogo) y avisa al POS en tiempo real. Para
  retiro se elige la sucursal si hay varias.

### Arquitectura

La misma organización que el POS: `src/features/<feature>/{domain,data,presentation}`.

- `domain`: entidades y reglas puras (stock, variantes, carrito, horario,
  mensaje de WhatsApp) — probadas con Vitest.
- `data`: implementaciones de los repositorios (mock y HTTP).
  `catalogRepository()` y `orderRepository()` eligen según
  `NEXT_PUBLIC_API_URL`.
- `presentation`: componentes. Las páginas (`src/app`) son del servidor y
  pasan el catálogo a los componentes cliente con `StoreProvider`.
- Textos en `apps/web/messages/es.json` (next-intl), con claves verificadas por
  TypeScript. El catálogo público nunca incluye precios de costo.
- Estilo: tokens del POS (`packages/design-tokens`) como utilidades de
  Tailwind (`bg-ink`, `text-secondary`, `rounded-xl`) y tipografía Outfit.

### Varias tiendas desde el inicio

Cada URL incluye la tienda y cada tienda tiene zona y coordenadas. Es la base
del catálogo de toda la ciudad: primero un link por tienda (esto), después
un directorio con búsqueda entre tiendas y, al final, el mapa.

## Publicar la web

En línea en **https://cumavi-pos-catalogo.netlify.app** (Netlify, sitio
`cumavi-pos-catalogo`). Desde que existe el panel del negocio la web ya no se
exporta estática: corre con el runtime de Next en Netlify (las páginas de la
tienda se siguen generando en el build; `/panel` se genera en cada visita).

- Configuración del sitio: *Package directory* `apps/web` (lee
  `apps/web/netlify.toml`).
- Variables: las de `apps/web/.env.example` (`NEXT_PUBLIC_SITE_URL`,
  `NEXT_PUBLIC_DATA_SOURCE`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_FIREBASE_*`).
  `NEXT_PUBLIC_DEV_AUTH` nunca en `true` en producción.

```bash
cd apps/web
netlify deploy --build --prod --site 61028f07-9377-48bd-894c-a0cca39a5538
```

Con el backend (`NEXT_PUBLIC_API_URL`) la web ya no se exporta: necesita el
runtime de Next.js (`pnpm build && pnpm start`, o Netlify con su runtime de
Next) para generar las páginas bajo demanda.

## Panel del negocio (`/panel`)

Alcance y arquitectura en [`docs/paneles`](docs/paneles/README.md). Con
`NEXT_PUBLIC_DATA_SOURCE=mock` (por defecto) se entra con las cuentas de
demostración de cada rol; con `api`, contra el backend (`NEXT_PUBLIC_API_URL`).
El código del panel vive en `apps/web/src/panel` y `src/app/panel`, y la tienda
nunca lo importa (regla de ESLint).

## App POS (`apps/mobile`)

Ver `apps/mobile/README.md`: arquitectura limpia por feature, Cubits,
go_router, get_it, textos en ARB y servicios del celular (cámara, impresora
Bluetooth, WhatsApp).

## Datos simulados compartidos

`packages/mock-catalog/catalog.json` replica el seed del POS
(`apps/mobile/lib/features/catalog/data/datasources/catalog_seed_data.dart`)
y es también lo que carga `npm run seed:demo` del backend: si cambias uno,
cambia el otro. Las fotos viven en
`packages/mock-catalog/images` y se copian a `apps/web/public/mock-catalog`
antes de `dev` y `build`.

## CI

`.github/workflows/web.yml`, `mobile.yml` y `backend.yml` corren solo cuando
cambia su parte del repositorio (lint, tipos, pruebas y build; format,
analyze y pruebas en Flutter; en el backend, las pruebas unitarias; las de
integración necesitan Postgres y se corren en local con `npm run test:int`).

# Paneles web: negocio y plataforma

Dos paneles de administración para Cumavi, construidos con el mismo estilo y la
misma organización que la app POS y el catálogo web:

| Panel | Para quién | Dónde vive | Alcance |
|---|---|---|---|
| **Panel del negocio** | Dueño y equipo de cada negocio | Dentro de la web (`apps/web`), en `/panel/<slug>` | [panel-negocio.md](panel-negocio.md) |
| **Panel de plataforma** (superadmin) | Equipo de Cumavi: registro, suscripciones, soporte | App aparte (`apps/superadmin`), en `admin.<dominio>` | [panel-plataforma.md](panel-plataforma.md) |

El backend (`cumavi-shop-backend`) lo construye otra persona; estos documentos
dicen qué consume cada panel y qué endpoints faltan (sección "Lo que el panel
necesita del backend" de cada documento).

Última actualización: 2026-10-28.

## 1. El sistema completo

```mermaid
flowchart LR
  subgraph WEB["Web · apps/web"]
    TIENDA["Tienda pública<br/>/&lt;slug&gt;"]
    PANEL["Panel del negocio<br/>/panel/&lt;slug&gt;"]
  end
  POS["App POS<br/>apps/mobile"]
  SUPER["Panel de plataforma<br/>apps/superadmin"]
  API["API /v1<br/>cumavi-shop-backend"]
  TIENDA -- "/v1/public/*" --> API
  POS -- "rutas de negocio<br/>x-business-id, x-branch-id" --> API
  PANEL -- "las mismas rutas de negocio" --> API
  SUPER -- "/v1/admin/*" --> API
```

- La **tienda pública** es lo que ve el comprador (`/<slug>`). Se configura
  desde la app POS o desde el panel ("Tienda en línea").
- El **panel del negocio** está en la misma web que la tienda: el dueño entra
  por `/panel/<slug>` o desde `/<slug>/admin`, y desde el panel tiene "Ver mi
  tienda". Usa exactamente la misma API que la app POS; no necesita un backend
  propio.
- El **panel de plataforma** solo usa `/v1/admin/*` y vive aparte.

## 2. Decisión: dónde vive cada panel

**Panel del negocio dentro de `apps/web`, en el mismo dominio que las tiendas
(`/panel/<slug>`).** Propuesta de Daniel, decidida el 2026-10-14.

| A favor | Lo que se acepta a cambio |
|---|---|
| Una sola web para el negocio: su tienda y su panel en el mismo lugar | La tienda y el panel comparten origen: lo que corra en una página de tienda corre en el mismo origen que la sesión del panel. Se cubre con las reglas de §7 |
| Una sola app, un solo despliegue, una sola configuración | Una publicación lleva la tienda y el panel juntos; un error en piezas compartidas (layout raíz, `proxy.ts`, estilos globales) afecta a los dos |
| La tienda y el panel reutilizan componentes y tipos sin paquetes intermedios | La web deja la exportación estática **ahora** (en P0) y no en B7: la sesión del panel necesita route handlers |

Las otras opciones evaluadas fueron una app aparte en `panel.<dominio>` y la
misma app servida en un subdominio con `proxy.ts`. Ambas separan el origen.

**Cuándo reconsiderar:** si las tiendas necesitan scripts de terceros (pixel de
Facebook, Google Analytics, widgets de chat) o contenido con HTML, o al llegar
el chat del marketplace (fase 2). En ese momento el panel se sirve desde un
subdominio propio antes de habilitar esas funciones. El código no cambia: solo
el dominio y `proxy.ts`.

**Superadmin en una app aparte (`apps/superadmin`, `admin.<dominio>`).** Otro
tipo de usuario y de permisos (PLA-R1), y se puede cerrar más (solo Google,
Cloudflare Access o lista de IPs) sin tocar la web de los negocios.

## 3. Tecnología

La misma base que `apps/web`, más lo que pide un panel con muchas tablas y
formularios:

| Pieza | Elección | Por qué |
|---|---|---|
| Framework | **Next.js 16** (App Router) + React 19 + TypeScript estricto | Es la web actual; las route handlers guardan la sesión en una cookie segura (§6) |
| Estilos | **Tailwind CSS v4** + `@cumavi-pos/design-tokens`, tipografía Outfit | El mismo look del POS |
| Componentes | `packages/ui`: Radix UI (primitivos accesibles) + Tailwind, al estilo shadcn/ui; íconos `lucide-react`; toasts `sonner` | La web ya usa Radix, lucide y sonner; el superadmin los comparte |
| Datos del servidor | **TanStack Query v5** | Cache, paginación, reintentos e invalidación al guardar; refresco con eventos del socket |
| Tablas | **TanStack Table v8** (sin estilos propios) | Orden, selección, columnas visibles y paginación del servidor con nuestro diseño |
| Formularios | react-hook-form + zod | Igual que la web |
| Estado de la UI | zustand | Igual que la web (negocio y sucursal activos, preferencias) |
| Textos | next-intl, `messages/es.json` con claves verificadas por TypeScript | Igual que la web |
| Gráficos | Recharts con los colores de los tokens | Reportes e inicio |
| Fechas | date-fns + `@date-fns/tz` (`America/La_Paz`) | "Hoy" en la zona del negocio (REP-R1) |
| Tiempo real | socket.io-client | Tablero de pedidos (namespace `/realtime`, eventos `order.created` y `order.updated`, B7) |
| Login | Correo y contraseña contra `POST /v1/auth/login` | Igual que la app (el backend ya no usa Firebase) |
| Tipos de la API | `openapi-typescript` desde el JSON de Swagger del backend | Los tipos no se escriben a mano y se regeneran con cada fase |
| Pruebas | Vitest (dominio, mapeos, permisos, cliente HTTP); Playwright para un recorrido básico por panel | Igual que la web, más una prueba de punta a punta |
| Monorepo | pnpm + Turborepo (ya existentes) | |

Las librerías del panel (TanStack, Recharts, socket.io) solo se
importan desde código del panel, así no llegan a las páginas de la tienda
(§7, PAN-S5).

## 4. Estructura

```
apps/
  mobile/          App POS (Flutter)
  web/             Tienda pública + panel del negocio      ← el panel se agrega aquí
  superadmin/      Panel de plataforma                     ← nuevo
packages/
  design-tokens/   Colores y radios del POS (+ los que faltan: violeta, dorado, espaciado)
  mock-catalog/    Datos de demo compartidos
  ui/              Componentes React compartidos           ← nuevo
  api-client/      Cliente HTTP, sesión, errores y tipos de la API   ← nuevo
```

Dentro de `apps/web`, la tienda y el panel quedan separados por carpetas; cada
feature mantiene `domain`, `data` y `presentation`, como hoy:

```
apps/web/
  messages/es.json              Namespaces de la tienda y namespaces panel.*
  src/
    app/
      layout.tsx                Raíz mínima: <html>, fuente, nada del panel ni de la tienda
      (tienda)/                 Grupo de rutas: lo que existe hoy, mismas URLs
        layout.tsx              Providers de la tienda
        page.tsx                Directorio
        [store]/…               Catálogo, producto, pedido
      panel/                    Todo bajo /panel
        layout.tsx              Providers del panel: sesión, TanStack Query, permisos
        ingresar/               Login
        page.tsx                Elegir negocio
        cuenta/
        [negocio]/              Layout con barra lateral; una carpeta por sección
        api/session/            Route handlers: login, refresh, logout (§6)
    features/<feature>/         Tienda (catalog, cart, ordering), sin cambios
    panel/
      features/<feature>/
        domain/                 Entidades, reglas puras, interfaz del repositorio (+ tests)
        data/                   mock-<x>-repository.ts, http-<x>-repository.ts, index.ts
        presentation/           Componentes y hooks de TanStack Query
      shared/                   Shell, permisos (can, <Can>), formatos de dinero y fecha
    shared/                     Lo común a tienda y panel (lib)
    proxy.ts                    Solo /panel/*: redirige a /panel/ingresar si no hay sesión
```

`/panel` es un segmento estático, así que Next lo resuelve antes que la ruta
dinámica `[store]`; por eso `panel` y otras palabras quedan reservadas como slug
(PAN-S7).

### `packages/ui`

- Los primitivos que hoy viven en `apps/web/src/shared/ui` (Button, Chip,
  Dialog, StatusPill, EmptyState, QuantityStepper) se mudan aquí; la tienda, el
  panel y el superadmin los importan del paquete, sin cambio visual.
- Nuevos para los paneles: Input, Textarea, Select, Combobox, Checkbox, Switch,
  RadioGroup, DateRangePicker, Tabs, DropdownMenu, Popover, Tooltip,
  ConfirmDialog, Sheet (panel lateral), Card, StatCard, DataTable, Pagination,
  Skeleton, PageHeader, AppShell (barra lateral y superior), FileDropzone con
  orden de imágenes, MoneyInput (Bs), PhoneInput (+591), CommandPalette, y
  envoltorios de gráficos.
- Mismo lenguaje visual del POS: tinta `#292526` como color principal, fondo
  `#F2F2F2`, superficies blancas, radios grandes (tarjetas 24 px, botones en
  píldora), píldoras de estado. En escritorio se usa una densidad mayor
  (controles de 40 px, tablas con divisores suaves). Solo tema claro en v1, como
  la app.

### `packages/api-client`

- `fetch` con la base `/v1`, lectura del sobre `{ok, data}` y de las listas
  `{items, total, page, limit}` o con cursor.
- Errores tipados: `ApiError {status, code, message, details}` con los mismos
  `code` que `FailureCode` de la app (D16); los textos de cada código en
  `messages/es.json` (`errors.<code>`).
- Encabezados `Authorization`, `x-business-id`, `x-branch-id`; UUID v7 e
  `Idempotency-Key` en cada escritura.
- Renovación del access token una sola vez para todas las pestañas (§6).
- Tipos generados desde Swagger (`openapi-typescript`).
- Lo usan el panel del negocio y el superadmin. La tienda sigue con sus propios
  repositorios (`catalogRepository()`, `orderRepository()`), que en B7 pasan a
  HTTP sobre este mismo cliente.

## 5. Datos simulados primero, API después

Igual que la app POS: **cada feature define su repositorio (la interfaz es el
contrato) y tiene una implementación simulada y una HTTP**. Así los paneles
avanzan sin esperar al backend y se conectan módulo por módulo cuando cada fase
B está lista.

- `data/index.ts` de cada feature elige la implementación:
  `NEXT_PUBLIC_DATA_SOURCE=mock|api` para toda la app y
  `NEXT_PUBLIC_MOCK_MODULES=purchases,reports` para dejar en simulado los
  módulos que el backend todavía no tiene.
- Los datos simulados salen de `packages/mock-catalog` (los mismos de la app y
  la tienda) y viven en memoria del navegador.
- Las interfaces siguen los endpoints de `docs/modulos/*`; cuando el backend
  publica la fase, los tipos generados confirman o corrigen el contrato.
- Conectados y probados contra el backend local:
  - 2026-12-15: `session` (correo y contraseña), `business` (perfil y
    ajustes) y `branches` (lista, detalle y horario).
  - 2026-12-16: `roles`, `catalog` (productos, fotos, precios por sucursal),
    `inventory` (stock, movimientos, traspasos, reposición, mínimos), `cash`
    (cajas, sesiones, métodos de pago y ventas), `customers`, `orders`
    (tablero, historial y tienda en línea), `team` (equipo y auditoría) y
    `purchases` (proveedores, órdenes y por pagar).
  - 2026-12-17: `reports` y `counts`, sin endpoints propios en el backend (ver
    §11), y el tablero de pedidos en tiempo real.
    - Reportes se calcula en el navegador con las mismas funciones de
      `reports/domain`: ventas, productos y margen desde `/sales` y
      `/returns`; cajas desde `/cash-sessions`; inventario desde `/products`
      por sucursal; por pagar desde `/payables`.
    - Conteos: el conteo en curso vive en el navegador (`localStorage`, por
      negocio). Al aplicarlo, cada diferencia se registra como ajuste de stock
      real con motivo `count` y nota `CI-0001 · Categoría`. La lista suma los
      conteos aplicados desde otros navegadores, armados desde esos ajustes
      (solo con las líneas que cambiaron el stock).
    - Pedidos: el tablero se conecta a `/realtime` con el token, se suscribe a
      la sucursal y recarga con `order.created` y `order.updated`. Mientras
      está conectado consulta cada 60 s como respaldo (cada 15 s si no).
- Sigue sin backend `subscription`. Con `NEXT_PUBLIC_DATA_SOURCE=api` se lo
  deja en `NEXT_PUBLIC_MOCK_MODULES`: entonces "Plan y suscripción" muestra
  "Muy pronto" y no aparece el aviso de prueba arriba del panel
  (`awaitsBackend`); la demostración completa se ve con
  `NEXT_PUBLIC_DATA_SOURCE=mock`. Con la API:

  ```bash
  NEXT_PUBLIC_DATA_SOURCE=api
  NEXT_PUBLIC_MOCK_MODULES=subscription
  ```

  Con el backend del seeder de demo se entra con `duena@illimani.test` /
  `Demo1234`. Los módulos simulados muestran los datos del negocio de
  demostración, no los del backend.
- **Superadmin**, conectado y probado contra el backend local el 2026-12-17:
  - `session`: correo y contraseña. Si la cuenta entra con una contraseña
    temporal (así crea el seeder el primer superadmin, con `SUPERADMIN_EMAIL`
    y `SUPERADMIN_PASSWORD`), pide cambiarla antes de seguir. Mientras no
    exista `GET /v1/admin/me` (BP1), reconoce a un superadmin porque
    `GET /v1/admin/businesses` le responde (un 403 dice "Esta cuenta no es
    parte del equipo de CUMAVI") y le da el único rol que existe, "Super
    Administrador", con los cinco permisos del backend.
  - `businesses`: lista con búsqueda y estado, detalle, suspender, reactivar
    y "Nueva contraseña temporal" para el dueño
    (`POST /v1/admin/users/{id}/reset-password`). La lista del backend no trae
    rubro, ciudad ni métricas: se pide el perfil de cada negocio de la página
    (una consulta por fila) y se ocultan los filtros, las métricas, las
    sucursales y las notas (`businessesFeatures()`).
  - Esperan al backend y muestran "Muy pronto":

    ```bash
    NEXT_PUBLIC_DATA_SOURCE=api
    NEXT_PUBLIC_MOCK_MODULES=users,metrics,team,audit,subscriptions
    ```

  - Ya no usa Firebase ni el ingreso por celular: se quitaron la dependencia
    `firebase` y las variables `NEXT_PUBLIC_FIREBASE_*` y
    `NEXT_PUBLIC_DEV_AUTH`. Las cuentas de demostración (con datos simulados)
    entran con su correo y `Demo1234`.
- Cada `http-<x>-repository.ts` traduce los nombres del backend a los del
  panel (`healthy/outOfStock` → `ok/out`, `bankTransfer` → `bank_transfer`,
  `docNumber` → `documentNumber`, `nit` → `taxId`, etc.) y tiene su prueba de
  mapeo. Un producto simple llega con `variantId: null`: el panel usa el id
  del producto como variante y no lo manda de vuelta.
- Lo que el backend todavía no da, el panel lo resuelve del lado del cliente
  (ver §11): recorre páginas para totales de ventas, pedidos de un cliente,
  órdenes y saldos por proveedor, y filtra caja por diferencia y ventas por
  caja.

## 6. Sesión y autenticación

```mermaid
sequenceDiagram
  participant N as Navegador
  participant P as Web (route handler /panel/api/session)
  participant A as API
  N->>P: POST /panel/api/session {email, password, installationId}
  P->>A: POST /v1/auth/login {email, password, device{platform: web}}
  A-->>P: accessToken, refreshToken, user, memberships
  P-->>N: Set-Cookie refresh (HttpOnly, Secure) + accessToken en el cuerpo
  N->>A: Llamadas con Bearer accessToken (CORS)
  N->>P: POST /panel/api/session/refresh (al vencer o al recargar la página)
  P->>A: POST /v1/auth/refresh
  A-->>P: nuevo par
  P-->>N: nueva cookie + nuevo accessToken
```

- **El refresh token nunca es accesible desde JavaScript**: vive en una cookie
  `HttpOnly`, `Secure`, `SameSite=Strict`, con `Path=/panel/api/session`. El
  access token (15 min) vive solo en memoria de las páginas del panel. Las
  páginas de la tienda nunca reciben la cookie.
- Los route handlers de sesión solo aceptan `POST` y verifican `Origin` y
  `Sec-Fetch-Site`, así otro sitio no puede pedir un token (CSRF). Contra un
  script que corriera en una página de tienda no hay barrera técnica: es el
  mismo origen y pasa esas verificaciones. Por eso existen PAN-S1 a PAN-S3.
- El navegador llama a la API directamente (subidas de fotos y socket incluidos);
  solo el login, la renovación, el cierre y el cambio de contraseña pasan por
  la web.
- **Varias pestañas:** la renovación usa la Web Locks API
  (`navigator.locks`) para que una sola pestaña renueve y comparte el token
  nuevo con `BroadcastChannel`. Sin esto, dos pestañas usarían el mismo refresh
  y el backend revocaría toda la sesión (`refreshTokenReused`, AUT-R3). Se pide
  además al backend una ventana de gracia corta (pedido BN3).
- `proxy.ts` solo actúa en `/panel/*` y solo redirige a `/panel/ingresar` si no
  hay sesión. Como la cookie del refresh no viaja fuera de `/panel/api/session`,
  mira una cookie indicadora sin datos (`panel_signed_in=1`, `Path=/panel`,
  `SameSite=Lax`) que se pone y se borra junto con la sesión. Es solo un
  chequeo optimista: los permisos reales los decide la API.
- Desarrollo: las cuentas del seeder de demo del backend (`npm run seed:demo`):
  `duena@`, `encargado@`, `cajero@` y `almacen@illimani.test`, contraseña
  `Demo1234`. Con datos simulados, el panel muestra un botón por cada una.
- Contraseña olvidada: no hay recuperación por correo; el dueño le asigna una
  temporal a su equipo (Equipo → Restablecer contraseña) y el superadmin al
  dueño. Con una temporal, `user.mustChangePassword` llega en `true` y el panel
  muestra "Crea tu contraseña" en lugar de cualquier página hasta que se
  cambie (2026-12-16).
- Cambiar la contraseña (la pantalla obligatoria y Mi cuenta → Contraseña):
  `POST /panel/api/session/password/` con el access token llama a
  `PUT /v1/me/password`. El backend cierra todas las sesiones de la persona y
  devuelve una nueva, así que la ruta reemplaza la cookie del refresh igual
  que el login. Las reglas (8 caracteres, letras y números) se validan antes
  en `session/domain/password.ts`, con los mismos códigos de error.
- El superadmin usa el mismo flujo en su propio dominio, con su propia cookie, y
  además `GET /v1/admin/me`.

## 7. Tienda y panel en el mismo origen: reglas

Estas reglas son la condición de la decisión de §2. Romper una de ellas obliga
a mover el panel a un subdominio primero.

- **PAN-S1** Las páginas de la tienda nunca muestran HTML escrito por un negocio
  (`dangerouslySetInnerHTML`): descripciones y textos son texto plano que React
  escapa. Hoy la web no usa HTML crudo en ninguna parte.
- **PAN-S2** Sin scripts de terceros en las tiendas (pixel, analytics, chat).
  Si un negocio pide medir campañas, se hace desde el servidor (por ejemplo la
  Conversions API de Meta), no con un script en la página.
- **PAN-S3** Content Security Policy en toda la web. En `/panel`, estricta:
  solo scripts con el nonce de cada petición (`src/proxy.ts`), `connect-src`
  limitado a la API, `frame-src 'none'`, `frame-ancestors 'none'`. En la tienda las
  páginas son estáticas y un nonce necesita generar la página en cada visita,
  así que su política (`next.config.ts`) permite scripts propios en línea pero
  ningún script de otro origen.
- **PAN-S4** Sesión protegida como dice §6: cookie `HttpOnly` en
  `/panel/api/session` (ningún script la lee) y verificación de `Origin` y
  `Sec-Fetch-Site` contra otros sitios.
- **PAN-S5** El código del panel vive en `src/app/panel` y `src/panel`; una regla
  de ESLint (`no-restricted-imports`) impide que la tienda lo importe. Las
  librerías y los providers del panel se cargan solo en `panel/layout.tsx`. El
  tamaño de las páginas de la tienda se revisa en el build de cada PR.
- **PAN-S6** `/panel` lleva `noindex` y está bloqueado en `robots.txt`.
- **PAN-S7** Slugs reservados para negocios: `panel`, `admin`, `api`,
  `ingresar`, `cuenta`, `ayuda`, `soporte`, `tienda`, `tiendas`, `_next` y las
  rutas propias de la web (pedido BN11).

## 8. Contexto y permisos (panel del negocio)

- El negocio va en la URL (`/panel/<slug>/…`); el panel busca su id en las
  membresías y lo envía como `x-business-id`.
- La sucursal activa se guarda por negocio (zustand con persistencia) y se
  envía como `x-branch-id`.
- `can('sale.cancel')` y `<Can permission="…">` leen los permisos de la
  membresía; el dueño puede todo (ROL-R3); los permisos de sucursal se
  comprueban contra la sucursal activa (ROL-R2). El menú declara el permiso de
  cada entrada.
- Una respuesta `permissionDenied`, `notAMember` o `businessSuspended` lleva a la
  pantalla correspondiente; `branchForbidden` vuelve a pedir la sucursal.

## 9. Calidad, CI y publicación

- Mismas reglas que la app: textos en `messages/es.json`, pruebas de las
  reglas puras, ningún botón muerto, estados vacíos, de carga y de error.
- Pruebas: Vitest para dominio, mapeos de la API, permisos y la renovación de
  sesión; Playwright con datos simulados para un recorrido por panel (entrar,
  crear un producto, verlo en la lista; suspender un negocio en el superadmin).
- CI: `web.yml` ya cubre la tienda y el panel (lint, tipos, pruebas y build);
  se agrega `superadmin.yml` igual, que corre si cambia `apps/superadmin/**` o
  `packages/**`.
- Desarrollo: `pnpm dev` levanta la tienda y el panel (`/panel`) en
  `localhost:3000`; con el backend prendido en el 3000, `PORT=3001 pnpm dev`
  (Next no cambia de puerto solo: en Windows ambos toman el 3000, uno en IPv4
  y otro en IPv6). `pnpm dev:superadmin` en `localhost:3002`.
- Publicación:
  - **Web (tienda + panel):** el sitio actual de Netlify pasa al **runtime de
    Next** en P0 (se quita `output: 'export'` de `next.config.ts`; el deploy deja
    de subir `out/`). Las páginas de la tienda siguen generándose en el build
    mientras el catálogo sea simulado.
  - **Superadmin:** un sitio de Netlify propio con runtime de Next, en
    `admin.<dominio>`.
  - Variables: `NEXT_PUBLIC_API_URL`, `CUMAVI_API_URL`,
    `NEXT_PUBLIC_DATA_SOURCE`, `NEXT_PUBLIC_MOCK_MODULES`, `NEXT_PUBLIC_SITE_URL`
    (y en el superadmin, `NEXT_PUBLIC_WEB_URL` para abrir la tienda o el panel de
    un negocio).

## 10. Roadmap de los paneles

N = panel del negocio, A = panel de plataforma. Tamaños como en el
[roadmap del backend](../backend-roadmap.md) (S ≈ 2–3 días, M ≈ 1 semana,
L ≈ 2 semanas, una persona).

| Fase | Contenido | Backend que necesita | Tamaño | Estado |
|---|---|---|---|---|
| P0 | Fundación: `packages/ui` (mudar los primitivos de la web y agregar los nuevos), `packages/api-client`; en la web, grupo `(tienda)`, `/panel` con su shell, quitar la exportación estática y pasar Netlify al runtime de Next, reglas de §7; `apps/superadmin` con su shell; login (dev y Firebase), sesión con cookie, permisos, interruptor mock/api, CI | B1 ✔ | L | **Hecho** (2026-10-14) |
| A1 | Superadmin básico: inicio, negocios (lista, detalle, suspender, reactivar), usuarios | B1 ✔ + BP1 | M | **Hecho** (2026-10-14, datos simulados) |
| N1 | Elegir negocio, perfil y ajustes, sucursales, cajas y horarios, roles en lectura; `/<slug>/admin` y "Ver mi tienda" | B1 ✔ | M | **Hecho** (2026-10-14, datos simulados) |
| N2 | Categorías, productos con variantes y fotos, precios por sucursal, cambios masivos, etiquetas | B2 | L | **Hecho** (2026-10-16, datos simulados) |
| N3 | Stock por sucursal, ingresos, ajustes, movimientos, transferencias | B3 | M | **Hecho** (2026-10-16, datos simulados) |
| N4 | Métodos de pago; cajas abiertas e historial de cierres | B4 | M | **Hecho** (2026-10-16, datos simulados) |
| N5 | Ventas (historial, detalle, comprobante, anular) e Inicio | B5 | M | **Hecho** (2026-10-17, datos simulados) |
| N6 | Clientes | B6 | S | **Hecho** (2026-10-17, datos simulados) |
| N7 | Tienda en línea y tablero de pedidos en tiempo real | B7 | M | **Hecho** (2026-10-17, datos simulados) |
| N8 | Equipo (invitar, editar, suspender), roles con matriz de permisos, auditoría | B8 + BN6 | M | **Hecho** (2026-10-17, datos simulados) |
| N9 | Proveedores, órdenes de compra, recepción, pagos, cuentas por pagar | B9 | L | **Hecho** (2026-10-17, datos simulados) |
| N10 | Reportes con exportación, conteos de inventario, stock mínimo y reposición | B10 | L | **Hecho** (2026-10-17, datos simulados) |
| A2 | Métricas, detalle de usuario, equipo de Cumavi, auditoría | BP2–BP5 | M | **Hecho** (2026-10-17, datos simulados) |
| A3 | Registro asistido y notas internas | BP6–BP7 | M | **Hecho** (2026-10-17, datos simulados) |
| A4 + N11 | Planes, suscripciones y cobros (superadmin) y "Plan y suscripción" (negocio) | B11 + BP8, BN10, BN30 | L | **Hecho** (2026-10-28, datos simulados) |

Desde el 2026-12-17 el panel del negocio (N1 a N10) está conectado a la API
y probado contra el backend local; N11 espera las suscripciones del backend
(§5). En el superadmin, el ingreso y Negocios (A1) están conectados desde el
2026-12-17; usuarios, métricas, equipo, auditoría, registro asistido, notas y
suscripciones esperan los endpoints de plataforma (§5, §11).

Orden sugerido: **P0 → A1 → N1** (se conectan a la API real desde el primer
día) y después N2 en adelante con datos simulados, adelantándose al backend,
conectando cada sección cuando su fase B está lista. A2 y A3 se intercalan
cuando el backend agrega los endpoints de plataforma.

### P0 tal como se construyó (2026-10-14)

- **`packages/ui`**: Button (tamaño `sm`, variante `danger`, `loading`), Chip,
  Dialog, EmptyState, QuantityStepper (textos por props), StatusPill, Input,
  Field, Card, CardHeader, StatCard, Skeleton, Spinner, Avatar, DropdownMenu,
  Sheet, PageHeader y AppShell; `cn` y `formatMoney` (`@cumavi-pos/ui/money`).
  El resto de §4 (DataTable, DateRangePicker, Combobox, gráficos…) llega con la
  primera pantalla que lo usa. El tema de Tailwind pasó a
  `@cumavi-pos/design-tokens/theme.css` (con dorado y violeta de la app).
- **`packages/api-client`**: `createApiClient`, `withContext` (cliente fijo a un
  negocio y sucursal), `ApiError`, `uuidv7`, `createRenewalCoordinator` y, en
  `/server`, `createSessionHandlers`. `pnpm --filter @cumavi-pos/api-client
  generate:types` genera tipos desde `CUMAVI_API_DOCS_URL`. Los tipos de
  `session-types.ts` están escritos a mano desde los documentos: se reemplazan
  cuando el backend publique Swagger.
- **Panel del negocio** (`apps/web/src/panel`, `src/app/panel`): ingreso,
  elegir negocio, Inicio, Mi cuenta, pantallas "sin acceso" y "suspendido",
  selector de sucursal, menú según permisos (`shell/navigation.ts`: cada sección
  declara permisos y fase; `ready: false` la oculta hasta construirla).
  Cuentas de demostración, una por plantilla de rol, con los celulares del
  seeder del backend (76543210–76543213); el dueño tiene un segundo negocio
  suspendido.
- **Superadmin** (`apps/superadmin`): ingreso (Google, celular de prueba o
  cuentas de demostración 70000001 y 70000002), Inicio y menú según permisos de
  plataforma. Exige `GET /v1/admin/me` (BP1) con la API real. (Desde el
  2026-12-17 entra con correo y contraseña y no necesita BP1; ver §5.)
- La web mantiene `trailingSlash: true` (los links de WhatsApp ya compartidos lo
  usan): las rutas del panel terminan en `/`.
- La sesión ya se probó contra el backend (correo y contraseña, renovación al
  recargar y cierre). Pendiente: el despliegue en Netlify con runtime de Next.

### A1 tal como se construyó (2026-10-14)

- Superadmin: `/negocios` (búsqueda, filtro por estado y página en la URL,
  tabla en escritorio y tarjetas en celular), `/negocios/[id]` (datos, dueño
  con WhatsApp, cifras agregadas, sucursales, suspender con motivo y
  reactivar), `/usuarios` (búsqueda, filtro, desactivar con motivo y
  reactivar) e Inicio con los totales por estado.
- Datos simulados: 13 negocios y 10 cuentas, coherentes con las cuentas de
  demostración del panel del negocio. Los contratos HTTP están en
  [panel-plataforma.md](panel-plataforma.md) §7.1; falta probarlos contra el
  backend (con `NEXT_PUBLIC_DATA_SOURCE=api` y, si hace falta,
  `NEXT_PUBLIC_MOCK_MODULES=users`).
- Nuevos componentes en `packages/ui`: Table, Pagination, SearchField y
  Textarea. Los rubros y departamentos de la API viven en
  `@cumavi-pos/api-client` (`BUSINESS_TYPES`, `DEPARTMENTS`); `hardware` y
  `pets` todavía no existen en el enum de la app móvil.
- El gráfico de registros por semana espera BP3 (A2).

### N1 tal como se construyó (2026-10-14)

- Configuración en `/panel/<slug>/configuracion/`, con pestañas según el rol:
  **Negocio** (logo y perfil, `business.update`), **Ajustes**
  (`business.settings`), **Sucursales y cajas** (`branch.manage` o
  `cash_register.manage` en alguna de sus sucursales) y **Roles y permisos**
  (matriz de solo lectura, `member.view`). `/configuracion` abre la primera
  pestaña permitida.
- Sucursales: crear (código automático `C<n>` y "Caja 1"), editar, marcar
  principal, activar o desactivar con confirmación, opciones de tienda en
  línea, horario por día con varios tramos y cajas (agregar, renombrar,
  activar o desactivar). Las reglas SUC-R1 a SUC-R5 y CJA-R1/CJA-R2 se validan
  en el formulario y en los datos simulados, con los mismos códigos de error
  que el backend.
- El selector de sucursal ahora lee la lista viva de sucursales (una sucursal
  nueva o desactivada se refleja sin volver a entrar).
- Cambiar el link del negocio mueve el panel a `/panel/<nuevo-slug>/…`; los
  links viejos siguen funcionando durante la sesión. Con datos simulados,
  recargar la página vuelve al slug original (la API real no tiene este
  límite).
- Contratos de B1 que usa el panel: [panel-negocio.md](panel-negocio.md) §7.1.
- Nuevos componentes en `packages/ui`: Select, Switch y ConfirmDialog.

### N2 tal como se construyó (2026-10-16)

- **Productos** en `/panel/<slug>/productos/`: búsqueda (nombre, categoría,
  valor de variante, SKU o código, sin importar tildes), filtros por
  categoría, tienda en línea, nivel de stock y archivados, todo en la URL. El
  precio y el stock son los de la sucursal activa; el costo solo se ve con
  `product.view_cost`. Selección con cambios masivos (categoría, mostrar u
  ocultar en línea, archivar o restaurar) y **Exportar CSV** (separador `;`,
  BOM y coma decimal para Excel en español; celdas que parecen fórmulas se
  neutralizan).
- **Formulario** (`/productos/nuevo/` y `/productos/<id>/`): datos, precio y
  costo con margen y aviso de costo mayor al precio, SKU con "Sugerir",
  código de barras, opciones y valores como chips (Enter o coma para agregar,
  clic para renombrar sin perder la variante, PRO-R4), tabla de variantes
  (precio, costo, SKU, código, foto, activa, stock) con "Generar SKUs vacíos",
  fotos (hasta 10, ordenar y quitar; la primera es la principal) y stock
  inicial por sucursal al crear (solo en sucursales donde el miembro recibe o
  ajusta stock). Al editar, el stock es de solo lectura y se avisa si se
  quitan variantes con stock (PRO-R5, PRO-R6). Sin permiso de edición el
  formulario queda en lectura. El código que el backend rechaza por
  `productCodeTaken` se marca en su campo.
- **Precios por sucursal** en el detalle del producto, para producto y
  variantes en las sucursales con `product.branch_price`; el texto de ayuda de
  cada celda muestra el precio que se cobraría sin él (PRO-R9).
- **Categorías** en `/productos/categorias/`: crear, renombrar, ordenar
  arrastrando o con flechas, archivar y restaurar, con conteo de productos.
- **Etiquetas** en `/productos/etiquetas/?ids=…`: 50 × 30 mm con Code 128
  (`jsbarcode`, solo en el panel), cantidad por variante ("una de cada uno" o
  "una por unidad en stock"), precio opcional e impresión desde el navegador
  (el AppShell se oculta al imprimir).
- Las pestañas de sección pasaron a `panel/shared/section-tabs.tsx` y las usa
  también Configuración. La lista y el filtro en la URL usan
  `panel/shared/use-list-params.ts`.
- Contratos de B2 que usa el panel: [panel-negocio.md](panel-negocio.md) §7.2.
  Importar desde Excel (BN8) sigue abierto.

### N3 tal como se construyó (2026-10-16)

- **Stock** en `/panel/<slug>/inventario/`: una fila por variante (o producto
  simple) con el stock de la sucursal activa y su nivel; con
  `stock.view_all_branches`, "Ver todas las sucursales" muestra una columna
  por sucursal y el total. Búsqueda, categoría y nivel de stock en la URL;
  cada fila lleva a sus movimientos.
- **Ingreso de mercadería** (`/inventario/ingreso/`, `stock.receive`) y
  **Ajuste** (`/inventario/ajuste/`, `stock.adjust`) en la sucursal activa:
  buscador que también recibe un lector de códigos USB (código exacto +
  Enter agrega la línea; escanear otra vez suma una unidad), cantidad, costo
  unitario en el ingreso (con `product.view_cost`), acción agregar, quitar o
  contar con motivo en el ajuste, y la columna "Queda". Reglas INV-R1, INV-R4
  e INV-R5 en el formulario; cada intento lleva su `Idempotency-Key` y un
  `insufficientStock` del servidor marca las líneas con el stock disponible.
- **Movimientos** (`/inventario/movimientos/`, `stock.movements_view`):
  historial de la sucursal con tipo, fechas, producto o variante, "Ver más"
  por cursor, link a la transferencia de origen y exportar CSV. El detalle
  del producto tiene un botón "Movimientos".
- **Transferencias** (`/inventario/transferencias/`): entrantes y salientes,
  aviso de las que esperan recepción, nueva transferencia (borrador o crear y
  enviar), detalle con enviar y cancelar en el origen y recibir con
  cantidades por línea en el destino (el faltante queda en la línea,
  INV-R7). Si el miembro también trabaja en el destino, el detalle ofrece
  cambiar a esa sucursal para recibir.
- Los datos simulados de inventario comparten el stock del catálogo
  simulado (Productos e Inventario siempre coinciden) y traen un historial
  de un mes cuyo último `stockAfter` es el stock de hoy. Por eso
  `NEXT_PUBLIC_MOCK_MODULES` debe simular `catalog` e `inventory` juntos.
- Contratos de B3: [panel-negocio.md](panel-negocio.md) §7.3, con los pedidos
  BN13 (lista de stock por variante) y BN14 (sucursales destino).

### N4 tal como se construyó (2026-10-16)

- **Métodos de pago** en Configuración (`/configuracion/metodos-de-pago/`,
  `payment_method.manage`): lista en el orden del POS (flechas para
  ordenar), activar o desactivar sin dejar el negocio sin un método activo
  (PAG-R2), crear y editar con tipo (el efectivo es único y no se crea),
  datos para el cliente, imagen del QR (JPG, PNG o WebP de 2 MB), ofrecer en
  la tienda y pedir referencia.
- **Caja → Abiertas** (`/caja/`, `cash.view_all_sessions`): las cajas
  abiertas de todas las sucursales donde el miembro vigila la caja,
  agrupadas por sucursal y actualizadas cada 30 segundos: quién abrió y
  cuándo, monto inicial, ventas por método, entradas, salidas y el efectivo
  esperado solo con `cash.view_expected`.
- **Caja → Historial** (`/caja/historial/`): cierres de la sucursal activa con
  esperado, contado y diferencia (cuadra, faltante o sobrante; hasta Bs 10 en
  amarillo, más en rojo), filtros por caja, fechas y "solo con diferencia",
  totales y "Ver más".
- **Detalle de sesión** (`/caja/sesiones/<id>/`): resumen en vivo o el
  congelado al cerrar, la fórmula del esperado (CAJ-R4) con los montos,
  ventas y devoluciones por método y las entradas y salidas con su
  comprobante.
- El panel solo mira la caja: abrir, registrar entradas o salidas y cerrar se
  hacen en el POS.
- Datos simulados: tres semanas de cierres por caja (la mayoría cuadran,
  algunos con faltante) y las dos cajas abiertas hoy que también muestra
  Configuración → Sucursales. Métodos de pago y caja se simulan juntos (módulo
  `cash`).
- Contratos de B4: [panel-negocio.md](panel-negocio.md) §7.4, con el pedido
  BN15.

### N5 tal como se construyó (2026-10-17)

- **Ventas** (`/ventas/`, `sale.view_own` o `sale.view_all`): historial de la
  sucursal activa con periodo rápido (hoy, 7 días, 30 días, todo) o fechas,
  número, método de pago, estado y caja; totales del filtro (vendido,
  devuelto, neto), "Ver más" y exportar CSV. Con solo `sale.view_own` se ven
  las ventas propias.
- **Detalle** (`/ventas/<id>/`): líneas con su parte del descuento (VEN-R3) y
  lo devuelto, pagos con cambio y referencia, cliente, caja, pedido de
  origen, devoluciones y link a la sesión de caja.
- **Anular** (`sale.cancel`): pide motivo y respeta VEN-R8 antes de
  preguntar (anulada, con devoluciones o con la caja cerrada); la anulación
  actualiza el historial y el resumen de la caja abierta.
- **Comprobante** (`/ventas/<id>/comprobante/`): ticket de 80 mm o A4 listo
  para imprimir desde el navegador y "Enviar por WhatsApp" con el detalle
  en texto (al celular del cliente si la venta lo tiene).
- **Devoluciones** (`/ventas/devoluciones/`, `sale.view_all`): lista con
  productos, motivo, reembolso y venta de origen. Devolver se hace en el POS.
- **Inicio**: ventas netas, cantidad y ticket promedio de hoy, 7 días o el
  mes con la comparación con el periodo anterior; cajas abiertas; stock bajo
  y agotado; últimas ventas. Cada bloque aparece según los permisos.
- Datos simulados: las ventas se generan dentro de las sesiones de caja
  simuladas, con los productos del catálogo y los métodos de pago del
  negocio, y la caja calcula su resumen con esas mismas ventas, así que Caja,
  Ventas e Inicio cuadran. En datos simulados una anulación no mueve el
  stock. Métodos de pago, caja y ventas se simulan juntos (módulo `cash`).
- Contratos de B5: [panel-negocio.md](panel-negocio.md) §7.5, con los pedidos
  BN16 y BN17.

### N6 tal como se construyó (2026-10-17)

- **Clientes** (`/clientes/`, `customer.view`): lista del negocio con
  búsqueda (nombre, celular, CI o NIT, email), orden (compraron hace poco,
  los que más compran, nombre), compras, total gastado y última compra
  (CLI-R4), WhatsApp desde la lista y exportar CSV.
- **Nuevo y editar** (`customer.manage`): nombre, celular boliviano único
  (CLI-R1, se guarda en 8 dígitos), email, CI o NIT, razón social,
  dirección y nota. El alta lleva el id del cliente, así que reintentar no
  lo duplica; la edición manda solo lo que cambió.
- **Detalle** (`/clientes/<id>/`): datos, totales con ticket promedio,
  compras en todas las sucursales (con `sale.view_all`; las de la sucursal
  activa abren su venta), WhatsApp con saludo y borrar (lógico, CLI-R3: sus
  ventas conservan el nombre).
- El detalle de una venta lleva al cliente.
- Datos simulados: siete clientes; cinco compran en las ventas simuladas, así
  que sus totales cuadran con Ventas. Clientes se simula junto con `cash`.
- Los pedidos de cada cliente llegan con N7. Contratos de B6:
  [panel-negocio.md](panel-negocio.md) §7.6.

### N7 tal como se construyó (2026-10-17)

- **Pedidos → Tablero** (`/pedidos/`, `order.view`): columnas Nuevos,
  Confirmados y Listos de la sucursal activa, con tiempo de espera (en
  amarillo después de 15 minutos), cliente, recojo o envío, productos,
  método de pago y total. "Confirmar" y "Marcar listo" desde la tarjeta
  (`order.manage`); los listos muestran "Listo para cobrar en el POS"
  (ECO-R9, D18).
- **Avisos**: cada pedido nuevo que aparece muestra un aviso y suena (se
  puede silenciar; se recuerda en ese navegador) y, si la persona lo
  permite, una notificación del navegador con la pestaña en segundo plano.
  Mientras no esté el socket de B7, el tablero se actualiza cada 15
  segundos. Con datos simulados hay un botón "Simular pedido".
- **Detalle** (`/pedidos/<id>/`): productos, total y costo de envío, cliente
  (link a su ficha), recojo o dirección, método de pago, historial de
  estados, venta en la que se cobró; confirmar (un envío pide el costo de
  envío), marcar listo, cancelar con motivo, editar cantidades o quitar
  productos mientras está nuevo o confirmado (ECO-R10, queda en el
  historial), WhatsApp al cliente con un mensaje según el estado e imprimir.
- **Pedidos → Historial** (`/pedidos/historial/`): todos los pedidos con
  filtro por estado y la venta de los entregados.
- **Tienda en línea** (`/tienda-en-linea/`, `store.settings`): activar,
  portada, frase, WhatsApp y nota de envío, sucursal que despacha, pedidos
  fuera de horario y productos agotados; vende en línea, recojo y envíos
  por sucursal (`branch.manage`); avisos de lo que impide vender; link para
  copiar, QR y **póster** imprimible A4 o A5 ("Escanea y pide",
  `qrcode-generator`, solo en el panel).
- La ficha del cliente muestra sus pedidos en línea.
- Datos simulados: los pedidos entregados son las ventas simuladas de los
  clientes que llegaron por la tienda (cada pedido apunta a su venta y la
  venta al pedido); el tablero tiene pedidos de hoy en las dos sucursales.
  Pedidos y tienda en línea forman el módulo `orders`.
- La tienda pública (`/<slug>`) sigue con su catálogo de ejemplo y el pedido
  por WhatsApp: conectarla a `/v1/public/*` es trabajo de la web cuando B7
  esté listo (ecommerce.md §13).
- Contratos de B7: [panel-negocio.md](panel-negocio.md) §7.7, con los
  pedidos BN18 a BN20.

### N8 tal como se construyó (2026-10-17)

- **Configuración → Equipo** (`/configuracion/equipo/`, `member.view`):
  miembros con rol, sucursales, celular y estado; el dueño y la persona que
  usa el panel no se pueden cambiar desde aquí (USR-R2). Con
  `member.update`: cambiar rol y sucursales (todas o al menos una, USR-R4),
  suspender y reactivar; con `member.remove`, quitar del equipo.
- **Agregar persona** (`member.invite`): nombre, correo, rol y sucursales.
  El backend (`POST /v1/members`) crea la cuenta con una contraseña temporal
  que el panel muestra una sola vez para compartirla; si el correo ya tenía
  cuenta, entra con la suya. Con `member.update`, "Restablecer contraseña"
  (`POST /v1/members/:id/reset-password`) da una temporal nueva. *(2026-12-16:
  reemplaza a las invitaciones por celular del diseño original, que el
  backend no implementó.)*
- **Roles** pasa a ser editable con `role.manage`: nuevo rol (vacío o
  copiando otro), editar nombre, descripción y permisos por módulo (con
  marcar todo el módulo, alcance y sensibles), borrar con ROL-R4 y ROL-R5.
  La matriz de comparación sigue debajo.
- **Configuración → Auditoría** (`/configuracion/auditoria/`): las acciones
  sensibles en frases ("Carla Mamani anuló la venta #0019"), con monto,
  unidades, cambio de rol o motivo, link al registro, filtro por tipo y
  fechas. Usa el permiso nuevo `audit.view` (pedido BN6), que ya está en el
  catálogo del panel y en la plantilla Administrador.
- Datos simulados: el equipo son las cuentas de demostración (con su correo)
  más un cajero suspendido. La auditoría se arma con las
  otras demos (anulaciones, devoluciones, ajustes de stock, cierres con
  diferencia) más los cambios hechos en Equipo y Roles. Cambiar el rol de una
  cuenta de demostración no cambia lo que puede hacer al entrar (las sesiones
  simuladas son fijas). Equipo y auditoría forman el módulo `team`.
- Contratos de B8: [panel-negocio.md](panel-negocio.md) §7.8.

### N9 tal como se construyó (2026-10-17)

- **Compras** pasa al menú (`/compras/`, `purchase.view`) con tres pestañas y
  "Nueva orden" (`purchase.create`).
- **Órdenes de compra**: lista de todas las sucursales con búsqueda (número
  o proveedor), filtros por estado, pago, proveedor, sucursal y fechas,
  unidades recibidas, saldo y vencimiento (en rojo si venció).
- **Formulario** (`/compras/nueva/`, `/compras/<id>/editar/`): proveedor (o
  crear uno sin salir), sucursal de destino, fecha de entrega y vencimiento
  del pago, productos con el buscador del inventario (lector USB), cantidad,
  costo (sugiere el último), descuento por línea, descuento global e
  impuesto, totales en vivo (COM-R2). "Guardar borrador" o "Guardar y
  confirmar" (`purchase.confirm`). Solo se editan borradores (COM-R1).
- **Detalle** (`/compras/<id>/`): estado y estado de pago, líneas con pedido,
  recibido y pendiente, totales, pagos y recepciones.
  - **Recibir** en la sucursal de destino (`purchase.receive` ahí; si no,
    ofrece cambiar de sucursal): cantidad por línea hasta lo pendiente
    (COM-R3); suma stock con movimientos `purchase` que apuntan a la orden y
    actualiza el costo según el modo del negocio (COM-R4, COM-R5).
  - **Registrar pago** (`purchase.pay`): método, monto hasta el saldo,
    referencia (obligatoria si el método la pide) y, con efectivo, "sale de
    una caja abierta" (COM-R8, sesiones de las sucursales con
    `cash.movement`): crea la salida `supplier_payment` en esa caja.
  - **Cancelar** o, si ya llegó algo, **cerrar con pendientes** con motivo
    (COM-R6); el total pasa a ser lo recibido y se bloquea si lo pagado lo
    supera (pedido BN23).
  - Enviar por WhatsApp al proveedor (texto con productos, total, lugar y
    fecha) y **Documento** (`/compras/<id>/documento/`) para imprimir en A4.
- **Proveedores** (`/compras/proveedores/`): búsqueda, contacto con
  WhatsApp si es celular, órdenes y saldo de cada uno, crear, editar,
  desactivar y reactivar (`supplier.manage`, COM-R9); "Nueva orden" desde
  cada proveedor.
- **Por pagar** (`/compras/por-pagar/`): total, vencido y lo que vence en 7
  días; una tarjeta por proveedor con sus órdenes ordenadas por vencimiento.
- **Inicio** muestra "Por pagar" (vencidas y las que vencen en 7 días), los
  movimientos de Inventario enlazan a su orden y la Auditoría agrega el grupo
  Compras (confirmaciones, cancelaciones, cierres y pagos, compras.md §11).
- Datos simulados: cuatro proveedores (uno inactivo) y seis órdenes en todos
  los estados. Las tres recibidas salen de los movimientos `purchase` del
  historial de inventario, así stock y compras coinciden; hay una vencida, una
  que vence esta semana y una confirmada por recibir en Sopocachi. Compras
  forma el módulo `purchases`; simúlalo junto con `inventory` y `cash`.
- Contratos de B9: [panel-negocio.md](panel-negocio.md) §7.9.

### N10 tal como se construyó (2026-10-17)

- **Reportes** pasa al menú (`/reportes/`) con seis pestañas según el permiso.
  Filtros comunes en la URL (se mantienen al cambiar de pestaña): periodo
  (hoy, 7 días, 30 días, este mes, mes pasado o fechas), sucursal y
  agrupación (día, semana desde el lunes, mes). Cada reporte se exporta a
  Excel (una hoja por tabla) o CSV (`;`, BOM y coma decimal, como el resto
  del panel); el .xlsx lo arma el propio panel, sin librería.
  - **Ventas** (`report.sales`): netas, cantidad, ticket promedio,
    devoluciones y anuladas aparte (REP-R2); barras por periodo (Recharts con
    los colores de los tokens), por método de pago (cobrado menos devuelto),
    por sucursal, vendedor y categoría.
  - **Productos** (`report.sales`): variantes más vendidas por unidades,
    dinero o margen, con % de las ventas; el margen solo con
    `report.financial`.
  - **Margen** (`report.financial`, REP-R3): ventas con costo, costo, margen
    y % por periodo y categoría; lo vendido sin costo cargado queda aparte.
  - **Cajas** (`report.sales`): cierres, faltantes y sobrantes por cajero y
    por caja, y la lista de cierres con diferencia enlazada a cada sesión.
  - **Inventario** (`report.financial`): valor del stock de hoy al costo y al
    precio, por sucursal y categoría.
  - **Por pagar** (`report.financial`): antigüedad de saldos por proveedor
    (al día, 1–30, 31–60 y más de 60 días vencido).
- **Inventario → Reposición** (`/inventario/reposicion/`, `stock.adjust` o
  `purchase.create`): lo que está en su mínimo o debajo, mínimo editable por
  variante y sucursal (vacío vuelve al umbral del negocio), cantidad sugerida
  (llegar al doble del mínimo) y, con lo elegido, "Crear orden de compra"
  (abre el formulario de N9 con las líneas) o "Enviar por WhatsApp" al
  proveedor. El mínimo propio reemplaza al umbral en el nivel de stock de
  Inventario, Inicio y Reposición.
- **Inventario → Conteos** (`/inventario/conteos/`, `stock.count`): documento
  CI-0001 de una categoría o de todo el catálogo, uno en curso por sucursal.
  Contar escribiendo o escaneando (cada lectura suma uno), conteo a ciegas,
  filtros sin contar y con diferencia, guardar avance, hoja A4 para contar en
  papel y "Revisar y aplicar" (`stock.count_apply`) con las diferencias y su
  valor al costo. Aplicar crea ajustes con motivo `count` que enlazan al
  conteo (reglas INV-R10 a INV-R13 propuestas en
  [inventario](../modulos/inventario.md)).
- **Ingreso de mercadería** suma un selector de proveedor (`supplierId` del
  lote, ya previsto en B3); el movimiento muestra el proveedor.
- **Inicio** agrega "Este mes" (por método de pago y margen bruto con
  `report.financial`); "Stock bajo" lleva a Reposición.
- Arreglo: el historial simulado de inventario armaba la hora de los eventos
  de hoy con la fecha UTC y, después de las 20:00 en Bolivia, quedaban en el
  futuro; ahora usa la hora de Bolivia.
- Datos simulados: los reportes se calculan con las reglas sobre las otras
  demos (ventas, cajas, stock, compras), así coinciden con cada sección; las
  ventas simuladas guardan el costo de cada línea. Hay cinco mínimos propios,
  un conteo aplicado esta mañana en Sopocachi (su ajuste está en el
  historial) y uno a medias en Miraflores. Reportes forma el módulo
  `reports`; conteos y mínimos van con `inventory`.
- Contratos de B10: [panel-negocio.md](panel-negocio.md) §7.10.

### A2 tal como se construyó (2026-10-17)

- **Inicio** (`platform.metrics.view`, BP3): negocios nuevos por semana (8,
  12 o 26 semanas), actividad (vendieron en 7 y 30 días, entraron en 7 días,
  sobre los activos), ventas y pedidos en línea de toda la plataforma en 30
  días, tiendas en línea habilitadas, cuentas, distribución por rubro y por
  departamento y la última actividad. Solo cifras sumadas (PLA-R1). Los
  gráficos son de CSS: el superadmin no carga librería de gráficos.
- **Negocios** suma filtros por rubro, departamento y actividad (vendieron,
  sin ventas o registrados en 30 días), orden (más nuevos, más ventas,
  nombre) y "Exportar CSV" de todo lo filtrado (BP2). El detalle muestra los
  pedidos en línea de 30 días y el historial del equipo sobre ese negocio.
- **Usuarios → detalle** (`/usuarios/<id>`, BP5): contacto, cómo entra
  (SMS, Google), negocios y rol, dispositivos con sesión, sesiones abiertas
  e historial; desactivar o reactivar con motivo y **cerrar sus sesiones**
  (con motivo, `platform.users.manage`).
- **Equipo de CUMAVI** (`/equipo`, `platform.superadmins.manage`): personas
  con su rol, agregar por celular o email de una cuenta existente, cambiar
  rol y quitar, con las reglas TEAM-R1 (nadie cambia su propio acceso) y
  TEAM-R2 (siempre queda un administrador de plataforma). Roles de plantilla
  (Administrador de plataforma, Soporte, Ventas, Finanzas) con su matriz de
  permisos en lectura; editarlos llega con BP10.
- **Auditoría** (`/auditoria`, `platform.audit.view`, BP4): acciones del
  equipo en frases ("Ana Vargas suspendió Calzados Amazonía") con motivo,
  cambio de rol, fecha e IP; filtros por tipo, persona y fechas.
- Datos simulados: suspender o reactivar un negocio, desactivar o reactivar
  una cuenta, cerrar sesiones y los cambios del equipo escriben en la
  auditoría simulada con la persona que entró; métricas, equipo y usuarios
  leen las mismas demos. Cambiar el rol de una cuenta de demostración no
  cambia lo que puede hacer al entrar. Módulos `metrics`, `team` y `audit`.
- Contratos: [panel-plataforma.md](panel-plataforma.md) §7.2.

### A3 tal como se construyó (2026-10-17)

- **Registrar negocio** (`/negocios/nuevo`, `platform.businesses.create`):
  los datos de los pasos 3 y 4 de la app (nombre, rubro, departamento,
  ciudad, NIT, link de la tienda que sigue al nombre y valida las palabras
  reservadas, categorías sugeridas por rubro más las propias, métodos de
  pago) más el celular y el nombre del dueño y una nota interna opcional.
  Al registrar, una pantalla final ofrece "Enviar invitación por WhatsApp"
  con el texto listo (link del panel y fecha de vencimiento).
- El negocio queda activo y **sin dueño** hasta que esa persona entra con el
  celular y acepta (regla ADM-R5 propuesta). La lista marca "Invitación
  pendiente" y el detalle muestra la invitación con su vencimiento (7 días),
  "Enviar invitación" y "Renovar invitación".
- **Notas internas** en el detalle de cada negocio (`platform.businesses.manage`
  para escribir): seguimiento del equipo, la más nueva primero; el negocio no
  las ve.
- La auditoría suma `business.created` y `business.owner_invited`.
- Datos simulados: dos negocios traen notas de ejemplo; lo registrado vive
  hasta recargar la página, como el resto de la demo.
- Contratos: [panel-plataforma.md](panel-plataforma.md) §7.3.

### A4 + N11 tal como se construyó (2026-10-28)

- **Modelo de precios** decidido (D28): prueba gratis de 90 días y Bs 100 al
  mes, con un plan "Mensual" sin límites. Reglas SUS-R1 a SUS-R9 en
  [panel-plataforma.md](panel-plataforma.md) §4.4.
- **Superadmin → Suscripciones** (`/suscripciones`, con
  `platform.subscriptions.view`; Soporte la ve sin acciones): resumen (ingreso
  mensual, en prueba y por terminar, cobros vencidos, cobrado este mes, pagos
  por revisar), que también aparece en Inicio, y la lista con filtros por
  estado, "Pago informado" y "Prueba por terminar".
- **Detalle** (`/suscripciones/[id]`): plan, fechas (prueba, pagado hasta,
  solo lectura desde), próximo cobro con recordatorio por WhatsApp y anular,
  el pago informado por el negocio para confirmar o rechazar, cobros y
  auditoría. Con `platform.subscriptions.manage`: registrar pago (1 a 12
  meses, método, fecha, referencia), extender la prueba, meses de cortesía,
  cambiar de plan (si hay otro), cancelar y reanudar.
- **Cobros** (`/suscripciones/cobros`): todos los cobros con filtros (por
  cobrar, vencidos, pagados, anulados), el total y exportación CSV.
- **Planes** (`/suscripciones/planes`, cambios con `platform.plans.manage`):
  precio, cada cuánto, días de prueba, por defecto y retirado; y los datos de
  pago de Cumavi (banco, cuenta, titular, WhatsApp, QR) que ve el dueño.
- El detalle de cada negocio muestra su suscripción; la auditoría suma el
  grupo Suscripciones.
- **Panel del negocio → Configuración → Plan y suscripción** (solo el dueño):
  estado con los días de prueba, el plan, el próximo pago y cómo pagar (QR,
  número de cuenta para copiar, WhatsApp a Cumavi), "Ya pagué: informar pago"
  con referencia o foto, el estado de lo informado y los cobros. Arriba de
  todas las páginas hay un aviso: para el dueño cuando a la prueba le quedan
  7 días o menos, con el pago vencido o con la suscripción cancelada por
  terminar; para todos cuando el negocio está en solo lectura.
- **Datos simulados:** cinco negocios piloto (registrados hace 3 a 5 meses)
  muestran una suscripción pagada, una por vencer con pago informado, una con
  pago vencido, una expirada y una prueba por terminar; Ferretería El Tornillo
  pagó 6 meses por adelantado y Salteñería Don Pepe está cancelada. En el
  panel, la prueba de Illimani Store termina en 6 días con su primer cobro
  emitido. Los dos demos no comparten datos: un pago informado en el panel
  llega al superadmin recién con el backend.
- **Arreglo general:** los menús desplegables de `packages/ui` ya no son
  modales; un diálogo abierto desde un menú dejaba la página sin clics al
  cerrarse.
- **Pendiente:** el modo solo lectura lo aplica el backend (el panel solo
  avisa); la app necesita el mismo aviso; recordatorios automáticos por
  WhatsApp o push; pasarela de pago.
- Contratos: [panel-plataforma.md](panel-plataforma.md) §7.4 y
  [panel-negocio.md](panel-negocio.md) §7.11.

## 11. Pedidos al backend (resumen)

Detalle en [panel-negocio.md](panel-negocio.md) §7 y
[panel-plataforma.md](panel-plataforma.md) §7. Lo más urgente, para P0, A1 y N1:

1. `CORS_ORIGINS` con el dominio de la web y el del superadmin (y
   `localhost:3001`, `localhost:3002`).
2. ~~`/v1/auth/firebase` con `device.platform = web`~~: hecho con `POST /v1/auth/login` (correo y contraseña, `device.platform = web`).
3. Ventana de gracia al reusar un refresh token (BN3).
4. Slugs reservados al registrar o editar un negocio (BN11).
5. `GET /v1/admin/me` (BP1); hasta entonces el superadmin lo rodea (§5).
6. Swagger JSON (`/docs-json`) disponible en desarrollo y staging para generar
   los tipos.

Encontrado al conectar los módulos (2026-12-16). Bugs:

- `GET /v1/products?stockLevel=outOfStock` responde 500 (Postgres 42P18: el
  parámetro no tiene tipo). El panel pide `low,outOfStock` y filtra.
- El `note` de un lote de movimientos de stock no se guarda (sale `null`).

Huecos que el panel rodea del lado del cliente y convendría tener en la API:

| Falta | Hoy el panel |
|---|---|
| `/v1/inventory-counts` (conteos) | Guarda el conteo en curso en el navegador y lo aplica como ajustes `count` (§5); otro navegador no ve un conteo en curso |
| `/v1/reports/*` y exportación en el servidor (BN9) | Calcula los reportes con las listas: hasta 2.000 ventas y cierres por sucursal |
| Plan y suscripción (B11, BN10, BN30) | Muestra "Muy pronto" |
| Totales y resumen de ventas por rango (BN17) | Recorre `/sales` (hasta 2.000) |
| Filtro `customerId` en `/orders` | Recorre hasta 10 páginas |
| Filtro por caja en `/sales` | Filtra la página |
| `sort` en `/customers` | Usa el orden del backend |
| Quitar el QR de un método de pago | Avisa que no se puede |
| Quién creó, recibió o canceló (traspasos y órdenes de compra), quién confirmó una orden | No lo muestra |
| `orderCount` y saldo por proveedor (BN21) | Recorre órdenes y `/payables` |
| Nombre en `member.removed` de la auditoría | Lo toma de otra entrada o dice "una persona" |
| `GET /v1/admin/me` (superadmin, BP1) | Reconoce al superadmin porque `GET /v1/admin/businesses` le responde y le da el rol "Super Administrador" |
| Rubro, ciudad y métricas en las filas de `GET /v1/admin/businesses` (BP2) | Pide el perfil de cada negocio de la página; sin filtros por rubro ni métricas |
| Sucursales, `suspendedAt` y tienda en línea en `GET /v1/admin/businesses/{id}` | Sin sucursales ni fecha de suspensión; la tienda se ve con `/public/stores/{slug}` |
| Usuarios, métricas, equipo, auditoría, registro asistido, notas y suscripciones (BP2–BP8, BP10) | El superadmin muestra "Muy pronto" |

## 12. Decisiones abiertas

| Tema | Propuesta | Cuándo decidir |
|---|---|---|
| Dominio público de la web y del superadmin | `<dominio>` para tiendas y panel, `admin.<dominio>` para el superadmin | Antes de publicar P0 |
| Devoluciones y pagos "desde caja" en el panel | Devoluciones solo en el POS en v1; pagos a proveedores desde una caja abierta, sí (N9, COM-R8) | N5 / N9 |
| Cajeros en el panel | Pueden entrar; ven lo que permite su rol | N1 |
| Importar productos desde Excel | En el panel, con validación previa en el servidor | N2 (con B2) |
| Revisión de registros nuevos | Activos al instante; el equipo acompaña | A3 |
| Modelo de precios y qué pasa al vencer el pago | Decidido el precio (D28: 90 días gratis y Bs 100 al mes); al vencer, solo lectura (SUS-R3, propuesto) | Confirmar con el backend en B11 |
| Entrar al panel con un QR desde la app | Después de la v1 | — |

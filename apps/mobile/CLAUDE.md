# CLAUDE.md — Cumavi POS (`apps/mobile`)

App POS en Flutter para los vendedores de Cumavi Shop (Bolivia): ventas,
caja, inventario por sucursal, transferencias, pedidos en línea, equipo.
Habla con la API de `apps/backend` y conserva datos simulados en memoria
para demos y pruebas.

**Alcance y contratos:** `../../docs` — `roadmap.md` (features F1–F26),
`backend-roadmap.md` (fases B0–B11), `modulos/*.md` (reglas, endpoints,
códigos de error), `arquitectura-backend.md` §5 (códigos nuevos). Antes de
tocar una feature que usa la API, leer su módulo; el backend es la referencia
del contrato (`apps/backend/src/<dominio>/dtos`, mappers).

## Comandos

```bash
fvm install                 # Flutter 3.47.4 (.fvmrc); el SDK queda en .fvm/
fvm flutter pub get         # también genera AppLocalizations (l10n.yaml)
fvm flutter run             # modo mock (datos en memoria)
fvm flutter run --dart-define=CUMAVI_API_URL=http://10.0.2.2:3000   # contra la API (emulador Android)
fvm flutter test            # todas las pruebas
fvm flutter test test/features/sales            # una carpeta
fvm flutter analyze
dart format lib test        # CI falla si hay algo sin formatear
```

CI (`.github/workflows/mobile.yml`): `dart format --set-exit-if-changed`,
`flutter analyze`, `flutter test`.

Push (FCM) solo con `--dart-define=CUMAVI_FIREBASE_API_KEY/_APP_ID/_SENDER_ID/_PROJECT_ID`
(`core/config/firebase_config.dart`); sin ellos el socket y la bandeja
funcionan igual. Firebase es **solo para push**: el login es correo y
contraseña propios del backend, sin terceros.

## Arquitectura

Clean Architecture por feature: `lib/features/<feature>/{data,domain,presentation}`;
las dependencias apuntan al dominio.

- `domain/`: entidades (`Equatable`), contratos de repositorio, casos de uso
  (`UseCase<Output, Input>` con un `call` que devuelve `Result<T>`). Dart
  puro: sin Flutter, sin textos.
- `data/`: `api/` (`Remote*Repository` + `*_api_mappers.dart`) y el mock
  (`datasources/in_memory_*`, `InMemory*Repository`).
- `presentation/`: Cubits (`flutter_bloc`) que solo orquestan casos de uso y
  exponen estado inmutable; pantallas reciben callbacks (`onBack`,
  `onCompleted`) y `app/router/app_router.dart` (go_router) decide la
  navegación.
- `lib/app/`: composición. `di/dependency_injection.dart` (get_it) registra
  todo; `router/` con `session_redirect.dart`; `push_coordinator.dart`.
- `lib/core/`: `network/` (cliente HTTP, sesión, socket), `error/`
  (`Failure`, `FailureCode`, `DataSourceException`), `l10n/`, `theme/`,
  `widgets/` (kit de UI), `utils/` (`Result`, dinero es-BO, fechas,
  `TextNormalizer`).

### Modo de datos: mock o api

`DataMode.fromEnvironment` = `api` si hay `CUMAVI_API_URL`, si no `mock`.
En `dependency_injection.dart` cada repositorio se registra como
`Remote…` o `InMemory…` según el modo. **El modo mock debe seguir
funcionando** (demos y la mayoría de las pruebas de widgets): al cambiar un
contrato, actualizar las dos implementaciones.

### Red (`core/network`)

- `ApiClient` (dio): desenvuelve el envelope `{ok, data}`, manda
  `Authorization`, `x-business-id` y `x-branch-id` desde `ApiSession`,
  refresca el token una vez ante un 401 y convierte todo error en
  `DataSourceException` con el `code` del servidor.
- Escrituras reintentables: id generado en el celular con
  `ApiClient.newId()` (UUID v7) y el mismo valor como `idempotencyKey`.
- `guardApi` (`api_guard.dart`) envuelve cada llamada remota y mapea el código
  a `NotFoundFailure` / `ConflictFailure` / `ValidationFailure` /
  `UnexpectedFailure`. Un código de conflicto nuevo se agrega a `_conflicts`.
- `RealtimeClient`: Socket.IO en `/realtime` (eventos `order.created`,
  `notification.created`…); se suscribe al negocio y la sucursal activos.
- `TokenStore` guarda la sesión en `flutter_secure_storage`; `main.dart` la
  restaura antes de la primera pantalla en modo api.

## Reglas

- **Textos solo en `lib/l10n/app_es.arb`** (`context.l10n.<clave>`), con el
  prefijo de su feature (`salesCheckout…`, `common…` lo compartido). Nunca
  strings visibles en widgets. Después de editar el ARB: `fvm flutter pub get`.
- **Errores:** el dominio no devuelve textos. Un `FailureCode` nuevo lleva el
  **mismo nombre que el `code` del backend** (`common/errors/error-codes.ts`)
  y su mensaje en `core/l10n/failure_messages.dart` (el `switch` es
  exhaustivo: no compila sin él).
- Excepciones solo en la capa de datos; los repositorios devuelven
  `Result<T>`.
- **Permisos:** los aplica el servidor. La app solo oculta acciones con
  `SessionCubit.state.can('recurso.accion')` según `/me/memberships`.
- Precios, totales, prorrateo, número de venta y stock vienen del servidor en
  modo api; la app no recalcula lo que la API devuelve (`priceChanged`,
  `discountAmount`, `lineTotal`, montos de devolución).
- Variantes: ids uuid del servidor; los productos simples tienen una variante
  por defecto que la UI oculta.
- Estilo (`analysis_options.yaml`): `strict-casts/inference/raw-types`,
  imports relativos, comillas simples, comas finales, `prefer_final_locals`,
  `unawaited_futures`; imports/variables sin usar son error.
- Servicios del celular (cámara, impresora Bluetooth, compartir) detrás de
  interfaces: `DeviceServices.native` en Android/iOS, `.demo` en escritorio y
  pruebas.

## Pruebas

- `test/features/**`: casos de uso, cubits (`bloc_test`) y repositorios
  remotos contra respuestas grabadas de la API (`test/helpers/fake_api.dart`,
  `FakeAdapter` de dio).
- `test/screens_render_test.dart`: dibuja cada pantalla a 390×844 con la
  fuente real; un desborde falla la prueba.
- `test/app/`: arranque y redirecciones de sesión.

`README.md` de esta carpeta describe la etapa solo-mock (pantallas, variantes,
servicios del celular); para el estado actual manda este archivo y `docs/`.

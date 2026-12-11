# Cumavi POS

Punto de venta móvil para los vendedores de Cumavi Shop (Bolivia): ventas
con pago dividido, varias cajas, inventario por sucursal, transferencias,
pedidos en línea en tiempo real y equipo. Trabaja contra la API de
`apps/backend` o, sin ella, con datos simulados en memoria (demo y pruebas).

- **Flutter** 3.47.4 (fijado con `fvm`, ver `.fvmrc`)
- **Estado:** `flutter_bloc` (Cubits)
- **Navegación:** `go_router` (`StatefulShellRoute` para las 3 pestañas)
- **Inyección de dependencias:** `get_it`
- **Tipografía:** Outfit, la misma de Cumavi Shop, incluida como asset para
  que la app se vea bien sin conexión
- **Textos:** `flutter gen-l10n` con archivos ARB (`lib/l10n/`)
- **Red:** `dio` (API), `socket_io_client` (tiempo real),
  `flutter_secure_storage` (sesión), `firebase_messaging` (solo push)
- **Dispositivo:** `mobile_scanner` (códigos de barras), `image_picker` + `image_background_remover` (quitar fondo en
  el celular), `print_bluetooth_thermal` + `esc_pos_utils_plus` (impresoras
  térmicas), `pdf`/`printing` (comprobante en PDF e imagen), `share_plus`,
  `url_launcher` (WhatsApp y correo) y `gal` (guardar en la galería)

## Cómo correrlo

```bash
fvm install        # instala 3.47.4 si falta
fvm flutter pub get  # también genera AppLocalizations
fvm flutter run      # modo demo (datos en memoria)
fvm flutter run --dart-define=CUMAVI_API_URL=http://10.0.2.2:3000   # contra la API
fvm flutter test
fvm flutter analyze
```

### Modo demo (sin `CUMAVI_API_URL`)

La app arranca en *Iniciar sesión*. Cualquier correo válido con una contraseña
de 8+ caracteres entra como dueña de Illimani Store, con todos los permisos.
Los datos (productos, ventas, caja, pedidos, equipo, transferencias entre
dos sucursales) viven en memoria; en Pedidos un aviso ofrece *Simular pedido*.
Para probar el cambio rápido de usuario, Carla, Jorge y Lucía tienen el PIN
**2580** (Más → Cambiar usuario).

### Contra la API

Con `--dart-define=CUMAVI_API_URL=...` la app usa el backend (`10.0.2.2` es el
`localhost` de la PC desde el emulador de Android). Levantar la API y el seed
de demo como dice `apps/backend/README.md`; los usuarios de demo
(`duena@`, `encargado@`, `cajero@`, `almacen@illimani.test`, contraseña
`Demo1234`) tienen roles distintos, así se prueba qué ve cada uno. Login y
registro son con correo y contraseña propios (sin Google ni SMS); la
contraseña olvidada la resetea el dueño o el superadmin con una temporal.

Push (FCM) opcional con `--dart-define=CUMAVI_FIREBASE_API_KEY=...`,
`CUMAVI_FIREBASE_APP_ID`, `CUMAVI_FIREBASE_SENDER_ID` y
`CUMAVI_FIREBASE_PROJECT_ID`; sin ellos la bandeja y el socket funcionan
igual.

## Textos y traducciones

Ningún texto de la interfaz está escrito en los widgets: todos viven en
`lib/l10n/app_es.arb` y se usan con `context.l10n.<clave>`
(`import 'core/l10n/l10n.dart'`). Las claves llevan el prefijo de su feature
(`salesCheckout…`, `catalogProductForm…`); `common…` es lo compartido.

- Cambiar un texto: editarlo en `app_es.arb` y correr `fvm flutter pub get`
  (o `fvm flutter gen-l10n`).
- Agregar un idioma: crear `app_<idioma>.arb` con las mismas claves; queda
  disponible en `AppLocalizations.supportedLocales`.
- **Errores:** el dominio no devuelve textos. Cada `Failure` lleva un
  `FailureCode` y `failure.localizedMessage(l10n)` lo traduce
  (`core/l10n/failure_messages.dart`). El `switch` es exhaustivo: un código
  nuevo no compila hasta tener su mensaje.
- Los comprobantes que se imprimen o comparten se arman fuera del árbol de
  widgets, así que reciben `AppLocalizations` por inyección de dependencias.

## Pruebas

- `test/features/**`: casos de uso, cubits y reglas de cada feature, y los
  repositorios remotos contra respuestas grabadas de la API
  (`test/helpers/fake_api.dart`).
- `test/core/**`: cliente HTTP (envelope, refresh, códigos de error), socket,
  formato de moneda y celulares.
- `test/screens_render_test.dart`: dibuja cada pantalla a 390×844 con la
  fuente real; si algo se desborda, la prueba falla.
- `test/app/`: la app arranca en *Iniciar sesión* y las redirecciones de
  sesión.

## Arquitectura

Clean Architecture organizada por *feature*. Cada feature tiene tres capas y
las dependencias apuntan siempre hacia el dominio:

```
presentation  →  domain  ←  data
(Cubits,          (entidades,     (data sources,
 pantallas,        contratos de    implementaciones
 widgets)          repositorio,    de repositorio)
                   casos de uso)
```

```
lib/
├── app/                    # composición: DI, router, MaterialApp
│   ├── di/dependency_injection.dart
│   ├── router/{app_router,app_routes,session_redirect}.dart
│   └── push_coordinator.dart  # push: token del dispositivo y apertura al tocar
├── core/                   # código compartido sin lógica de negocio
│   ├── config/             # Firebase (push) y enlaces
│   ├── constants/          # rutas de assets
│   ├── domain/             # entidades usadas por varias features (PaymentMethod)
│   ├── error/              # Failure + FailureCode (dominio) y DataSourceException (datos)
│   ├── l10n/               # context.l10n y traducción de errores y métodos de pago
│   ├── network/            # ApiClient (dio), ApiSession, RealtimeClient (socket), guardApi
│   ├── services/           # push, datos del dispositivo, abrir apps externas
│   ├── theme/              # colores, tipografía, espaciado, radios, ThemeData
│   ├── usecases/           # contrato UseCase<Output, Input>
│   ├── utils/              # Result<T>, formato de moneda es-BO y fechas
│   └── widgets/            # kit de UI reutilizable
├── l10n/                   # app_es.arb (+ código generado en l10n/generated)
└── features/
    ├── account/            # "Más": cuenta, negocio, ajustes del negocio, cerrar sesión
    ├── auth/               # login, registro, cambio de contraseña, selector de negocio y sucursal
    ├── business_rules/     # ajustes del negocio (devoluciones, stock bajo, venta sin caja, costo)
    ├── cash_register/      # cajas, apertura, entradas y salidas, cierre (ciego), historial
    ├── catalog/            # productos, variantes, categorías, códigos, fotos, quitar fondo
    ├── customers/          # clientes: lista, ficha con compras, alta y edición, selector del cobro
    ├── dashboard/          # pantalla de Inicio
    ├── inventory/          # ingresos, ajustes por conteo, historial de movimientos
    ├── notifications/      # bandeja de notificaciones y push
    ├── online_store/       # tienda en línea, sucursales, horarios, póster QR
    ├── orders/             # bandeja de pedidos en línea y cobro
    ├── payment_methods/    # métodos de pago del negocio (QR, referencia)
    ├── purchases/          # compras: proveedores, órdenes de compra, recepciones
    ├── sales/              # carrito, cobro con pago dividido, comprobante, historial, anular, devolver
    ├── shell/              # barra de navegación flotante
    ├── team/               # equipo: miembros, roles (solo lectura), sucursales
    └── transfers/          # transferencias entre sucursales
```

Cada feature con datos tiene `data/api/` (`Remote*Repository` + mappers del
JSON de la API) y la versión en memoria (`InMemory*`).

### Reglas que sigue el código

- **El dominio no conoce Flutter ni el idioma.** Entidades y casos de uso son
  Dart puro y sin textos; los íconos y colores viven en
  `presentation/view_data/` y los textos en `lib/l10n/`.
- **Un caso de uso = una acción** (`RegisterSale`, `OpenCashSession`,
  `CreateProduct`…) con un único `call` que devuelve `Result<T>`. Las
  validaciones de negocio están ahí, no en la UI.
- **Nada de excepciones fuera de la capa de datos.** Los data sources lanzan
  `DataSourceException`; los repositorios las convierten en `Failure`.
- **Los repositorios son interfaces** en `domain/repositories`; la UI nunca
  conoce la implementación.
- **Los Cubits sólo orquestan** casos de uso y exponen un estado inmutable
  (`Equatable` + `status`).
- **La navegación la decide la app, no las pantallas.** Cada pantalla recibe
  callbacks (`onBack`, `onCompleted`…) y `app_router.dart` los conecta.

### Estado entre pantallas

| Cubit | Alcance | Por qué |
|---|---|---|
| `SessionCubit`, `CartCubit`, `CashRegisterCubit`, `DashboardCubit` | App completa | El carrito y la caja deben sobrevivir a la navegación |
| `RegistrationCubit`, `ProductFormCubit` | Un flujo (`ShellRoute`) | Un solo estado para varios pasos |
| El resto | Una pantalla | Se crea y se descarta con la ruta |

## Datos: API o demo

`DataMode` (`app/di/dependency_injection.dart`) es `api` cuando la app se
compila con `CUMAVI_API_URL` y `mock` si no. Cada repositorio se registra
según el modo:

| Contrato | `api` | `mock` |
|---|---|---|
| `AuthRepository`, `SessionRepository` | `ApiAuthRepository`, `ApiSessionStore` | `MockAuthRepository`, `InMemorySessionStore` (Illimani Store / Carla Mamani) |
| `ProductRepository` | `RemoteProductRepository` | `InMemoryProductDataSource` (14 productos, la mayoría con variantes) |
| `InventoryRepository`, `TransferRepository` | `Remote…` | `InMemory…` (dos sucursales de demo) |
| `SalesRepository`, `CashRegisterRepository`, `PaymentMethodRepository` | `Remote…` | En memoria (ventas de 14 días, caja abierta) |
| `OrderRepository`, `StoreSettingsRepository`, `NotificationRepository` | `Remote…` + socket | `InMemory…` con *Simular pedido* |
| `TeamRepository`, `BusinessRulesRepository` | `Remote…` | `InMemory…` |
| `QuickSwitchRepository` | `RemoteQuickSwitchRepository` (`/auth/pin-switch`) | `InMemoryQuickSwitchRepository` (PIN 2580) |
| `ActivityRepository` | `RemoteActivityRepository` (`/audit-logs`, permiso `audit.view`) | `InMemoryActivityRepository` (una semana de ejemplo) |
| `CustomerRepository` | `RemoteCustomerRepository` | `InMemoryCustomerRepository` (3 clientes; totales con las ventas de demo) |
| `SupplierRepository` | `RemoteSupplierRepository` | `InMemorySupplierRepository` (3 proveedores: Distribuidora Andina, Importadora Illimani, Lácteos del Valle) |
| `PurchaseOrderRepository` | `RemotePurchaseOrderRepository` | `InMemoryPurchaseOrderRepository` (OC-0001 recibida en parte, vencida y con un pago; OC-0002 confirmada; OC-0003 borrador; recibir registra movimientos `purchase`, sin cambiar el costo; pagar desde caja registra la salida en la caja de demo; "Por pagar" se calcula en memoria) |

Con la API:

- `ApiClient` desenvuelve `{ok, data}`, manda el token y los headers
  `x-business-id` / `x-branch-id`, refresca el token una vez ante un 401 y
  convierte el `code` de error del servidor en `FailureCode`.
- Las escrituras que se pueden reintentar llevan un id generado en el
  celular (UUID v7) e `Idempotency-Key`.
- Precios, totales, número de venta, stock y esperado de caja los calcula el
  servidor; el cobro cotiza el carrito y, ante `priceChanged`, pide confirmar
  con los precios nuevos.
- El socket (`/realtime`) trae pedidos y notificaciones mientras la app está
  abierta; los permisos de `/me/memberships` ocultan acciones (el servidor
  los aplica igual).

Los mocks simulan latencia, aplican las mismas reglas que el backend y
guardan estado en memoria: una venta descuenta stock y se refleja en Inicio
y en el cierre de caja. Al cambiar un contrato hay que actualizar las dos
implementaciones.

## Servicios del celular

Cámara, impresora y envíos son reales en Android e iOS. En escritorio, web y
en las pruebas se usan versiones demo, elegidas en `main.dart` con
`configureDependencies(deviceServices: ...)`:

| Contrato | Celular (`DeviceServices.native`) | Demo (`DeviceServices.demo`) |
|---|---|---|
| `PhotoCapturer` | `ImagePickerPhotoCapturer` (cámara o galería) | `DemoPhotoCapturer` (foto de ejemplo) |
| `ImageBackgroundRemover` | `OnDeviceBackgroundRemover` (modelo ONNX en el celular, sin internet) | `MockImageBackgroundRemover` |
| `ReceiptPrinter` | `BluetoothReceiptPrinter` (ESC/POS, 58/80 mm, impresoras vinculadas) | `DemoReceiptPrinter` |
| `ReceiptSharer` | `DeviceReceiptSharer` | `DemoReceiptSharer` |

- **Impresión:** la impresora térmica se vincula primero en los ajustes de
  Bluetooth del celular; la app lista las vinculadas y recuerda la conexión.
- **WhatsApp:** abre el chat del cliente (`wa.me/591…`) con el comprobante
  como mensaje de texto; los enlaces de WhatsApp no pueden adjuntar archivos.
- **Imagen/PDF:** *Guardar* deja la imagen en la galería (el PDF va por el
  menú de compartir); *Otras apps* comparte el archivo.

## Productos y variantes

Un producto tiene una galería de fotos (la primera es la principal) y puede
variar en uno o más tipos, por ejemplo *Color: Rojo, Azul · Talla: S, M, L*.
Cada combinación (*Rojo · M*) es una variante con **su propio stock** y una foto
elegida de la galería; el stock del producto es la suma de sus variantes.

- Al vender, un producto con variantes abre un selector: se elige un valor por
  tipo y la cantidad, sin pasar el stock de esa variante.
- El carrito, el descuento de stock y los comprobantes guardan la variante
  (`SaleLine.variantLabel`), así una edición posterior no cambia ventas pasadas.
- Reglas: `ProductDraftRules` (tipos con nombre y valores sin repetir, fotos
  existentes, stock no negativo), compartidas por crear y editar.

## Pantallas

| Flujo | Pantallas |
|---|---|
| Acceso | Iniciar sesión · Crear cuenta y registrar el negocio · Cambiar contraseña (temporal) · ¿Dónde trabajas hoy? (negocio y sucursal) |
| Inicio | Resumen del día por método, sucursal activa, stock bajo (abre "Reponer stock"), pedidos nuevos, campana de notificaciones |
| Ventas | Elegir caja y abrirla · Venta · Buscador, catálogo y escáner · Elegir variante · Cobro con pago dividido y cliente opcional · Venta registrada · Entradas y salidas · Cierre de caja (ciego sin permiso) |
| Comprobante | Ver · Imprimir · Compartir (venta y devolución) |
| Inventario | Lista · Detalle (stock en otras sucursales, precio por sucursal, mínimo, movimientos) · Crear y editar producto · Ingreso · Ajuste · Reponer stock (por proveedor: crear orden de compra o enviar por WhatsApp) · Quitar fondo |
| Más | Cuenta · Cambiar usuario con PIN · Bloquear · Mi PIN · Bloqueo automático · Negocio · Ajustes del negocio · Métodos de pago · Cajas · Categorías · Equipo (miembros, roles, borrar PIN) · Actividad · Clientes (lista, ficha, alta) · Compras (órdenes: lista por estado, formulario, detalle, recibir, registrar pago —también desde caja—, enviar por WhatsApp; por pagar; proveedores) · Tienda en línea y póster QR · Pedidos en línea · Historial de ventas · Historial de cierres · Movimientos de stock · Transferencias · Cambiar de sucursal |

## Pendiente

Plan completo en `../../docs/roadmap.md`. Lo próximo en la app:

- Reportes (F15), conteos de inventario (F16), promociones (F8) y fiado
  (F10).
- Probar la impresión con las impresoras térmicas que usarán los vendedores.

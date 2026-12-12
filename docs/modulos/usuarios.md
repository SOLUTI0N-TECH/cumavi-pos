# Usuarios (equipo del negocio)

## 0. Ficha

| | |
|---|---|
| Fase backend | B1 (membresía del dueño, guards), B8 (equipo completo) |
| Features móviles | F14, F19 |
| Depende de | [auth y negocio](auth-y-negocio.md), [roles](roles.md), [sucursales](sucursales.md) |
| Estado | Membresías y `/me/memberships` (2026-10-06); alta, edición, suspensión, baja y reset de contraseña de empleados (B8 parcial, 2026-10-14) y su pantalla en la app (F14 parcial, 2026-10-16); PIN de cambio rápido, bloqueo del celular y auditoría con la pantalla Actividad (2026-12-09) |

## 1. Objetivo

Que el dueño sume a su equipo (encargados, cajeros, almacén), defina qué puede
hacer cada uno y en qué sucursales, y que cada venta, caja y movimiento quede
asociado a la persona que lo hizo.

## 2. Alcance v1

- Una sola tabla `users` para toda la plataforma; la relación con el negocio es
  la **membresía** (rol + sucursales permitidas).
- **El dueño crea la cuenta del empleado**: nombre, correo, contraseña temporal,
  rol y sucursales. Si el correo ya tiene cuenta en Cumavi, solo se agrega la
  membresía (su contraseña no cambia). Sin invitaciones ni links.
- Cambiar rol y sucursales, suspender, reactivar y quitar miembros.
- **Resetear la contraseña** de un empleado (contraseña temporal), porque no
  hay recuperación por correo.
- PIN de 4–6 dígitos para cambio rápido de usuario en un celular compartido.
- Un usuario puede ser miembro de varios negocios.

## 3. Fuera de alcance

- Varios dueños o transferir la propiedad → posterior.
- Horarios o comisiones de vendedores → posterior.
- Invitaciones con aceptación por parte del empleado → no previsto (el dueño
  crea la cuenta).

## 4. Reglas de negocio

- **USR-R1** Un usuario tiene como máximo una membresía por negocio
  (`businessAlreadyRegistered` si ya es miembro).
- **USR-R2** El dueño (`is_owner`) tiene todos los permisos y sucursales, no se
  puede suspender ni quitar (`lastOwnerCannotLeave`), y su rol no se puede
  cambiar.
- **USR-R3** Alta de empleado: si el correo no existe se crea la cuenta con la
  contraseña temporal que muestra la app una sola vez (o una que escribe el
  dueño) y `must_change_password = true`; si existe, se agrega la membresía
  sin tocar su cuenta. El dueño entrega correo y contraseña en persona o por
  WhatsApp.
- **USR-R4** `all_branches = true` da acceso a todas las sucursales, incluidas
  las futuras; si no, solo a las de `membership_branches` (al menos una).
- **USR-R5** Suspender o quitar a un miembro corta su acceso de inmediato (se
  invalida el cache de permisos y, después del commit,
  `RealtimeService.disconnectUser` cierra sus sockets). Lo que hizo queda en
  el historial con su nombre.
- **USR-R6** El PIN se guarda con hash (scrypt, igual que las contraseñas) y
  solo sirve para cambiar de usuario dentro de un dispositivo que ya tiene una
  sesión del mismo negocio. 5 intentos fallidos lo bloquean 15 minutos.
  - El PIN tiene 4 a 6 dígitos y no puede ser trivial: todos iguales (1111)
    ni una escalera (1234, 9876) (`members/pin-rules.ts`). Definirlo pide la
    contraseña actual.
  - Es por membresía: vale solo en ese negocio. Nadie ve el PIN de otro; un
    miembro con `member.update` puede **borrarlo** (si lo olvidó) y la
    persona crea uno nuevo.
  - Un PIN incorrecto responde 422 `invalidPin` (no 401: la app refresca el
    token ante un 401 y contaría el fallo dos veces).
  - Un cambio correcto revoca la familia de refresh de quien tenía el
    celular, desactiva su dispositivo (deja de recibir su push) e inicia la
    sesión del otro con el mismo `device`. No toca la caja: la sesión de caja
    es de la caja y cada venta guarda su `cashier_user_id` (CAJ-R7).
  - Los sockets del usuario anterior **no** se cierran en el servidor (eso
    cortaría también su propio celular); la app abre un socket nuevo al
    cambiar el usuario.
- **USR-R7** Toda venta, sesión de caja y movimiento guarda `user_id` y una copia
  del nombre (`cashier_name`), para que el historial no cambie si el usuario
  cambia de nombre.
- **USR-R8** El dueño solo puede resetear la contraseña de cuentas que
  **solo** son miembros de su negocio; si la persona trabaja en otro negocio,
  el reset lo hace el superadmin (evita que un negocio tome la cuenta de
  alguien de otro). El reset cierra todas sus sesiones y se audita.

## 5. Estados

```mermaid
stateDiagram-v2
  [*] --> active : alta por el dueño
  active --> suspended : suspender
  suspended --> active : reactivar
  active --> removed : quitar
  suspended --> removed : quitar
```

## 6. Tablas

`memberships`, `membership_branches`, `users`. Ver
[modelo de datos](../modelo-de-datos.md) §2.

## 7. Endpoints

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| GET | `/v1/members` | `member.view` | Lista con rol, sucursales y estado |
| POST | `/v1/members` | `member.invite` | `{displayName, email, password?, roleId, allBranches, branchIds[]}` → miembro + `temporaryPassword` si se creó la cuenta |
| PATCH | `/v1/members/{id}` | `member.update` | Rol, sucursales, suspender o reactivar |
| DELETE | `/v1/members/{id}` | `member.remove` | Quitar |
| POST | `/v1/members/{id}/reset-password` | `member.update` | → `{temporaryPassword}` (USR-R8) |
| PUT | `/v1/me/memberships/{id}/pin` | sesión | `{pin, currentPassword}` → 204. Definir o cambiar mi PIN |
| DELETE | `/v1/members/{id}/pin` | `member.update` | Borrar el PIN de un miembro → 204 |
| GET | `/v1/auth/pin-switch/users` | miembro activo (`x-business-id`) | `[{membershipId, userId, name, roleName, isCurrent}]`: miembros activos con PIN y acceso a la sucursal de `x-branch-id`. Sin correo ni permisos |
| POST | `/v1/auth/pin-switch` | miembro activo (`x-business-id`) | `{membershipId, pin, device?}` → `SessionDto` de ese usuario. 20 por minuto |

`MembershipSummaryDto` (`/me/memberships`) y `MemberDto` traen `hasPin`.

## 8. Errores

`notAMember` (403), `businessAlreadyRegistered` (409), `lastOwnerCannotLeave`
(409), `invalidEmail` (422), `weakPassword` (422), `permissionDenied` (403).

PIN: `weakPin` (422), `currentPasswordInvalid` (422), `invalidPin` (422, con
`attemptsLeft`), `pinLocked` (423, con `retryAfterSeconds`),
`pinUserNotFound` (404: no existe, no está activo o no tiene PIN).

## 9. Permisos

`member.view`, `member.invite` (alta de empleados), `member.update`,
`member.remove`.

## 10. Eventos

`membership.updated` (invalida cache, desconecta sockets).

## 11. Auditoría

`member.created`, `member.role_changed`, `member.suspended`, `member.removed`,
`auth.password_reset`, `auth.pin_set`, `auth.pin_cleared`, `auth.pin_failed`,
`auth.pin_locked`, `auth.pin_switch` (con `fromUserId`), `auth.refresh_reused`
(sin negocio).

Lectura: `GET /v1/audit-logs` con `audit.view` (solo el Administrador). Filtros
`action` (varias separadas por coma; `recurso.*` toma todo el recurso),
`userId`, `from`, `to`; paginación por cursor, más nuevo primero. Cada fila
trae `{id, action, entity, entityId, data, user: {id, name} | null,
createdAt}`; la IP no sale. En la app: Más → Actividad.

## 12. Impacto en la app POS

- **F14:** pantalla "Equipo" en Más: lista, agregar empleado (formulario con
  correo y rol; muestra la contraseña temporal para copiarla o compartirla por
  WhatsApp), editar rol y sucursales, resetear contraseña.
- Cambio rápido de usuario con PIN (`features/quick_switch`):
  - Más → "Cambiar usuario" abre la lista de quienes tienen PIN y un teclado
    numérico; "Entrar con correo y contraseña" queda como alternativa.
  - Más → "Mi PIN" lo crea o cambia (pide la contraseña). En Equipo, el
    detalle del miembro muestra si tiene PIN y "Borrar PIN".
  - "Bloquear" y "Bloqueo automático" (nunca, 2, 5 o 15 minutos sin tocar
    la pantalla o en segundo plano) llevan a `/lock`. El estado se guarda en
    el almacenamiento seguro: cerrar la app no salta el bloqueo. Sin PIN no
    se puede bloquear.
  - Tras el cambio se vacía el carrito y se recargan ajustes, caja, inicio,
    avisos y pedidos; el socket se reconecta con el token nuevo.
  - En el modo demo, Carla, Jorge y Lucía tienen el PIN **2580**.
- La app oculta acciones según los permisos de `/me/memberships`; el servidor
  las valida igual.
- Los campos `cashierName` y `userName` ahora vienen del servidor.

## 13. Impacto en la web

Ninguno.

## 14. Origen en LaCase

`src/user/profiles/*` (perfil usuario × sucursal) se reemplaza por membresías
usuario × negocio con varias sucursales. `ProfileGuard` inspira a
`TenantGuard` y `BranchGuard`.

## 15. Criterios de aceptación

- Cuando el dueño agrega `cajero@tienda.bo` (correo nuevo), entonces se crea la
  cuenta, la respuesta trae la contraseña temporal y al entrar con ella
  `mustChangePassword` es `true`.
- Dado un correo que ya tiene cuenta, cuando el dueño lo agrega, entonces solo
  se crea la membresía y su contraseña sigue igual.
- Dado un miembro suspendido, cuando hace cualquier llamada con
  `x-business-id`, entonces responde 403 `notAMember` en menos de 60 s.
- Cuando el dueño intenta quitarse a sí mismo, entonces responde 409
  `lastOwnerCannotLeave`.
- Dado un celular con la sesión de Carla, cuando Lucía escribe su PIN,
  entonces la respuesta trae los tokens de Lucía y el refresh de Carla queda
  revocado.
- Dado un PIN fallado 5 veces, cuando se escribe el correcto, entonces
  responde 423 `pinLocked` hasta que pasen 15 minutos.

## 16. Preguntas abiertas

- ¿El cajero puede ver las ventas de otros cajeros de su sucursal? Propuesta:
  solo con `sale.view_all`.

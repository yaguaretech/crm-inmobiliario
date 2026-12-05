# API (FastAPI en AWS Lambda)

Pendiente de implementar (Sprint 01, backend). Esta carpeta va a tener el servicio en Python.

## Qué tiene que cumplir
1. **Contrato:** `../docs/api/openapi-v1.yaml` (rutas, payloads, errores `problem+json`).
   El front ya consume exactamente eso.
2. **Reglas:** las de `../web/src/mocks/handlers.ts`, que es una implementación de referencia,
   y los casos de `../web/src/mocks/api.test.ts` (aislamiento, módulos, permisos, filtros).
   Conviene portar esos casos a pytest con dos organizaciones de prueba.
3. **Auth:** validar el JWT de Supabase; `org_id` y `org_role` desde los claims (`role` es de Supabase
   y vale `authenticated`). Nunca aceptar
   `org_id` del request. Sin token válido, 401; token válido sin `org_id` (sin membresía
   activa), 403 `no_membership` en cualquier ruta.
4. **Módulos:** dependencia `require_module("aguavista")` en el router del módulo → 404 si
   la organización no lo tiene activo.

## Conexión a la base y errores
El esquema está en `../supabase/migrations/` y aplica las reglas de organización y rol con RLS.
La API las aprovecha como segunda barrera: en cada request abre una transacción con el rol
del usuario en vez de usar el service role.

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', '<claims del JWT ya validado>', true);
-- consultas del endpoint
commit;
```

El service role queda para el alta de organizaciones y tareas internas.

| Error de Postgres | Respuesta |
|---|---|
| `23505` en `clients_org_phone_key` | 409 `duplicate_phone` |
| `42501` (RLS o trigger: reasignar siendo asesor, interacción en lead ajeno) | 403 `forbidden` |
| Update/select sin filas por RLS | 404 si no existe para esa organización; 403 si el lead existe pero es de otro asesor |
| `23503` (referencia a otra organización, o asesor dado de baja) | 422 `invalid` o 404, según el campo |
| `23514` (validación de `details`, fecha futura, etc.) | 422 `invalid` con el mensaje |
| `P0002` en funciones de módulo | 404 `not_found` |

## Para conectar el front
Definir `NEXT_PUBLIC_API_URL` (p. ej. `https://api.yaguaretech.net/api/v1`) en Amplify;
con eso el front deja de usar los mocks. CORS para `*.yaguaretech.net`.

## Interacciones
Contrato en el tag `interacciones` del OpenAPI; casos en `describe("interacciones")` de
`api.test.ts`. Tablas `interaction_types` e `interactions` en
`../supabase/migrations/20261202000200_crm.sql`.

Lo que ya hace la base:
- Registrar requiere el mismo permiso que editar el lead (admin o asesor asignado): RLS.
- `details` se valida contra `fields` del tipo y se guarda limpio; `occurred_at` no puede ser
  futuro y un `null` es ahora (trigger, `23514` → 422).
- `last_interaction_at` sube solo con cada interacción más reciente.
- `PATCH /leads/{id}` con cambio de etapa inserta un `cambio_etapa` con `{from_stage_id, to_stage_id}`
  en la misma transacción (trigger).
- Los tipos por defecto se crean en el alta (`app.create_organization()`), como las etapas.

Lo que queda en la API:
- Un tipo `system` responde **422** según el contrato: validarlo antes del insert, porque la
  política de RLS lo rechaza con `42501`, que en la tabla de arriba es 403. (Un tipo de otra
  organización ya sale como `23514` del trigger.)
- `POST /leads` con `note` inserta la `nota` en la misma transacción que el lead.

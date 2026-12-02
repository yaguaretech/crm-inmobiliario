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
   `org_id` del request.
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
| `23503` (referencia a otra organización) | 422 `invalid` o 404, según el campo |
| `23514` (validación de `details`, fecha futura, etc.) | 422 `invalid` con el mensaje |
| `P0002` en funciones de módulo | 404 `not_found` |

## Para conectar el front
Definir `NEXT_PUBLIC_API_URL` (p. ej. `https://api.yaguaretech.net/api/v1`) en Amplify;
con eso el front deja de usar los mocks. CORS para `*.yaguaretech.net`.

## Interacciones (Sprint 02)
Contrato en el tag `interacciones` del OpenAPI; casos en `describe("interacciones")` de
`api.test.ts`. Tablas sugeridas:

```sql
create table interaction_types (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  key text not null,              -- nota, llamada, mensaje, visita, presupuesto, financiacion, oferta, cambio_etapa
  name text not null,
  position int not null,
  fields text not null check (fields in ('none','amount','financing','stage_change')),
  system boolean not null default false,
  unique (org_id, key)
);

create table interactions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id),
  lead_id uuid not null references leads(id) on delete cascade,
  type_id uuid not null references interaction_types(id),
  body text,
  details jsonb not null default '{}',
  author_id uuid references auth.users(id),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on interactions (org_id, lead_id, occurred_at desc);
```

Reglas que no salen del esquema:
- Registrar requiere el mismo permiso que editar el lead (admin o asesor asignado → si no, 403).
- `details` se valida contra `fields` del tipo y se guarda limpio (sin claves de más); los tipos
  `system` no se aceptan por POST (422).
- `occurred_at` no puede ser futuro; si es más reciente que `leads.last_interaction_at`, lo actualiza.
- `PATCH /leads/{id}` con cambio de etapa inserta un `cambio_etapa` con `{from_stage_id, to_stage_id}`
  en la misma transacción. `POST /leads` con `note` inserta una `nota`, también en la misma transacción.
- Los tipos por defecto se crean en el onboarding de la organización, como las etapas.

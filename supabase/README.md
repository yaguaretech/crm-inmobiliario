# Supabase

Esquema multi-tenant de la base: tablas, reglas de acceso (RLS) por organización y rol, hook
del JWT y alta de organizaciones. Ver `../docs/adr/001-multi-tenant.md`.

## Migraciones (`migrations/`)

| Archivo | Qué crea |
|---|---|
| `…0100_tenancy.sql` | `organizations` (marca en `settings.branding`), `organization_modules`, `profiles`, `memberships`, `superadmins`, helpers `app.org_id()`, `app.org_role()`, `app.is_admin()`, `app.has_module()`, hook del JWT y `organization_branding(slug)` para el login. |
| `…0200_crm.sql` | `stages`, `interaction_types`, `clients`, `leads`, `interactions`, con triggers y RLS. |
| `…0300_catalog.sql` | `developments`, `units`. |
| `…0400_module_aguavista.sql` | `aguavista_lots` (tabla del módulo) y `aguavista_set_lot_status()`. |
| `…0500_storage_and_onboarding.sql` | Bucket `org-files` con carpeta por organización, `app.create_organization()` y `app.add_member()`. |

## Reglas que aplica la base

- `org_id` en todas las tablas de negocio, con default `app.org_id()`: la API no lo manda.
- `app.org_id()` toma el claim `org_id` del JWT **solo si** el usuario tiene membresía activa
  en esa organización. Un token viejo de alguien dado de baja no ve nada.
- Las claves foráneas incluyen `org_id`: un lead no puede apuntar a un cliente, unidad,
  etapa o asesor de otra organización.
- Todos los miembros leen clientes, leads e historial de su organización (supuesto a
  confirmar con Solari). Un asesor edita solo sus leads; reasignar es de admin; el asesor que
  crea un lead queda asignado. Catálogo: lee cualquiera, escribe el admin.
- Las columnas de sistema (`created_at`, `updated_at`, `created_by`, `last_interaction_at`,
  y `created_via` después del alta) las pone la base aunque el usuario mande otra cosa por la
  Data API de Supabase.
- Cambiar la etapa de un lead deja una interacción `cambio_etapa` en la misma transacción.
- `details` de cada interacción se valida contra `fields` del tipo y se guarda limpio.
- Las filas de un módulo (`aguavista_lots`) no se ven si la organización no lo tiene activo.
- Módulos, membresías y organizaciones se escriben solo con el service role (alta).

## Hook del JWT

`public.custom_access_token_hook` agrega `org_id` y `org_role` (`admin` | `agent`). En el
proyecto: Authentication → Hooks → Custom Access Token → `public.custom_access_token_hook`.
Con la CLI, en `config.toml`:

```toml
[auth.hook.custom_access_token]
enabled = true
uri = "pg-functions://postgres/public/custom_access_token_hook"
```

## Alta de una inmobiliaria (sin deploy)

```sql
select app.create_organization('slug', 'Nombre', '{"display_name": "…", "primary": "#…", "primary_ink": "#…"}');
-- invitar al primer admin por magic link (Auth) y después:
select app.add_member('<org_id>', '<id del usuario en auth.users>', 'admin', 'Nombre', 'email');
-- módulos opcionales, apagados por defecto:
update organization_modules set enabled = true, config = '{…}' where org_id = '<org_id>' and module_key = 'aguavista';
```

## Tests

```bash
supabase/tests/run.sh                          # levanta un Postgres temporal (initdb/pg_ctl)
DATABASE_URL=postgres://…/vacia supabase/tests/run.sh
```

Aplica `tests/supabase_stub.sql` (lo mínimo de `auth` y `storage` que trae Supabase), las
migraciones y `tests/rls_test.sql`: aislamiento entre organizaciones, módulos, permisos de
asesor y admin, historial, Storage y token vencido. Corre en CI con cada PR que toca
`supabase/`. **Nunca** contra un proyecto real.

## Pendiente

- Seed de `solari` y `rioclaro` a partir de `web/src/mocks/seed.ts` y `fixtures/solari.json`.
- Backup diario a S3 (tarea aparte).

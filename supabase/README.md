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
| `20261205000100_assign_active_members.sql` | Solo se asignan leads a miembros activos (`app.check_assignable()`). |

## Reglas que aplica la base

- `org_id` en todas las tablas de negocio, con default `app.org_id()`: la API no lo manda.
- `app.org_id()` toma el claim `org_id` del JWT **solo si** el usuario tiene membresía activa
  en esa organización. Un token viejo de alguien dado de baja no ve nada.
- Las claves foráneas incluyen `org_id`: un lead no puede apuntar a un cliente, unidad,
  etapa o asesor de otra organización.
- Todos los miembros leen clientes, leads e historial de su organización (supuesto a
  confirmar con Solari). Un asesor edita solo sus leads; reasignar es de admin; el asesor que
  crea un lead queda asignado. Catálogo: lee cualquiera, escribe el admin.
- Solo se asignan leads a miembros activos: a alguien dado de baja no le llegan leads nuevos,
  pero los que tenía conservan la asignación hasta que el admin los reasigne.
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

## Login (magic link)

Solo entran usuarios invitados: el registro está cerrado y el front pide el link con
`shouldCreateUser: false`, así que un email que no es usuario recibe «no tiene acceso» y no
se crea una cuenta suelta. Los usuarios los crea el alta (invitación + `app.add_member`).
Un usuario sin membresía activa (dado de baja, o superadmin de Yaguaretech) entra pero la API
le responde 403 `no_membership` y el front le muestra «no tiene una inmobiliaria asignada».

El link vuelve a `/auth/callback` con la sesión en el fragmento de la URL (flujo implícito):
funciona aunque el asesor abra el mail en otro dispositivo que el que lo pidió.

### En local

Necesita Docker y la [CLI de Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started).
`config.toml` ya trae el hook, el registro cerrado y las URLs de vuelta.

```bash
supabase start            # aplica las migraciones; muestra API URL y anon key
supabase status           # para verlos de nuevo
```

1. Organización y usuario de prueba: en Studio (http://localhost:54323), Authentication →
   Add user con un email de la demo (p. ej. `carlos@solari.demo`), y en el SQL Editor:
   ```sql
   select app.create_organization('solari', 'Solari Bienes Raíces', '{"display_name": "Solari", "primary": "#FFD500", "primary_ink": "#000000"}');
   select app.add_member((select id from organizations where slug = 'solari'),
                         (select id from auth.users where email = 'carlos@solari.demo'),
                         'agent', 'Carlos Ríos', 'carlos@solari.demo');
   ```
2. En `web/.env.local`: `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` y
   `NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>`, y `pnpm dev`.
3. En http://localhost:3000/ingresar?org=solari pedir el link; llega a Mailpit
   (http://localhost:54324). Al abrirlo entra a la app.

Mientras la API no exista, los datos siguen saliendo de los mocks: con un JWT de Supabase el
mock toma el usuario de prueba con el mismo email (por eso conviene usar los emails de la demo)
y responde 403 `no_membership` si el token no trae `org_id`.

### Proyecto en la nube (una vez)

1. Crear el proyecto con la cuenta de Yaguaretech (plan Free, región São Paulo). Guardar la
   contraseña de la base, la URL, la anon key y la service role key fuera del repo.
2. Aplicar las migraciones: `supabase link --project-ref <ref>` y `supabase db push`.
3. Authentication → Sign In / Providers: Email activo, **Allow new users to sign up apagado**,
   confirmación de email apagada, vencimiento del OTP en 3600 s.
4. Authentication → Hooks → Custom Access Token → `public.custom_access_token_hook`.
5. Authentication → URL Configuration: Site URL `https://solari.yaguaretech.net`; Redirect URLs
   `https://*.yaguaretech.net/auth/callback` y `http://localhost:3000/auth/callback`.
6. En Amplify (y en `web/.env.local` para probar): `NEXT_PUBLIC_SUPABASE_URL` y
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`. La service role key nunca va al front.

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

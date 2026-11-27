# CRM inmobiliario (Yaguaretech)

CRM de clientes, leads y catálogo para inmobiliarias. **Multi-tenant**: el producto es de
Yaguaretech y cada inmobiliaria es una organización. Solari Bienes Raíces es la primera.

| Carpeta | Qué hay |
|---|---|
| `web/` | Front en Next.js 15 (App Router, React 19, Tailwind 4, React Query). Hosting en AWS Amplify. |
| `api/` | API en FastAPI sobre AWS Lambda (a cargo de backend). Por ahora, guía e instrucciones. |
| `supabase/` | Esquema, migraciones y RLS (Postgres + Auth). Por ahora, guía. |
| `docs/api/openapi-v1.yaml` | **Contrato** entre front y API. Fuente de verdad de rutas, datos y errores. |
| `docs/adr/` | Decisiones de arquitectura. |

## Cómo se trabaja sin backend
El front llama a `/api/v1` con un cliente tipado generado del contrato. Mientras la API no
existe, **MSW** responde en el navegador con mocks que aplican las mismas reglas
(organización desde el token, 404 entre organizaciones, módulos por organización, permisos
de asesor/admin). Cuando la API esté, se define `NEXT_PUBLIC_API_URL` y los mocks se apagan.

Los tests de `web/src/mocks/api.test.ts` son la **especificación ejecutable** de esas reglas:
la API en FastAPI tiene que pasar los mismos casos.

## Arranque
```bash
cd web
pnpm install
pnpm dev            # http://localhost:3000/ingresar?org=solari
pnpm test           # reglas del contrato y lógica de UI
pnpm lint && pnpm typecheck
pnpm api:types      # regenera los tipos si cambia docs/api/openapi-v1.yaml
```
En modo demo (sin Supabase) se ingresa eligiendo un usuario de prueba. Organizaciones de
prueba: `solari` (con el módulo Aguavista) y `rioclaro` (inmobiliaria ficticia, sin módulos).

## Reglas multi-tenant (resumen, ver `docs/adr/001-multi-tenant.md`)
- Nada de un cliente en el código: marca, módulos, límites y datos semilla son datos.
- La organización sale del token del usuario, nunca del subdominio, path o body.
- Lo específico de un cliente va como **módulo** con flag en `organization_modules`
  (p. ej. `aguavista`, solo Solari).

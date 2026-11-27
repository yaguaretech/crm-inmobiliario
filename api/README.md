# API (FastAPI en AWS Lambda)

Pendiente de implementar (Sprint 01, backend). Esta carpeta va a tener el servicio en Python.

## Qué tiene que cumplir
1. **Contrato:** `../docs/api/openapi-v1.yaml` (rutas, payloads, errores `problem+json`).
   El front ya consume exactamente eso.
2. **Reglas:** las de `../web/src/mocks/handlers.ts`, que es una implementación de referencia,
   y los casos de `../web/src/mocks/api.test.ts` (aislamiento, módulos, permisos, filtros).
   Conviene portar esos casos a pytest con dos organizaciones de prueba.
3. **Auth:** validar el JWT de Supabase; `org_id` y `role` desde los claims. Nunca aceptar
   `org_id` del request.
4. **Módulos:** dependencia `require_module("aguavista")` en el router del módulo → 404 si
   la organización no lo tiene activo.

## Para conectar el front
Definir `NEXT_PUBLIC_API_URL` (p. ej. `https://api.yaguaretech.net/api/v1`) en Amplify;
con eso el front deja de usar los mocks. CORS para `*.yaguaretech.net`.

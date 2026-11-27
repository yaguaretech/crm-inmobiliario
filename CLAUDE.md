# CRM inmobiliario — contexto para agentes

Producto multi-tenant de Yaguaretech; Solari Bienes Raíces es la primera organización.
Leé `README.md` y `docs/adr/001-multi-tenant.md` antes de tocar código.

## Reglas
- **Nada fijo de un cliente** en código, textos, prompts ni estilos. Marca en
  `organizations.settings` (`Branding`), lo específico como módulo en `organization_modules`.
- Los colores de marca solo entran por `--brand`, `--brand-ink`, `--brand-accent`
  (`web/src/lib/tenant/theme.ts`). Los componentes usan `bg-brand`, `text-brand`, etc.
- El contrato `docs/api/openapi-v1.yaml` manda: si cambia, `pnpm api:types`, actualizar
  `web/src/mocks/handlers.ts` y los tests de `web/src/mocks/api.test.ts`.
- Otra organización = 404. Módulo apagado = 404. Asesor sobre lead ajeno = 403.
- UI en español (vos), código y comentarios técnicos en inglés.
- Antes de cerrar: `pnpm lint && pnpm typecheck && pnpm test`.

# Supabase

Pendiente (Sprint 01, backend): proyecto, migraciones, RLS y hook de JWT.

Tablas (ver `../docs/adr/001-multi-tenant.md` y los schemas del contrato):
organizations (settings jsonb), organization_modules, memberships, profiles, stages,
interaction_types, clients, leads, interactions, developments, units.

Los datos de prueba del front (`../web/src/mocks/seed.ts` y `fixtures/solari.json`) sirven
como seed inicial de las organizaciones `solari` y `rioclaro`.

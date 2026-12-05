from fastapi import APIRouter, Request

from ..db import Database
from ..errors import not_found
from ..schemas import PublicBranding

router = APIRouter(tags=["organización"])


@router.get("/public/organizations/{slug}/branding", response_model=PublicBranding, operation_id="getPublicBranding")
def get_public_branding(slug: str, request: Request) -> PublicBranding:
    """Marca de la organización para la pantalla de login (por subdominio). No requiere sesión."""
    db: Database = request.app.state.db
    with db.anon_tx() as conn:
        # SECURITY DEFINER function granted to anon: returns only slug and branding, nothing else.
        row = conn.execute("select slug, branding from public.organization_branding(%s)", (slug,)).fetchone()
    if row is None:
        raise not_found()
    return PublicBranding.model_validate(row)

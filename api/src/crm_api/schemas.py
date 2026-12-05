"""Response models: the schemas of docs/api/openapi-v1.yaml (the tests validate every answer against it)."""

import uuid
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict


class Branding(BaseModel):
    # organizations.settings.branding is jsonb: keys outside the contract are dropped.
    model_config = ConfigDict(extra="ignore")

    display_name: str
    logo_url: str | None = None
    logo_on_dark_url: str | None = None
    nav_style: Literal["light", "dark"] = "light"
    primary: str
    primary_ink: str
    accent: str | None = None


class PublicBranding(BaseModel):
    slug: str
    branding: Branding


class MeUser(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    role: Literal["admin", "agent"]


class Organization(BaseModel):
    id: uuid.UUID
    slug: str
    name: str
    branding: Branding


ModuleKey = Literal["aguavista", "chatbot", "meta_inbox", "public_lots"]


class ActiveModule(BaseModel):
    key: ModuleKey
    config: dict[str, Any]


class Me(BaseModel):
    user: MeUser
    organization: Organization
    modules: list[ActiveModule]

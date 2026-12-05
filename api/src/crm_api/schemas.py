"""Response models: the schemas of docs/api/openapi-v1.yaml (the tests validate every answer against it)."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, field_validator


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


# ───────── input validation ─────────


class UserInputError(ValueError):
    """A validation message written for the user (Spanish): the 422 handler shows it as the title."""


def _clean_name(value: str) -> str:
    value = value.strip()
    if not value:
        raise UserInputError("Completá el nombre")
    return value


def _clean_phone(value: str) -> str:
    value = value.strip()
    if sum(ch.isdigit() for ch in value) < 6:
        raise UserInputError("Cargá un teléfono con característica (al menos 6 dígitos)")
    return value


def _clean_optional(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


# ───────── organization ─────────


class Stage(BaseModel):
    id: uuid.UUID
    name: str
    position: int
    kind: Literal["open", "won", "lost"]


Role = Literal["admin", "agent"]


class Agent(BaseModel):
    id: uuid.UUID
    name: str
    role: Role


# ───────── clients ─────────


class ClientInput(BaseModel):
    name: str
    phone: str
    email: str | None = None
    notes: str | None = None

    _name = field_validator("name")(_clean_name)
    _phone = field_validator("phone")(_clean_phone)
    _optional = field_validator("email", "notes")(_clean_optional)


class ClientPatch(BaseModel):
    name: str | None = None
    phone: str | None = None
    email: str | None = None
    notes: str | None = None

    @field_validator("name")
    @classmethod
    def _name(cls, value: str | None) -> str | None:
        if value is None:
            raise UserInputError("Completá el nombre")
        return _clean_name(value)

    @field_validator("phone")
    @classmethod
    def _phone(cls, value: str | None) -> str | None:
        if value is None:
            raise UserInputError("Cargá un teléfono con característica (al menos 6 dígitos)")
        return _clean_phone(value)

    _optional = field_validator("email", "notes")(_clean_optional)


class Client(BaseModel):
    id: uuid.UUID
    name: str
    phone: str
    email: str | None
    notes: str | None
    created_at: datetime


class ClientSummary(Client):
    lead_count: int
    open_lead_count: int
    last_activity_at: datetime | None


# ───────── leads ─────────

Channel = Literal["whatsapp", "instagram", "facebook", "web", "referido", "otro"]
Operation = Literal["compra", "alquiler"]
CreatedVia = Literal["formulario", "ia", "import"]


class PropertyRef(BaseModel):
    kind: Literal["unit", "development"]
    id: uuid.UUID
    label: str


class LeadClient(BaseModel):
    id: uuid.UUID
    name: str
    phone: str


class Lead(BaseModel):
    id: uuid.UUID
    client: LeadClient
    property: PropertyRef | None
    channel: Channel
    operation: Operation
    stage_id: uuid.UUID
    assigned_agent: Agent | None
    created_via: CreatedVia
    created_at: datetime
    updated_at: datetime
    last_interaction_at: datetime | None


class ClientDetail(Client):
    leads: list[Lead]


class LeadInput(BaseModel):
    client_id: uuid.UUID
    unit_id: str | None = None
    development_id: str | None = None
    channel: Channel
    operation: Operation
    stage_id: str | None = None
    assigned_agent_id: str | None = None
    created_via: CreatedVia = "formulario"
    note: str | None = None

    _optional = field_validator("unit_id", "development_id", "stage_id", "assigned_agent_id", "note")(_clean_optional)

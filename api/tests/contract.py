"""The contract (docs/api/openapi-v1.yaml) as the judge of every answer the tests get."""

from functools import cache
from pathlib import Path
from typing import Any

import yaml
from jsonschema import Draft202012Validator
from referencing import Registry, Resource
from referencing.jsonschema import DRAFT202012

CONTRACT = Path(__file__).resolve().parents[2] / "docs" / "api" / "openapi-v1.yaml"
BASE = "urn:crm:openapi-v1"


@cache
def contract() -> dict[str, Any]:
    doc: dict[str, Any] = yaml.safe_load(CONTRACT.read_text())
    return doc


@cache
def _registry() -> Registry:  # type: ignore[type-arg]
    return Registry().with_resource(BASE, Resource.from_contents(contract(), default_specification=DRAFT202012))


def assert_schema(instance: Any, schema: str) -> None:
    """Fails with every error if `instance` does not match components/schemas/<schema>."""
    validator = Draft202012Validator({"$ref": f"{BASE}#/components/schemas/{schema}"}, registry=_registry())
    errors = sorted(validator.iter_errors(instance), key=lambda e: list(e.path))
    assert not errors, "\n".join(f"{list(e.path)}: {e.message}" for e in errors)


def assert_problem(response: Any, status: int, code: str) -> dict[str, Any]:
    assert response.status_code == status, response.text
    assert response.headers["content-type"].startswith("application/problem+json")
    body: dict[str, Any] = response.json()
    assert_schema(body, "Problem")
    assert body["code"] == code
    return body

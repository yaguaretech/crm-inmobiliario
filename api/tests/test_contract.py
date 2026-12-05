"""The API serves the contract (docs/api/openapi-v1.yaml), not its own version of it."""

from fastapi.testclient import TestClient

from crm_api.db import Database
from crm_api.main import PREFIX, create_app
from crm_api.settings import Settings

from .contract import contract

METHODS = {"get", "post", "put", "patch", "delete"}


def test_every_route_is_an_operation_of_the_contract_with_its_operation_id(client: TestClient) -> None:
    # The app's own OpenAPI lists every route it serves (FastAPI nests included routers in app.routes).
    served = client.app.openapi()["paths"]  # type: ignore[attr-defined]
    paths = contract()["paths"]
    assert served
    for full_path, operations in served.items():
        path = full_path.removeprefix(PREFIX)
        assert path in paths, f"{path} is not in the contract"
        for method in operations.keys() & METHODS:
            operation = paths[path].get(method)
            assert operation is not None, f"{method.upper()} {path} is not in the contract"
            assert operation["operationId"] == operations[method]["operationId"], (
                f"{method.upper()} {path}: operationId"
            )


def test_the_api_version_is_the_contract_version(client: TestClient) -> None:
    assert client.app.openapi()["info"]["version"] == contract()["info"]["version"]  # type: ignore[attr-defined]


def test_the_route_list_is_only_published_when_asked(client: TestClient, settings: Settings, schema: str) -> None:
    for path in (PREFIX + "/openapi.json", PREFIX + "/docs"):
        assert client.get(path).status_code == 404
    with TestClient(create_app(settings=settings.model_copy(update={"expose_docs": True}), db=Database(schema))) as c:
        assert c.get(PREFIX + "/openapi.json").status_code == 200
        assert c.get(PREFIX + "/docs").status_code == 200

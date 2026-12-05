"""AWS Lambda entry point (template.yaml): the FastAPI app behind API Gateway."""

from mangum import Mangum

from .main import create_app

# Built once per Lambda instance and reused across invocations (the connection pool too).
handler = Mangum(create_app(), lifespan="off")

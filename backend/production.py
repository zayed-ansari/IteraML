from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.trustedhost import TrustedHostMiddleware

from backend.api import app as api_app, lifespan


ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = ROOT_DIR / "frontend" / "dist"

if not (FRONTEND_DIR / "index.html").is_file():
    raise RuntimeError(
        "Frontend build missing. Run npm run build."
    )


app = FastAPI(
    title="IteraML",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None
)

app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["localhost", "127.0.0.1"]
)

app.mount("/api", api_app)

app.mount(
    "/assets",
    StaticFiles(directory=FRONTEND_DIR / "assets"),
    name="assets"
)

extra_assets = FRONTEND_DIR / "src" / "assets"

if extra_assets.is_dir():
    app.mount(
        "/src/assets",
        StaticFiles(directory=extra_assets),
        name="extra_assets"
    )


@app.get("/")
@app.get("/workspace")
@app.get("/workspace/empty")
@app.get("/settings")
@app.get("/experiments")
def frontend():
    return FileResponse(FRONTEND_DIR / "index.html")


@app.get("/experiments/{view}/{experiment_id}")
def experiment_page(view: str, experiment_id: str):

    if view not in ("active", "paused", "results"):
        raise HTTPException(status_code=404)

    return FileResponse(FRONTEND_DIR / "index.html")
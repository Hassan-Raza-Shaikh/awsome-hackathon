import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app import errors
from app.api import customers, export, interpret, reminders, reports, stt, transactions, webhooks
from app.config import REPO_ROOT, get_settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")

app = FastAPI(title="UdhaarOS API", version="1.0.0",
              description="Voice-first udhaar ledger. AI proposes, the owner approves, code calculates. DEMO DATA only.")
app.add_middleware(CORSMiddleware, allow_origins=get_settings().cors_list, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])
errors.install(app)

for r in (customers, transactions, interpret, stt, reports, reminders, webhooks, export):
    app.include_router(r.router, prefix="/api")


@app.on_event("startup")
def _warm_whisper():
    from app.services import stt as _stt
    if get_settings().whisper_preload:
        _stt.warm_up()


@app.get("/api/health")
def health():
    return {"ok": True}


# Serve the built frontend (frontend/dist) from the same origin, with SPA fallback.
DIST = REPO_ROOT / "frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = (DIST / path).resolve()
        if path and DIST.resolve() in f.parents and f.is_file():
            return FileResponse(f)
        return FileResponse(DIST / "index.html")

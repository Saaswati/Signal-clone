"""FastAPI application entry point."""
import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select
from starlette.concurrency import run_in_threadpool

from .config import AUTO_SEED, CORS_ORIGIN_REGEX, CORS_ORIGINS, UPLOAD_DIR
from .database import Base, SessionLocal, engine
from .models import User
from .routers import auth, contacts, conversations, messages, search, users, ws
from .services.messages import purge_expired
from .services.realtime import manager

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("signal")


def _purge() -> list:
    with SessionLocal() as db:
        return purge_expired(db)


async def _disappearing_messages_worker() -> None:
    """Every few seconds, hard-delete expired messages and tell clients."""
    while True:
        try:
            await manager.send_many(await run_in_threadpool(_purge))
        except Exception:
            log.exception("expiry sweep failed")
        await asyncio.sleep(5)


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    if AUTO_SEED:
        with SessionLocal() as db:
            empty = db.scalar(select(User.id).limit(1)) is None
        if empty:
            from .seed import seed

            seed()
            log.info("Database was empty — seeded demo data")
    worker = asyncio.create_task(_disappearing_messages_worker())
    yield
    worker.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await worker


app = FastAPI(title="Signal Clone API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=CORS_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth.router, users.router, contacts.router, conversations.router, messages.router, search.router, ws.router):
    app.include_router(r)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.get("/api/health", tags=["meta"])
def health():
    return {"status": "ok"}

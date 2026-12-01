"""FastAPI application entry point."""
import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, select, text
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


def _upgrade_schema() -> None:
    """Tiny forward-only migration for databases created by an older build:
    add columns that create_all() can't add to an existing table."""
    cols = {c["name"] for c in inspect(engine).get_columns("messages")}
    user_cols = {c["name"] for c in inspect(engine).get_columns("users")}
    member_cols = {c["name"] for c in inspect(engine).get_columns("conversation_members")}
    with engine.begin() as conn:
        if "muted_until" not in member_cols:
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN muted_until DATETIME"))
        if "marked_unread" not in member_cols:
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN marked_unread BOOLEAN NOT NULL DEFAULT 0"))
        if "chat_color" not in member_cols:
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN chat_color VARCHAR(32)"))
        if "while_muted" not in member_cols:
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN while_muted VARCHAR(16) NOT NULL DEFAULT 'none'"))
        if "unread_reminders" not in member_cols:
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN unread_reminders BOOLEAN NOT NULL DEFAULT 0"))
        contact_cols = {c["name"] for c in inspect(engine).get_columns("contacts")}
        if "note" not in contact_cols:
            conn.execute(text("ALTER TABLE contacts ADD COLUMN note VARCHAR(240)"))
        if "cleared_message_id" not in member_cols:
            conn.execute(text("ALTER TABLE conversation_members ADD COLUMN cleared_message_id INTEGER NOT NULL DEFAULT 0"))
        if "keep_muted_archived" not in user_cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN keep_muted_archived BOOLEAN NOT NULL DEFAULT 0"))
        if "edited_at" not in cols:
            conn.execute(text("ALTER TABLE messages ADD COLUMN edited_at DATETIME"))
        if "pinned_at" not in cols:
            conn.execute(text("ALTER TABLE messages ADD COLUMN pinned_at DATETIME"))
            conn.execute(text("ALTER TABLE messages ADD COLUMN pinned_by_id INTEGER REFERENCES users(id) ON DELETE SET NULL"))
        if "is_forwarded" not in cols:
            conn.execute(text("ALTER TABLE messages ADD COLUMN is_forwarded BOOLEAN NOT NULL DEFAULT 0"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    _upgrade_schema()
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

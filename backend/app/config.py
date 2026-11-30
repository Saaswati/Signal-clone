"""Application settings, read once from environment variables."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'signal.db'}")
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", BASE_DIR / "uploads"))

# Comma-separated list of allowed browser origins for CORS.
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if o.strip()
]
# Regex is handy for Vercel preview deployments (e.g. https://.*\.vercel\.app).
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX") or None

# Mocked phone verification: every number accepts this code.
FIXED_OTP = os.getenv("FIXED_OTP", "123456")

SESSION_TTL_DAYS = int(os.getenv("SESSION_TTL_DAYS", "30"))
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(10 * 1024 * 1024)))
MAX_MESSAGE_LENGTH = 4000

# Seed the database automatically on startup when it is empty (useful on hosts
# with ephemeral disks, where the SQLite file is recreated on every deploy).
AUTO_SEED = os.getenv("AUTO_SEED", "true").lower() == "true"

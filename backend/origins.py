"""Only explicit deployment origins may use browser APIs or register passkeys."""
import os
from urllib.parse import urlsplit

ALLOWED_ORIGINS = [v.strip().rstrip("/") for v in os.getenv("FRONTEND_URL", "").split(",") if v.strip()]
if os.getenv("RENDER"):
    if not ALLOWED_ORIGINS:
        raise RuntimeError("Set the dashboard origin in FRONTEND_URL.")
else:
    ALLOWED_ORIGINS.extend(["http://localhost:5173", "http://127.0.0.1:5173"])

for origin in ALLOWED_ORIGINS:
    parsed = urlsplit(origin)
    local = not os.getenv("RENDER") and parsed.hostname in {"localhost", "127.0.0.1"}
    if (not parsed.hostname or parsed.username is not None or "*" in origin
            or parsed.path or parsed.query or parsed.fragment
            or (parsed.scheme != "https" and not (local and parsed.scheme == "http"))):
        raise RuntimeError("Expected an exact HTTPS dashboard origin.")

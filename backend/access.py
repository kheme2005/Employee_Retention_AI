"""Authorize one anonymous, passkey or read-only recovery workspace."""

import hashlib
import os
import re
import secrets
from typing import Annotated

from fastapi import Depends, HTTPException, Path, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

RecordId = Annotated[int, Path(gt=0, le=9223372036854775807)]
bearer = HTTPBearer(auto_error=False)


def record_workspace(
    request: Request,
    response: Response,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> str:
    """A random browser token grants access only to rows saved under its digest."""
    response.headers["Cache-Control"] = "no-store"
    token = credentials.credentials if credentials else ""
    if re.fullmatch(r"session_[0-9a-f]{64}", token):
        from backend.passkeys import session_workspace
        return session_workspace(token)
    if re.fullmatch(r"demo_[0-9a-f]{64}", token):
        return hashlib.sha256(token.encode()).hexdigest()

    # Never assign historical, unowned records to the first visitor.
    key = os.getenv("RETAINAI_LEGACY_KEY", "")
    if re.fullmatch(r"[0-9a-f]{64}", key) and secrets.compare_digest(token.encode(), key.encode()):
        if request.method != "GET":
            raise HTTPException(403, "Legacy recovery is read only.")
        return "legacy"
    raise HTTPException(401, "Workspace credentials required.", headers={"WWW-Authenticate": "Bearer"})


Workspace = Annotated[str, Depends(record_workspace)]

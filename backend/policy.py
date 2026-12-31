"""Workspace thresholds in whole percentage points. Never round probabilities for decisions."""

from contextlib import closing
from typing import Annotated
from fastapi import Depends, Request, Response, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from backend.access import bearer, record_workspace
from backend.database import get_connection
from backend.activity import sql

DEFAULT = (30, 60)


def thresholds(owner, db=None):
    if not owner or owner == "legacy":
        return DEFAULT
    if db is None:
        with closing(get_connection()) as connection:
            return thresholds(owner, connection)
    row = sql(db, "SELECT medium,high FROM risk_policy WHERE workspace_id=?", owner).fetchone()
    return (row["medium"], row["high"]) if row else DEFAULT


def optional_policy(
    request: Request,
    response: Response,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
):
    if not credentials:
        return DEFAULT
    return thresholds(record_workspace(request, response, credentials))


Policy = Annotated[tuple, Depends(optional_policy)]

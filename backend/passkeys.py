"""Optional passwordless accounts for the single-process demo API."""

from contextlib import closing
import hashlib
import json
import secrets
from threading import Lock
import os
from time import monotonic, time
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Request, Response, Header, HTTPException
from pydantic import BaseModel, Field
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from backend.database import get_connection, placeholder
from backend.activity import log
from backend.origins import ALLOWED_ORIGINS

router = APIRouter(prefix="/api/auth", tags=["Passkeys"])
SESSION_SECONDS = 1800
VERIFY = UserVerificationRequirement.REQUIRED
# The deployed Uvicorn command has one worker. Only short-lived challenges stay in memory.
_lock = Lock()
_challenges = {}
COOKIE = "__Host-retainai" if os.getenv("RENDER") else "retainai_local"


def _issue(store, value, ttl, prefix=""):
    token = prefix + secrets.token_hex(32)
    with _lock:
        now = monotonic()
        for key in [key for key, (until, _) in store.items() if until <= now]:
            del store[key]
        if len(store) >= 1024:
            raise HTTPException(429, "Please try again later.")
        store[hashlib.sha256(token.encode()).digest()] = (now + ttl, value)
    return token


def _lookup(store, token, consume=False):
    digest = hashlib.sha256(token.encode()).digest()
    with _lock:
        item = store.pop(digest, None) if consume else store.get(digest)
    if not item or item[0] <= monotonic():
        raise HTTPException(401, "Sign in again with your passkey.")
    return item[1]


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def lookup_session(token):
    mark = placeholder()
    with closing(get_connection()) as db:
        row = db.execute(
            f"SELECT * FROM login_sessions WHERE digest={mark} AND expires>{mark}",
            (digest(token), int(time())),
        ).fetchone()
    if not row:
        raise HTTPException(401, "Session expired. Sign in again.")
    return row


def session_workspace(token):
    return lookup_session(token)["workspace_id"]


@router.post("/resume")
def resume(request: Request, origin: str = Header("")):
    _origin(origin)
    token = request.cookies.get(COOKIE, "")
    if not token:
        return {"active": False}
    try:
        row = lookup_session(token)
    except HTTPException:
        return {"active": False}
    if row["origin"] != origin:
        raise HTTPException(403, "Sign-in origin changed.")
    return {"active": True, "token": token, "expires_in": max(0, row["expires"] - int(time()))}


@router.post("/logout")
def logout(response: Response, authorization: str = Header("")):
    if not authorization.startswith("Bearer session_"):
        raise HTTPException(401, "Private session required.")
    with closing(get_connection()) as db:
        old = db.execute(
            f"DELETE FROM login_sessions WHERE digest={placeholder()} RETURNING workspace_id",
            (digest(authorization[7:]),),
        ).fetchone()
        if old:
            log(db, old["workspace_id"], "Security", "Signed out")
        db.commit()
    response.delete_cookie(
        COOKIE,
        secure=bool(os.getenv("RENDER")),
        httponly=True,
        samesite="none" if os.getenv("RENDER") else "strict",
    )
    return {"message": "Signed out."}


class Options(BaseModel):
    action: Literal["register", "login", "link"]


class Proof(BaseModel):
    ticket: str = Field(pattern="^[a-f0-9]{64}$")
    credential: dict


def _origin(origin):
    if not origin or origin not in ALLOWED_ORIGINS:
        raise HTTPException(403, "Unrecognized sign-in origin.")
    return urlsplit(origin).hostname


@router.post("/options")
def options(request: Options, origin: str = Header(""), authorization: str = Header("")):
    rp = _origin(origin)
    workspace = "user_" + secrets.token_hex(24)
    if request.action == "link":
        workspace = authorized_session(authorization, origin)
    if request.action in ("link", "register"):
        opts = generate_registration_options(
            rp_id=rp,
            rp_name="RetainAI",
            user_id=workspace.encode(),
            user_name="RetainAI " + workspace[-8:],
            authenticator_selection=AuthenticatorSelectionCriteria(
                resident_key=ResidentKeyRequirement.REQUIRED,
                require_resident_key=True,
                user_verification=VERIFY,
            ),
        )
    else:
        opts = generate_authentication_options(rp_id=rp, user_verification=VERIFY)
    ticket = _issue(_challenges, (request.action, origin, opts.challenge, workspace), 120)
    return {"ticket": ticket, "publicKey": json.loads(options_to_json(opts))}


@router.post("/verify")
def verify(proof: Proof, response: Response, origin: str = Header(""), authorization: str = Header("")):
    rp = _origin(origin)
    action, issued_to, challenge, workspace = _lookup(_challenges, proof.ticket, consume=True)
    if issued_to != origin:
        raise HTTPException(403, "Sign-in origin changed.")
    invalid = HTTPException(401, "Unable to verify this passkey.")
    params = dict(
        credential=proof.credential,
        expected_origin=origin,
        expected_rp_id=rp,
        expected_challenge=challenge,
        require_user_verification=True,
    )
    mark = placeholder()
    with closing(get_connection()) as db:
        if action in ("register", "link"):
            if action == "link" and authorized_session(authorization, origin) != workspace:
                raise invalid
            try:
                result = verify_registration_response(**params)
            except Exception:
                raise invalid from None
            if action == "register":
                db.execute(f"INSERT INTO accounts(workspace_id) VALUES ({mark})", (workspace,))
            inserted = db.execute(
                f"""INSERT INTO passkeys
                (credential_id, public_key, sign_count, workspace_id)
                VALUES ({mark}, {mark}, {mark}, {mark}) ON CONFLICT DO NOTHING""",
                (
                    bytes_to_base64url(result.credential_id),
                    bytes_to_base64url(result.credential_public_key),
                    result.sign_count,
                    workspace,
                ),
            )
            if not inserted.rowcount:
                raise invalid
        else:
            credential_id = proof.credential.get("id")
            if not isinstance(credential_id, str) or len(credential_id) > 2048:
                raise invalid
            row = db.execute(
                f"SELECT * FROM passkeys WHERE credential_id={mark}", (credential_id,)
            ).fetchone()
            if not row:
                raise invalid
            workspace = row["workspace_id"]
            try:
                result = verify_authentication_response(
                    **params,
                    credential_public_key=base64url_to_bytes(row["public_key"]),
                    credential_current_sign_count=row["sign_count"],
                )
                if base64url_to_bytes(proof.credential["response"]["userHandle"]) != workspace.encode():
                    raise ValueError()
            except Exception:
                raise invalid from None
            if result.new_sign_count:
                updated = db.execute(
                    f"""UPDATE passkeys SET sign_count={mark}
                    WHERE credential_id={mark} AND sign_count={mark}""",
                    (result.new_sign_count, credential_id, row["sign_count"]),
                )
                if not updated.rowcount:
                    raise invalid
        if action == "link":
            log(db, workspace, "Security", "Passkey added")
            db.commit()
            return {"message": "Passkey added."}
        return issue_session(
            db,
            workspace,
            origin,
            response,
            "Passkey registered" if action == "register" else "Signed in with passkey",
        )


def authorized_session(authorization, origin):
    _origin(origin)
    if not authorization.startswith("Bearer session_"):
        raise HTTPException(401, "Sign in to manage account methods.")
    row = lookup_session(authorization[7:])
    if row["origin"] != origin:
        raise HTTPException(403, "Invalid session origin.")
    return row["workspace_id"]


def issue_session(db, workspace, origin, response, action):
    mark = placeholder()
    log(db, workspace, "Security", action)
    token = "session_" + secrets.token_hex(32)
    now = int(time())
    db.execute(f"DELETE FROM login_sessions WHERE expires <= {mark}", (now,))
    db.execute(
        f"INSERT INTO login_sessions(digest,workspace_id,expires,origin) VALUES ({mark},{mark},{mark},{mark})",
        (digest(token), workspace, now + SESSION_SECONDS, origin),
    )
    db.commit()
    hosted = bool(os.getenv("RENDER"))
    response.set_cookie(
        COOKIE,
        token,
        max_age=SESSION_SECONDS,
        httponly=True,
        secure=hosted,
        samesite="none" if hosted else "strict",
    )
    return {"token": token, "expires_in": SESSION_SECONDS}

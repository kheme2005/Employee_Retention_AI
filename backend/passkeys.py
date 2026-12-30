"""Optional passwordless accounts for the single-process demo API."""
from contextlib import closing
import hashlib
import json
import secrets
from threading import Lock
from time import monotonic
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
from webauthn import (
    generate_authentication_options, generate_registration_options, options_to_json,
    verify_authentication_response, verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria, ResidentKeyRequirement, UserVerificationRequirement,
)

from backend.database import get_connection, placeholder
from backend.origins import ALLOWED_ORIGINS

router = APIRouter(prefix="/api/auth", tags=["Passkeys"])
SESSION_SECONDS = 1800
VERIFY = UserVerificationRequirement.REQUIRED
# The deployed Uvicorn command has one worker. Restarts invalidate both stores.
_lock = Lock()
_challenges = {}
_sessions = {}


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


def session_workspace(token):
    return _lookup(_sessions, token)


@router.post("/logout")
def logout(authorization: str = Header("")):
    if not authorization.startswith("Bearer session_"):
        raise HTTPException(401, "Passkey session required.")
    _lookup(_sessions, authorization[7:], consume=True)
    return {"message": "Signed out."}


class Options(BaseModel):
    action: Literal["register", "login"]


class Proof(BaseModel):
    ticket: str = Field(pattern="^[a-f0-9]{64}$")
    credential: dict


def _origin(origin):
    if not origin or origin not in ALLOWED_ORIGINS:
        raise HTTPException(403, "Unrecognized sign-in origin.")
    return urlsplit(origin).hostname


@router.post("/options")
def options(request: Options, origin: str = Header("")):
    rp = _origin(origin)
    workspace = "user_" + secrets.token_hex(24)
    if request.action == "register":
        opts = generate_registration_options(
            rp_id=rp, rp_name="RetainAI", user_id=workspace.encode(),
            user_name="RetainAI " + workspace[-8:],
            authenticator_selection=AuthenticatorSelectionCriteria(
                resident_key=ResidentKeyRequirement.REQUIRED,
                require_resident_key=True, user_verification=VERIFY,
            ),
        )
    else:
        opts = generate_authentication_options(rp_id=rp, user_verification=VERIFY)
    ticket = _issue(_challenges, (request.action, origin, opts.challenge, workspace), 120)
    return {"ticket": ticket, "publicKey": json.loads(options_to_json(opts))}


@router.post("/verify")
def verify(proof: Proof, origin: str = Header("")):
    rp = _origin(origin)
    action, issued_to, challenge, workspace = _lookup(_challenges, proof.ticket, consume=True)
    if issued_to != origin:
        raise HTTPException(403, "Sign-in origin changed.")
    invalid = HTTPException(401, "Unable to verify this passkey.")
    params = dict(credential=proof.credential, expected_origin=origin,
                  expected_rp_id=rp, expected_challenge=challenge, require_user_verification=True)
    mark = placeholder()
    with closing(get_connection()) as db:
        if action == "register":
            try:
                result = verify_registration_response(**params)
            except Exception:
                raise invalid from None
            inserted = db.execute(f"""INSERT INTO passkeys
                (credential_id, public_key, sign_count, workspace_id)
                VALUES ({mark}, {mark}, {mark}, {mark}) ON CONFLICT DO NOTHING""",
                (bytes_to_base64url(result.credential_id), bytes_to_base64url(result.credential_public_key),
                 result.sign_count, workspace))
            if not inserted.rowcount:
                raise invalid
        else:
            credential_id = proof.credential.get("id")
            if not isinstance(credential_id, str) or len(credential_id) > 2048:
                raise invalid
            row = db.execute(f"SELECT * FROM passkeys WHERE credential_id={mark}", (credential_id,)).fetchone()
            if not row:
                raise invalid
            workspace = row["workspace_id"]
            try:
                result = verify_authentication_response(
                    **params, credential_public_key=base64url_to_bytes(row["public_key"]),
                    credential_current_sign_count=row["sign_count"],
                )
                if base64url_to_bytes(proof.credential["response"]["userHandle"]) != workspace.encode():
                    raise ValueError()
            except Exception:
                raise invalid from None
            if result.new_sign_count:
                updated = db.execute(f"""UPDATE passkeys SET sign_count={mark}
                    WHERE credential_id={mark} AND sign_count={mark}""",
                    (result.new_sign_count, credential_id, row["sign_count"]))
                if not updated.rowcount:
                    raise invalid
        db.commit()
    return {"token": _issue(_sessions, workspace, SESSION_SECONDS, "session_"),
            "expires_in": SESSION_SECONDS}

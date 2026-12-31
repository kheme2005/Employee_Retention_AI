"""Verified email and Google identities share the existing server-side sessions."""

import hmac
import re
import secrets
from contextlib import closing
from backend import auth_mail
from threading import BoundedSemaphore, Lock
from time import time, monotonic
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from email_validator import validate_email, EmailNotValidError
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Response
from pydantic import BaseModel, Field, SecretStr
from backend.activity import log, sql
from backend.database import get_connection
from backend.passkeys import _origin, _issue, _lookup, digest, issue_session, authorized_session

router = APIRouter(prefix="/api/auth", tags=["Accounts"])
_hash = PasswordHasher(memory_cost=32768, parallelism=1, time_cost=3)
_dummy = _hash.hash(secrets.token_urlsafe(32))
_capacity = BoundedSemaphore(2)
_limits = {}
_guard = Lock()
_nonces = {}
_code_key = secrets.token_bytes(32)


def google_client():
    # Never reflect an accidentally pasted client secret or mail key to browsers.
    value = auth_mail.settings()["GOOGLE_CLIENT_ID"]
    return value if re.fullmatch(r"[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com", value) else ""


def code_digest(email, purpose, owner, code):
    # Bind the short-lived code to this worker, mailbox, operation and workspace.
    data = "\0".join((email, purpose, owner, code)).encode()
    return hmac.digest(_code_key, data, "sha256").hex()


def limit(key, cap, seconds):
    now = monotonic()
    with _guard:
        if len(_limits) >= 4096:
            for k in [k for k, v in _limits.items() if v[1] <= now]:
                del _limits[k]
        count, end = _limits.get(key, (0, now + seconds))
        if now >= end:
            count, end = 0, now + seconds
        if count >= cap or (key not in _limits and len(_limits) >= 4096):
            raise HTTPException(
                429,
                "Too many requests. Please wait and try again.",
                headers={"Retry-After": str(max(1, int(end - now) + 1))},
            )
        _limits[key] = (count + 1, end)


def email_key(value):
    try:
        return validate_email(
            value, check_deliverability=False, allow_smtputf8=False
        ).normalized.casefold()
    except EmailNotValidError:
        raise HTTPException(422, "Enter a valid email address.") from None


def new_workspace():
    return "user_" + secrets.token_hex(24)


def password(value, encoded=None):
    raw = value.get_secret_value()
    if not 15 <= len(raw) <= 128 or not raw.strip():
        raise HTTPException(422, "Use a password of 15 to 128 characters.")
    if not _capacity.acquire(timeout=3):
        raise HTTPException(429, "Please try again shortly.")
    try:
        if encoded is None:
            return _hash.hash(raw)
        try:
            return _hash.verify(encoded, raw)
        except VerificationError:
            return False
    finally:
        _capacity.release()


class Credentials(BaseModel):
    email: str = Field(max_length=254)
    password: SecretStr


class CodeRequest(BaseModel):
    email: str = Field(max_length=254)
    purpose: Literal["register", "reset", "link"]


class Confirm(CodeRequest):
    code: str = Field(pattern=r"^[0-9]{12}$")
    password: SecretStr


def deliver(recipient, purpose, owner, code):
    if not auth_mail.deliver(recipient, purpose, code):
        with closing(get_connection()) as db:
            sql(db, "DELETE FROM email_challenges WHERE email=? AND digest=?",
                recipient, code_digest(recipient, purpose, owner, code))
            db.commit()


@router.get("/providers")
def providers():
    config = auth_mail.settings()
    return dict(mail=bool(auth_mail.provider(config)), google=google_client(),
                mailUnavailable=auth_mail.unavailable())


@router.post("/code")
def request_code(
    body: CodeRequest, tasks: BackgroundTasks, origin: str = Header(""), authorization: str = Header("")
):
    _origin(origin)
    owner = authorized_session(authorization, origin) if body.purpose == "link" else ""
    email = email_key(body.email)
    config = auth_mail.settings()
    if not auth_mail.provider(config):
        raise HTTPException(
            503, "Email delivery is not configured. Use a passkey or continue as a guest."
        )
    if not auth_mail.permitted(email, config):
        raise HTTPException(403, "Local mail is limited to the approved test inbox.")
    if auth_mail.unavailable():
        raise HTTPException(503, "Email service temporarily unavailable. Try again in a minute.")
    limit(("resend", digest(email), body.purpose), 1, 60)
    limit(("mail", digest(email)), 4, 900)
    with closing(get_connection()) as db:
        existing = sql(db, "SELECT workspace_id FROM accounts WHERE email=?", email).fetchone()
        # A new account is created only after proving mailbox control.
        if bool(existing) == (body.purpose == "reset"):
            code = f"{secrets.randbelow(10**12):012d}"
            sql(db, "DELETE FROM email_challenges WHERE expires<=?", int(time()))
            sql(
                db,
                """INSERT INTO email_challenges VALUES (?,?,?,?,?)
                ON CONFLICT(email,purpose,workspace_id) DO UPDATE SET digest=excluded.digest,expires=excluded.expires""",
                email,
                body.purpose,
                owner,
                code_digest(email, body.purpose, owner, code),
                int(time()) + 600,
            )
            db.commit()
            tasks.add_task(deliver, email, body.purpose, owner, code)
    return {"message": "If eligible, check your inbox and spam folder for a code. Only the latest code works."}


@router.post("/confirm")
def confirm(
    body: Confirm, response: Response, tasks: BackgroundTasks, origin: str = Header(""), authorization: str = Header("")
):
    _origin(origin)
    owner = authorized_session(authorization, origin) if body.purpose == "link" else ""
    email = email_key(body.email)
    limit(("verify", digest(email)), 8, 600)
    with closing(get_connection()) as db:
        consumed = sql(
            db,
            """DELETE FROM email_challenges WHERE email=? AND purpose=? AND workspace_id=?
            AND digest=? AND expires>?""",
            email,
            body.purpose,
            owner,
            code_digest(email, body.purpose, owner, body.code),
            int(time()),
        )
        if not consumed.rowcount:
            raise HTTPException(400, "Invalid or expired code. Request a new code.")
        encoded = password(body.password)
        if body.purpose == "register":
            owner = new_workspace()
            if not sql(
                db,
                "INSERT INTO accounts(workspace_id,email,password_hash) VALUES (?,?,?) ON CONFLICT DO NOTHING",
                owner,
                email,
                encoded,
            ).rowcount:
                raise HTTPException(409, "Sign in or request recovery.")
            return issue_session(db, owner, origin, response, "Email verified and account created")
        if body.purpose == "link":
            if not sql(
                db,
                "UPDATE accounts SET email=?,password_hash=? WHERE workspace_id=? AND email IS NULL",
                email,
                encoded,
                owner,
            ).rowcount:
                raise HTTPException(409, "Account already has an email method.")
            log(db, owner, "Security", "Verified email sign-in added")
            db.commit()
            return {"message": "Email sign-in added."}
        row = sql(
            db,
            "UPDATE accounts SET password_hash=? WHERE email=? RETURNING workspace_id",
            encoded,
            email,
        ).fetchone()
        if not row:
            raise HTTPException(400, "Request another code.")
        owner = row["workspace_id"]
        sql(db, "DELETE FROM login_sessions WHERE workspace_id=?", owner)
        log(db, owner, "Security", "Password reset and sessions revoked")
        db.commit()
        tasks.add_task(auth_mail.deliver, email, "changed")
        return {"message": "Password changed. Sign in again."}


@router.post("/login")
def login(body: Credentials, response: Response, origin: str = Header("")):
    _origin(origin)
    email = email_key(body.email)
    limit(("login", digest(email)), 10, 600)
    with closing(get_connection()) as db:
        row = sql(db, "SELECT workspace_id,password_hash FROM accounts WHERE email=?", email).fetchone()
        encoded = row["password_hash"] if row else None
        valid = password(body.password, encoded or _dummy)
        if not valid or not encoded:
            if row:
                log(db, row["workspace_id"], "Security", "Unsuccessful password sign-in")
                db.commit()
            raise HTTPException(401, "Email or password incorrect.")
        # Recheck the stored hash under a write lock so concurrent resets revoke this login too.
        if not sql(
            db,
            "UPDATE accounts SET password_hash=? WHERE workspace_id=? AND password_hash=?",
            password(body.password) if _hash.check_needs_rehash(encoded) else encoded,
            row["workspace_id"],
            encoded,
        ).rowcount:
            raise HTTPException(401, "Please sign in again.")
        return issue_session(db, row["workspace_id"], origin, response, "Signed in with password")


@router.post("/google-options")
def google_options(origin: str = Header(""), authorization: str = Header("")):
    _origin(origin)
    if not google_client():
        raise HTTPException(503, "Google sign-in is not configured.")
    owner = authorized_session(authorization, origin) if authorization else None
    return {"nonce": _issue(_nonces, (origin, owner, google_client()), 300)}


class GoogleProof(BaseModel):
    nonce: str = Field(pattern=r"^[a-f0-9]{64}$")
    credential: SecretStr


def google_identity(body, client):
    from google.auth.transport.requests import Request
    from google.oauth2 import id_token

    from google.auth.exceptions import TransportError

    def fetch_keys(url, **kwargs):
        return Request()(url, **{**kwargs, "timeout": 6})

    try:
        claims = id_token.verify_oauth2_token(body.credential.get_secret_value(), fetch_keys, client)
        if (
            claims.get("nonce") != body.nonce
            or not isinstance(claims.get("sub"), str) or not claims["sub"]
            or claims.get("email_verified") is not True
        ):
            raise ValueError()
        return claims["sub"], email_key(claims["email"])
    except TransportError:
        raise HTTPException(503, "Google verification is temporarily unavailable. Try again.") from None
    except Exception:
        raise HTTPException(401, "Google sign-in failed. Please try again.") from None


@router.post("/google")
def google(
    body: GoogleProof, response: Response, origin: str = Header(""), authorization: str = Header("")
):
    _origin(origin)
    if not google_client():
        raise HTTPException(503, "Google sign-in is not configured.")
    owner = authorized_session(authorization, origin) if authorization else None
    client = google_client()
    try:
        context = _lookup(_nonces, body.nonce, consume=True)
    except HTTPException:
        raise HTTPException(401, "Google request expired or already used. Refresh Google sign-in.") from None
    if not client or context != (origin, owner, client):
        raise HTTPException(403, "Sign-in context changed.")
    subject, email = google_identity(body, client)
    with closing(get_connection()) as db:
        row = sql(db, "SELECT workspace_id FROM accounts WHERE google_subject=?", subject).fetchone()
        if owner:
            if (
                row
                or not sql(
                    db,
                    "UPDATE accounts SET google_subject=? WHERE workspace_id=? AND google_subject IS NULL",
                    subject,
                    owner,
                ).rowcount
            ):
                raise HTTPException(409, "Google account already linked.")
            log(db, owner, "Security", "Google sign-in linked")
            db.commit()
            return {"message": "Google sign-in linked."}
        if row:
            owner = row["workspace_id"]
        else:
            owner = new_workspace()
            if not sql(
                db,
                "INSERT INTO accounts(workspace_id,google_subject) VALUES (?,?) ON CONFLICT DO NOTHING",
                owner,
                subject,
            ).rowcount:
                raise HTTPException(409, "Sign in again.")
            if sql(db, "SELECT workspace_id FROM accounts WHERE email=?", email).fetchone():
                raise HTTPException(
                    409, "Sign in with your existing method and link Google in My Account."
                )
        return issue_session(db, owner, origin, response, "Signed in with Google")


@router.post("/methods")
def methods(origin: str = Header(""), authorization: str = Header("")):
    owner = authorized_session(authorization, origin)
    with closing(get_connection()) as db:
        row = sql(db, "SELECT email,google_subject FROM accounts WHERE workspace_id=?", owner).fetchone()
        key = sql(db, "SELECT 1 FROM passkeys WHERE workspace_id=?", owner).fetchone()
        return dict(email=row["email"], google=bool(row["google_subject"]), passkey=bool(key))


@router.post("/revoke")
def revoke(origin: str = Header(""), authorization: str = Header("")):
    owner = authorized_session(authorization, origin)
    with closing(get_connection()) as db:
        sql(db, "DELETE FROM login_sessions WHERE workspace_id=?", owner)
        log(db, owner, "Security", "All sessions signed out")
        db.commit()
    return {"message": "All sessions signed out."}

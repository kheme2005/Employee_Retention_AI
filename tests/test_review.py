"""Isolated v1.1 account and scoring checks. No mail, Google or hosted DB calls."""

import os
from contextlib import closing
from pathlib import Path
import secrets
import tempfile
import unittest
from unittest.mock import patch
from uuid import uuid4

ORIGIN = "http://localhost:5173"


class Review(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if any(os.getenv(k) for k in ("DATABASE_URL", "RENDER", "RETAINAI_DATABASE_URL")):
            raise RuntimeError("Clear database variables before isolated checks")
        from backend import database

        if database.USE_POSTGRES:
            raise RuntimeError("Expected SQLite")
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        folder = Path(temp.name)
        override = patch.multiple(database, DATABASE_DIR=folder, DATABASE_PATH=folder / "review.sqlite3")
        override.start()
        cls.addClassCleanup(override.stop)
        database.migrate()

    def test_upgrade_preserves_v1_workspace_and_rolls_back(self):
        import sqlite3
        from backend import upgrade_002

        with closing(sqlite3.connect(":memory:")) as db:
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("CREATE TABLE passkeys(workspace_id TEXT PRIMARY KEY)")
            db.execute("INSERT INTO passkeys VALUES ('user_old')")
            for table in ("people", "login_sessions"):
                db.execute(f"CREATE TABLE {table} (workspace_id TEXT REFERENCES passkeys(workspace_id))")
                db.execute(f"INSERT INTO {table} VALUES ('user_old')")
            db.execute("CREATE TABLE risk_policy(dummy TEXT)")
            db.commit()
            db.execute("BEGIN IMMEDIATE")
            with self.assertRaises(sqlite3.OperationalError):
                upgrade_002.upgrade(db)
            db.rollback()
            self.assertEqual(db.execute("PRAGMA foreign_key_list(people)").fetchone()[2], "passkeys")
            db.execute("DROP TABLE risk_policy")
            upgrade_002.upgrade(db)
            upgrade_002.upgrade(db)
            self.assertFalse(db.execute("PRAGMA foreign_key_check").fetchall())
            self.assertEqual(db.execute("SELECT workspace_id FROM accounts").fetchone()[0], "user_old")
            self.assertEqual(
                db.execute("SELECT workspace_id FROM login_sessions").fetchone()[0], "user_old"
            )

    def test_mail_session(self):
        from fastapi import BackgroundTasks, Response, HTTPException
        from backend import accounts as a, passkeys

        email = "fictional@example.org"
        password = secrets.token_urlsafe(25)

        def code(purpose, password):
            tasks = BackgroundTasks()
            with patch.object(a.auth_mail, "provider", return_value="fake"), patch.object(a.auth_mail, "permitted", return_value=True):
                a.request_code(a.CodeRequest(email=email, purpose=purpose), tasks, ORIGIN, "")
            return a.Confirm(
                email=email, purpose=purpose, password=password, code=tasks.tasks[0].args[-1]
            )

        body = code("register", password)
        with self.assertRaises(HTTPException):
            a.confirm(body, Response(), BackgroundTasks(), "https://example.invalid", "")
        response = Response()
        token = a.confirm(body, response, BackgroundTasks(), ORIGIN, "")["token"]
        self.assertIn("HttpOnly", response.headers["set-cookie"])
        with self.assertRaises(HTTPException):
            a.confirm(body, Response(), BackgroundTasks(), ORIGIN, "")
        owner = passkeys.session_workspace(token)
        auth = a.Credentials(email=email, password=password)
        second = a.login(auth, Response(), ORIGIN)["token"]
        self.assertEqual(passkeys.session_workspace(second), owner)
        recovery = code("reset", secrets.token_urlsafe(25))
        notice = BackgroundTasks()
        a.confirm(recovery, Response(), notice, ORIGIN, "")
        self.assertEqual(notice.tasks[0].args, (email, "changed"))
        with self.assertRaises(HTTPException):
            a.confirm(recovery, Response(), BackgroundTasks(), ORIGIN, "")
        for old in (token, second):
            with self.assertRaises(HTTPException):
                passkeys.session_workspace(old)
        with self.assertRaises(HTTPException):
            a.login(auth, Response(), ORIGIN)
        token = a.login(a.Credentials(email=email, password=recovery.password), Response(), ORIGIN)[
            "token"
        ]
        self.assertEqual(passkeys.session_workspace(token), owner)
        a.revoke(ORIGIN, "Bearer " + token)
        with self.assertRaises(HTTPException):
            passkeys.session_workspace(token)

    def test_google_context_and_limit(self):
        from backend import accounts as a
        from fastapi import Response, HTTPException

        with (
            patch.object(a, "google_client", return_value="test-client"),
            patch("google.oauth2.id_token.verify_oauth2_token") as verifier,
        ):
            nonce = a.google_options(ORIGIN, "")["nonce"]
            body = a.GoogleProof(credential=secrets.token_urlsafe(), nonce=nonce)
            verifier.return_value = dict(
                nonce="bad", sub="synthetic", email_verified=True, email="fictional@example.org"
            )
            with self.assertRaises(HTTPException):
                a.google(body, Response(), ORIGIN, "")
            nonce = a.google_options(ORIGIN, "")["nonce"]
            body.nonce = nonce
            verifier.return_value.update(nonce=nonce, email="google-user@example.org")
            self.assertIn("token", a.google(body, Response(), ORIGIN, ""))
            with self.assertRaises(HTTPException):
                a.google(body, Response(), ORIGIN, "")
        a.limit("fixture", 1, 5)
        with self.assertRaises(HTTPException) as error:
            a.limit("fixture", 1, 5)
        self.assertEqual(error.exception.status_code, 429)

    def test_signed_google_login_and_isolation(self):
        # Use the installed verifier. Substitute only the test public key response.
        import time
        from fastapi import HTTPException, Response
        from backend import accounts as a, passkeys
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import rsa
        from google.auth import jwt, crypt

        key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        pub = key.public_key().public_bytes(
            serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
        )
        signer = crypt.RSASigner(key, "fixture")
        now = int(time.time())

        def attempt(auth="", **changes):
            nonce = a.google_options(ORIGIN, auth)["nonce"]
            data = dict(iss="https://accounts.google.com", aud="test-client", sub="synthetic-id",
                        email_verified=True, email="first@example.org", nonce=nonce,
                        iat=now - 60, exp=now + 120)
            data.update(changes)
            token = jwt.encode(signer, data).decode()
            return a.google(a.GoogleProof(credential=token, nonce=nonce), Response(), ORIGIN, auth)

        with (
            patch.object(a, "google_client", return_value="test-client"),
            patch("google.oauth2.id_token._fetch_certs", return_value={"fixture": pub}) as keys,
        ):
            for changes in [dict(aud="other"), dict(iss="wrong"), dict(exp=now - 30),
                            dict(email_verified=False), dict(nonce="wrong")]:
                with self.assertRaises(HTTPException):
                    attempt(**changes)
            other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
            keys.return_value = {"fixture": other.public_key().public_bytes(
                serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo)}
            with self.assertRaises(HTTPException):
                attempt()
            keys.return_value = {"fixture": pub}
            first = attempt()["token"]
            owner = passkeys.session_workspace(first)
            again = attempt(email="changed@example.org")["token"]
            self.assertEqual(owner, passkeys.session_workspace(again))
            second = attempt(sub="another", email="second@example.org")["token"]
            self.assertNotEqual(owner, passkeys.session_workspace(second))
            with self.assertRaises(HTTPException):
                attempt(auth="Bearer " + second)
            passkeys.logout(Response(), "Bearer " + first)
            with self.assertRaises(HTTPException):
                passkeys.session_workspace(first)
            self.assertEqual(owner, passkeys.session_workspace(again))

    def test_challenge_cooldown_expiry_failure(self):
        from fastapi import BackgroundTasks, HTTPException, Response
        from backend import accounts as a
        from backend.database import get_connection
        from time import time, monotonic

        email = "resend@example.org"
        body = a.CodeRequest(email=email, purpose="register")
        def send():
            tasks = BackgroundTasks()
            a.request_code(body, tasks, ORIGIN, "")
            return a.Confirm(**body.model_dump(), password=secrets.token_urlsafe(24),
                             code=tasks.tasks[0].args[-1])

        with (patch.object(a.auth_mail, "provider", return_value="fake"),
              patch.object(a.auth_mail, "permitted", return_value=True)):
            old = send()
            with self.assertRaises(HTTPException) as err:
                send()
            self.assertEqual(err.exception.status_code, 429)
            with patch.object(a, "monotonic", return_value=monotonic()+61):
                current = send()
            with self.assertRaises(HTTPException):
                a.confirm(old, Response(), BackgroundTasks(), ORIGIN, "")
            with patch.object(a, "time", return_value=time()+601), self.assertRaises(HTTPException):
                a.confirm(current, Response(), BackgroundTasks(), ORIGIN, "")
            with patch.object(a.auth_mail, "deliver", return_value=False):
                a.deliver(email, "register", "", current.code)
            with closing(get_connection()) as db:
                self.assertFalse(db.execute(
                    "SELECT 1 FROM email_challenges WHERE email=?", (email,)
                ).fetchone())

    def test_policy_activity(self):
        from backend import workforce as w, history, main, activity, followups
        from backend.scoring import EmployeeInput, result_fields
        from fastapi import HTTPException

        a, b = "demo-a", "demo-b"
        data = EmployeeInput(**w.benchmark()[0]["employee_data"])
        with self.assertRaises(HTTPException):
            w.set_policy(w.RiskPolicy(medium=70, high=60), a)
        w.set_policy(w.RiskPolicy(medium=75, high=90), a)
        limits = tuple(w.workspace(a)["thresholds"])
        self.assertEqual(w.workspace(b)["thresholds"], (30, 60))
        result = main.predict_employee(data, limits)
        self.assertEqual(result["risk_level"], "Medium")
        self.assertEqual(
            result["attrition_probability"], main.predict_employee(data)["attrition_probability"]
        )
        self.assertEqual(result_fields(0.8999999, limits)["risk_level"], "Medium")
        history.save_prediction(history.HistoryInput(employee_data=data, **result), a)
        scenario = followups.scenario(
            followups.Scenario(name="Example", employee_data=data, changes={}, request_id=uuid4()), a
        )
        self.assertEqual(scenario["original"]["risk_level"], "Medium")
        w.set_policy(w.RiskPolicy(medium=30, high=60), a)
        row = history.get_predictions(a, "", "All")["records"][0]
        self.assertEqual(
            (row["medium_threshold"], row["threshold"], row["risk_category"]), (75, 90, "Medium Risk")
        )
        self.assertEqual(activity.feed(b, "", "", 1)["total"], 0)
        self.assertEqual(activity.feed(a, "updated", "Settings", 1)["total"], 2)
        self.assertEqual(activity.trends(a)["risk"][0]["n"], 1)
        self.assertFalse(activity.trends(b)["risk"])


class Startup(unittest.IsolatedAsyncioTestCase):
    @classmethod
    def setUpClass(cls):
        from backend import main

        cls.main = main

    async def test_storage_and_spreadsheets_ready_before_serving(self):
        from threading import Barrier

        main = self.main
        # Neither task can complete until both have started. No live connections.
        ready = Barrier(2, timeout=5)
        with (
            patch.object(main, "USE_POSTGRES", True),
            patch.object(main, "prepare_storage", side_effect=ready.wait),
            patch.object(main, "import_module", side_effect=lambda name: ready.wait()) as load,
        ):
            async with main.lifespan(main.app):
                load.assert_called_once_with("backend.sheets")
                self.assertEqual(ready.n_waiting, 0)

    async def test_unavailable_storage_still_blocks_startup(self):
        main = self.main
        with (
            patch.object(main, "USE_POSTGRES", True),
            patch.object(main, "prepare_storage", side_effect=OSError) as prepare,
            patch.object(main, "import_module") as load,
            patch.object(main.asyncio, "sleep") as pause,
        ):
            with self.assertRaisesRegex(RuntimeError, "Storage unavailable"):
                async with main.lifespan(main.app):
                    self.fail("Must not serve with unavailable storage")
            self.assertEqual(prepare.call_count, 3)
            self.assertEqual([call.args[0] for call in pause.await_args_list], [1, 2])
            load.assert_called_once_with("backend.sheets")

    async def test_local_startup_requires_spreadsheet_engine_before_sqlite(self):
        main = self.main
        with (
            patch.object(main, "USE_POSTGRES", False),
            patch.object(main, "import_module", side_effect=ImportError),
            patch.object(main, "prepare_storage") as prepare,
        ):
            with self.assertRaises(ImportError):
                async with main.lifespan(main.app):
                    self.fail("Missing spreadsheet engine")
            prepare.assert_not_called()

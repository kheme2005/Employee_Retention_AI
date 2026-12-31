"""Black-box checks on a disposable SQLite copy. No application is imported in this process."""
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from uuid import uuid4


class WorkspaceAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1]
        temporary = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temporary.cleanup)
        dest = Path(temporary.name)
        for source in [*root.glob("backend/*.py"), root / "src/employee_features.py",
                       root / "models/best_model_react.pkl", root / "data/processed/feature_engineered_data.csv"]:
            target = dest / source.relative_to(root)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)

        # Simulate a table that predates input snapshots and workspace support.
        (dest / "database").mkdir()
        db = sqlite3.connect(dest / "database/employee_history.db")
        db.execute("CREATE TABLE prediction_history(id INTEGER PRIMARY KEY, risk_category TEXT)")
        db.execute("INSERT INTO prediction_history VALUES (1, 'High Risk')")
        db.commit()
        db.close()
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            cls.port = sock.getsockname()[1]
        cls.owner = secrets.token_hex(32)
        env = dict(os.environ, DATABASE_URL="", FRONTEND_URL="", RENDER="", PYTHONPATH=str(dest),
                   RETAINAI_LEGACY_KEY=cls.owner)
        server = subprocess.Popen(
            [sys.executable, "-B", "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1",
             "--port", str(cls.port), "--no-access-log", "--log-level", "warning"],
            cwd=dest, env=env,
        )
        cls.addClassCleanup(server.wait, timeout=10)
        cls.addClassCleanup(server.terminate)
        for _ in range(150):
            if server.poll() is not None:
                raise RuntimeError("Temporary server exited early")
            try:
                socket.create_connection(("127.0.0.1", cls.port), 1).close()
                return
            except OSError:
                time.sleep(.2)
        raise RuntimeError("Temporary API did not start")

    def call(self, path, status=200, method="GET", token=None, body=None, **headers):
        if token:
            headers["Authorization"] = "Bearer " + token
        if body is not None:
            headers["Content-Type"] = "application/json"
        client = HTTPConnection("127.0.0.1", self.port, timeout=20)
        try:
            client.request(method, path, None if body is None else json.dumps(body), headers)
            response = client.getresponse()
            self.assertEqual(response.status, status, f"{method} {path}")
            if method == "OPTIONS":
                return response.getheader("Access-Control-Allow-Origin")
            if token and status == 200:
                self.assertEqual(response.getheader("Cache-Control"), "no-store")
            result = json.loads(response.read())
            self.assertNotIn("workspace_id", str(result))
            return result
        finally:
            client.close()

    def test_production_fails_closed(self):
        # No socket or connection in these import-only configuration checks.
        script = """
from backend.origins import ALLOWED_ORIGINS
from backend.database import DATABASE_URL
assert ALLOWED_ORIGINS == ['https://example.invalid']
assert DATABASE_URL == 'new-target'
"""
        env = dict(os.environ, RENDER="true", FRONTEND_URL="https://example.invalid",
                   DATABASE_URL="old-target", RETAINAI_DATABASE_URL="v1-only",
                   RETAINAI_V11_DATABASE_URL="new-target")
        root = Path(__file__).resolve().parents[1]
        for change, expected in [({}, True), ({"RETAINAI_V11_DATABASE_URL": ""}, False),
                                 ({"FRONTEND_URL": "*"}, False), ({"FRONTEND_URL": ""}, False)]:
            result = subprocess.run([sys.executable, "-B", "-c", script], cwd=root, env=env | change,
                                    stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            self.assertEqual(result.returncode == 0, expected)

    def test_credentials_and_origin(self):
        for path in ("/api/history", "/api/retention-plans"):
            self.call(path, 401)
            self.call(path, 401, token="invalid")
            self.call(path, 401, "POST", body={})
            self.call(path + "/1", 401, "DELETE")
        self.call("/api/history", 401, "DELETE")
        self.call("/api/retention-plans/1", 401, "PATCH", body={"status": "Completed"})
        self.call("/api/retention-plans/manual", 401, "POST", body={})
        for origin, status in [("http://localhost:5173", 200), ("https://untrusted.invalid", 400)]:
            allowed = self.call("/api/history", status, "OPTIONS", Origin=origin, **{
                "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization"})
            self.assertEqual(allowed, origin if status == 200 else None)

    def test_browser_isolation_and_legacy(self):
        first, second = ["demo_" + secrets.token_hex(32) for _ in range(2)]
        history, plans = "/api/history", "/api/retention-plans"
        legacy = self.call(history, token=self.owner)["records"]
        self.assertEqual(len(legacy), 1)
        self.assertEqual(legacy[0]["employee_data"], {})
        data = self.call("/api/simulator/employee/1")["employee_data"]
        result = self.call("/api/predict", method="POST", body=data)
        self.assertEqual(result["attrition_probability"], 78.75)
        self.assertEqual(result["threshold"], 60)
        record = self.call(history, 200, "POST", first, dict(result, employee_data=data))
        draft = dict(employee_data=data, request_id=str(uuid4()), notes="Fictional test")
        plan = self.call(plans + "/manual", 200, "POST", first, draft)
        self.assertEqual(self.call(plans + "/manual", 200, "POST", first, draft), plan)
        for path in [history, plans]:
            self.assertEqual(self.call(path, token=second)["total"], 0)
            self.assertEqual(self.call(path, token=first)["total"], 1)
        self.call(history + "/" + str(record["id"]), 404, "DELETE", second)
        item = plans + "/" + str(plan["id"])
        self.call(item, 404, "PATCH", second, {"notes": "different"})
        self.call(item, 404, "DELETE", second)
        self.call(history, 400, "DELETE", first)
        confirm = {"X-Confirm-Clear": "history"}
        self.call(history, 200, "DELETE", second, **confirm)
        self.assertEqual(self.call(history, token=first)["total"], 1)
        self.call(history, 200, "DELETE", first, **confirm)
        self.assertEqual(self.call(history, token=first)["total"], 0)
        self.assertEqual(self.call(history, token=self.owner)["records"], legacy)

    def test_passkey_protocol_and_upgrade(self):
        origin = "http://localhost:5173"
        opts = "/api/auth/options"
        self.call(opts, 403, "POST", body={"action": "login"}, Origin="https://untrusted.invalid")
        challenge = self.call(opts, 200, "POST", body={"action": "register"}, Origin=origin)
        self.assertEqual(challenge["publicKey"]["rp"]["id"], "localhost")
        self.assertEqual(challenge["publicKey"]["authenticatorSelection"]["userVerification"], "required")
        proof = {"credential": {}, "ticket": challenge["ticket"]}
        for _ in range(2):
            self.call("/api/auth/verify", 401, "POST", body=proof, Origin=origin)
        self.call("/api/auth/logout", 401, "POST", body={})
        self.call("/v2/api/history/1", 403, "DELETE", self.owner)
        self.call("/v2/api/retention-plans", 403, "POST", self.owner, {"employee_number": 1})
        self.call("/v2/api/history", 401, token="session_" + secrets.token_hex(32))
        self.assertEqual(self.call("/v2/api/history", token=self.owner)["total"], 1)
        self.assertEqual(self.call("/")["record_api"], 2)
        for path in ("/v2/api/history/", "/v2/api/retention-plans/"):
            self.call(path + "99999999999999999999", 422, "DELETE", "demo_" + secrets.token_hex(32))
        self.call("/api/history", 413, "POST", body={"x": "x" * 66000})

    def test_input_contract(self):
        data = self.call("/api/simulator/employee/1")["employee_data"]
        for change in ({"Age": 0}, {"MonthlyIncome": 10**80}, {"JobSatisfaction": True}, {"YearsAtCompany": 100},
                       {"DistanceFromHome": 0}, {"MonthlyIncome": -1}, {"OverTime": "invalid"}):
            error = self.call("/api/predict", 422, "POST", body=data | change)
            self.assertTrue(all("input" not in entry for entry in error["detail"]))
        self.call("/api/simulator/run", 400, "POST", body={"employee_number": 1, "changes": {"Age": 42}})
        self.call("/api/simulator/run", 422, "POST", body={"employee_number": 1, "changes": {"JobSatisfaction": 5}})
        self.call("/api/insights/employee/99999", 404)
        self.call("/api/analytics?department=Unknown", 404)
        self.call("/api/simulator/run", 422, "POST", body={"employee_number": True})
        self.call("/api/retention-plans", 422, "POST", "demo_" + secrets.token_hex(32), {"employee_number": True})


if __name__ == "__main__":
    unittest.main()

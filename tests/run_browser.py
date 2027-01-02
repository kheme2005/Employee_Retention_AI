"""Run Chrome against a temporary copy of the API and the built frontend."""
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request


def run():
    root = Path(__file__).resolve().parents[1]
    dist = root / "frontend/dist"
    if not (dist / "index.html").exists():
        raise RuntimeError("Build the frontend first.")
    with tempfile.TemporaryDirectory() as folder:
        tmp = Path(folder)
        for path in [*root.glob("backend/*.py"), root / "src/employee_features.py",
                     root / "models/best_model_react.pkl", root / "reports/react_model_comparison.csv", root / "data/processed/feature_engineered_data.csv"]:
            target = tmp / path.relative_to(root)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)
        # Only this disposable API can write to the local synthetic mailbox.
        mail_fixture = os.getenv("FLOW") == "email"
        fixture = (
            "from backend import accounts\nfrom pathlib import Path\n"
            "accounts.auth_mail.provider=lambda config:'fixture'\n"
            "accounts.auth_mail.permitted=lambda recipient,config:recipient.endswith('@example.org')\n"
            "def intercept(recipient,purpose,code=''):\n"
            "    assert recipient.endswith('@example.org')\n"
            "    Path(purpose+'.mail').write_text(code)\n"
            "    return True\n"
            "accounts.auth_mail.deliver=intercept\n" if mail_fixture else ""
        )
        if os.getenv("FLOW") == "google":
            fixture = (
                "from backend import accounts\n"
                "accounts.google_client=lambda:'123-fixture.apps.googleusercontent.com'\n"
                "def simulate(proof, client):\n"
                "    assert proof.credential.get_secret_value() == 'fixture-' + proof.nonce\n"
                "    return 'temporary-google-subject', 'test@example.org'\n"
                "accounts.google_identity=simulate\n"
            )
        if os.getenv("FLOW") == "polish":
            shutil.copyfile(root / "tests/polish_fixture.py", tmp / "polish_fixture.py")
            fixture = "from polish_fixture import populate\npopulate(app)\n"
        (tmp / "web.py").write_text(
            "from backend.main import app\nfrom fastapi.staticfiles import StaticFiles\n"
            + fixture + f"app.mount('/', StaticFiles(directory={str(dist)!r}, html=True))\n", encoding="utf8")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        origin = f"http://localhost:{port}"
        env = dict(os.environ, DATABASE_URL="", PYTHONPATH=folder, FRONTEND_URL=origin,
                   RETAINAI_LEGACY_KEY="", RENDER="", GOOGLE_CLIENT_ID="", SMTP_HOST="",
                   RETAINAI_LOCAL_AUTH="", BREVO_API_KEY="", RETAINAI_TEST_EMAIL="",
                   TEST_MAILBOX=folder if mail_fixture else "")
        server = subprocess.Popen(
            [sys.executable, "-B", "-m", "uvicorn", "web:app", "--host", "127.0.0.1",
             "--port", str(port), "--no-access-log"], cwd=tmp, env=env)
        try:
            for _ in range(150):
                if server.poll() is not None:
                    raise RuntimeError("Test API exited")
                try:
                    urllib.request.urlopen(f"http://127.0.0.1:{port}/openapi.json", timeout=1).close()
                    break
                except OSError:
                    time.sleep(.25)
            else:
                raise RuntimeError("Test API did not start")
            capture = env.get("CAPTURE")
            script = ("review.cjs" if capture in {"assets","review"} else
                      "visual.cjs" if capture else "browser_check.cjs")
            if env.get("FLOW") == "polish":
                script = "polish.cjs"
            if env.get("FLOW") in {"recovery", "private", "maintenance"}:
                script = env["FLOW"] + ".cjs"
            subprocess.run(["node", root / "tests" / script, origin], check=True, env=env)
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == "__main__":
    run()

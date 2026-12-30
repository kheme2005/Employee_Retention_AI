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
                     root / "models/best_model_react.pkl", root / "data/processed/feature_engineered_data.csv"]:
            target = tmp / path.relative_to(root)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, target)
        (tmp / "web.py").write_text(
            "from backend.main import app\nfrom fastapi.staticfiles import StaticFiles\n"
            f"app.mount('/', StaticFiles(directory={str(dist)!r}, html=True))\n", encoding="utf8")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        origin = f"http://localhost:{port}"
        env = dict(os.environ, DATABASE_URL="", PYTHONPATH=folder, FRONTEND_URL=origin,
                   RETAINAI_LEGACY_KEY="", RENDER="")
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
            subprocess.run(["node", root / "tests/browser_check.cjs", origin], check=True, env=env)
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == "__main__":
    run()

"""Start only the loopback v1.1 review API with its own persistent local SQLite file."""

import argparse
import os
from pathlib import Path


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--additional", action="store_true",
        help="Use ports 5174 and 8001 with a separate database alongside an earlier review.",
    )
    additional = parser.parse_args().additional
    if any(
        os.getenv(key)
        for key in ("DATABASE_URL", "RENDER", "RETAINAI_DATABASE_URL",
                    "RETAINAI_V11_DATABASE_URL", "RETAINAI_LEGACY_KEY")
    ):
        raise SystemExit("Remove hosted database and legacy recovery settings from this local terminal.")
    os.environ["FRONTEND_URL"] = "http://localhost:5174" if additional else "http://localhost:5173"
    if additional:
        os.environ["RETAINAI_LOCAL_AUTH"] = "1"
    from backend import database
    import uvicorn

    if database.USE_POSTGRES:
        raise SystemExit("Preview needs isolated SQLite.")
    directory = Path(__file__).resolve().parents[1] / "test-results" / "preview"
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / ("v11-additional.sqlite3" if additional else "v11-review.sqlite3")
    if (
        directory.resolve() != directory
        or target.resolve() != target
        or (target.exists() and target.stat().st_nlink != 1)
    ):
        raise SystemExit("Use a dedicated preview directory and file.")
    database.DATABASE_DIR = directory
    database.DATABASE_PATH = target
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8001 if additional else 8000, access_log=False)


if __name__ == "__main__":
    run()

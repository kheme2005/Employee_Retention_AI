"""Additive v1.1 migration. Runs inside the existing storage transaction."""
from backend import upgrade_002

PLAN_FIELDS = {
    "person_id": "TEXT",
    "priority": "TEXT NOT NULL DEFAULT 'Medium'",
    "assignee": "TEXT NOT NULL DEFAULT ''",
    "follow_up": "TEXT",
    "checked": "TEXT NOT NULL DEFAULT '[]'",
    "archived": "INTEGER NOT NULL DEFAULT 0",
}
HISTORY_FIELDS = {
    "medium_threshold": "INTEGER",
    "person_id": "TEXT",
    "batch_id": "TEXT",
    "model_version": "TEXT",
    "benchmark_number": "INTEGER",
}


def upgrade(db):
    for table, fields in [("retention_plans", PLAN_FIELDS), ("prediction_history", HISTORY_FIELDS)]:
        existing = {c[0] for c in db.execute(f"SELECT * FROM {table} WHERE 1=0").description}
        for key, datatype in fields.items():
            if key not in existing:
                db.execute(f"ALTER TABLE {table} ADD COLUMN {key} {datatype}")
        db.execute(f"CREATE INDEX IF NOT EXISTS {table}_person ON {table}(workspace_id, person_id)")
    db.execute("""CREATE TABLE IF NOT EXISTS login_sessions (
        digest TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES passkeys(workspace_id),
        expires BIGINT NOT NULL, origin TEXT NOT NULL)""")
    db.execute("CREATE INDEX IF NOT EXISTS session_expiry ON login_sessions(expires)")
    db.execute("""CREATE TABLE IF NOT EXISTS people (
        id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES passkeys(workspace_id),
        number TEXT NOT NULL, normalized TEXT NOT NULL, name TEXT NOT NULL,
        employee_data TEXT NOT NULL, actual TEXT, archived INTEGER NOT NULL DEFAULT 0,
        score_data TEXT, updated TEXT NOT NULL, UNIQUE(workspace_id, normalized),
        UNIQUE(workspace_id,id))""")
    db.execute("CREATE INDEX IF NOT EXISTS roster ON people(workspace_id, archived, id)")
    for table in ("imports", "batches", "scenarios", "outcomes"):
        link = ""
        if table == "outcomes":
            link = ", plan_id BIGINT NOT NULL REFERENCES retention_plans(id) ON DELETE RESTRICT"
        db.execute(f"""CREATE TABLE IF NOT EXISTS {table} (
            id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, created TEXT NOT NULL, payload TEXT NOT NULL
            {link})""")
        db.execute(f"CREATE INDEX IF NOT EXISTS {table}_owner ON {table}(workspace_id, created)")
    db.execute("""CREATE TABLE IF NOT EXISTS preferences (
        workspace_id TEXT PRIMARY KEY, label TEXT NOT NULL, seen TEXT)""")
    upgrade_002.upgrade(db)
    verify(db)


def verify(db):
    upgrade_002.verify(db)
    for table, names in [
        ("retention_plans", PLAN_FIELDS),
        ("prediction_history", HISTORY_FIELDS),
        ("people", ["id", "workspace_id", "normalized", "score_data", "employee_data", "updated"]),
        ("login_sessions", ["digest", "workspace_id", "origin", "expires"]),
        ("preferences", ["workspace_id", "label", "seen"]),
    ]:
        db.execute(f"SELECT {','.join(names)} FROM {table} WHERE 1=0")
    for table in ("imports", "batches", "scenarios", "outcomes"):
        db.execute(f"SELECT id, workspace_id, created, payload FROM {table} WHERE 1=0")
    db.execute("SELECT plan_id FROM outcomes WHERE 1=0")

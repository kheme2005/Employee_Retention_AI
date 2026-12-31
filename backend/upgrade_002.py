"""002: separate account identities from optional passkey credentials."""

import sqlite3


def upgrade(db):
    db.execute("CREATE TABLE IF NOT EXISTS retainai_migrations (version INTEGER PRIMARY KEY)")
    db.execute("""CREATE TABLE IF NOT EXISTS accounts (
        workspace_id TEXT PRIMARY KEY, email TEXT UNIQUE, password_hash TEXT,
        google_subject TEXT UNIQUE, CHECK(password_hash IS NULL OR email IS NOT NULL))""")
    db.execute("""INSERT INTO accounts(workspace_id) SELECT workspace_id FROM passkeys
        WHERE 1=1 ON CONFLICT(workspace_id) DO NOTHING""")
    if db.execute("SELECT version FROM retainai_migrations WHERE version=2").fetchone():
        return
    # Only the two existing foreign keys change. Preserve all columns and both indexes.
    for table in ("people", "login_sessions"):
        if isinstance(db, sqlite3.Connection):
            sql = db.execute(
                "SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)
            ).fetchone()[0]
            if "REFERENCES passkeys(workspace_id)" not in sql:
                raise RuntimeError("Unexpected workspace reference")
            creation = sql.replace(
                "REFERENCES passkeys(workspace_id)", "REFERENCES accounts(workspace_id)"
            )
            indexes = db.execute(
                "SELECT sql FROM sqlite_master WHERE type='index' AND tbl_name=? AND sql IS NOT NULL",
                (table,),
            ).fetchall()
            db.execute(f"ALTER TABLE {table} RENAME TO prior_{table}")
            db.execute(creation)
            db.execute(f"INSERT INTO {table} SELECT * FROM prior_{table}")
            db.execute(f"DROP TABLE prior_{table}")
            for index in indexes:
                db.execute(index[0])
        else:
            db.execute(f"ALTER TABLE {table} DROP CONSTRAINT {table}_workspace_id_fkey")
            db.execute(
                f"ALTER TABLE {table} ADD FOREIGN KEY(workspace_id) REFERENCES accounts(workspace_id)"
            )
    db.execute("""CREATE TABLE email_challenges (
        email TEXT NOT NULL, purpose TEXT NOT NULL, workspace_id TEXT NOT NULL,
        digest TEXT NOT NULL, expires BIGINT NOT NULL, PRIMARY KEY(email,purpose,workspace_id))""")
    db.execute("""CREATE TABLE risk_policy (
        workspace_id TEXT PRIMARY KEY, medium INTEGER NOT NULL, high INTEGER NOT NULL,
        CHECK(medium>0 AND medium<high AND high<100))""")
    db.execute("""CREATE TABLE activity (
        id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, created TEXT NOT NULL,
        category TEXT NOT NULL, action TEXT NOT NULL, quantity INTEGER NOT NULL,
        headcount INTEGER, outcome TEXT)""")
    db.execute("CREATE INDEX activity_owner ON activity(workspace_id,created,id)")
    db.execute("INSERT INTO retainai_migrations(version) VALUES(2)")


def verify(db):
    if not db.execute("SELECT version FROM retainai_migrations WHERE version=2").fetchone():
        raise RuntimeError("Apply migration 002")
    db.execute("SELECT workspace_id,email,password_hash,google_subject FROM accounts WHERE 1=0")
    db.execute("SELECT email,purpose,workspace_id,digest,expires FROM email_challenges WHERE 1=0")
    db.execute("SELECT medium,high FROM risk_policy WHERE 1=0")
    db.execute("SELECT workspace_id,category,action,quantity,headcount,outcome FROM activity WHERE 1=0")
    db.execute("SELECT medium_threshold FROM prediction_history WHERE 1=0")

"""Log fixed event descriptions in the same transaction as the change."""

from contextlib import closing
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import APIRouter, Query, HTTPException
from backend.access import Workspace
from backend.database import get_connection, placeholder

router = APIRouter(prefix="/api/work", tags=["Workspace activity"])


def sql(db, query, *args):
    return db.execute(query.replace("?", placeholder()), args)


def log(db, owner, category, action, quantity=1, *, snapshot=False, outcome=None):
    count = None
    if snapshot:
        count = sql(
            db, "SELECT COUNT(*) AS n FROM people WHERE workspace_id=? AND archived=0", owner
        ).fetchone()["n"]
    sql(
        db,
        "INSERT INTO activity VALUES (?,?,?,?,?,?,?,?)",
        str(uuid4()),
        owner,
        datetime.now(timezone.utc).isoformat(),
        category,
        action,
        quantity,
        count,
        outcome,
    )


@router.get("/activity")
def feed(
    owner: Workspace,
    search: str = Query("", max_length=90),
    category: str = Query("", max_length=32),
    page: int = Query(1, ge=1, le=100000),
):
    if owner == "legacy":
        raise HTTPException(403, "Recovery is limited to historical records.")
    where = " WHERE workspace_id=? AND LOWER(action) LIKE ?"
    values = [owner, "%" + search.strip().lower() + "%"]
    if category:
        where += " AND category=?"
        values.append(category)
    with closing(get_connection()) as db:
        total = sql(db, "SELECT COUNT(*) AS n FROM activity" + where, *values).fetchone()["n"]
        rows = sql(
            db,
            "SELECT id,created,category,action,quantity FROM activity"
            + where
            + " ORDER BY created DESC,id DESC LIMIT 15 OFFSET ?",
            *values,
            (page - 1) * 15,
        )
        return dict(total=total, events=[dict(r) for r in rows])


@router.get("/trends")
def trends(owner: Workspace):
    if owner == "legacy":
        raise HTTPException(403, "Recovery is limited to historical records.")
    with closing(get_connection()) as db:
        # Daily closing counts only on dates when a snapshot was captured.
        counts = sql(
            db,
            """SELECT day,headcount FROM (
          SELECT substr(created,1,10) AS day, headcount,
          ROW_NUMBER() OVER(PARTITION BY substr(created,1,10) ORDER BY created DESC,id DESC) AS rank
          FROM activity WHERE workspace_id=? AND headcount IS NOT NULL) x WHERE rank=1 ORDER BY day""",
            owner,
        )
        risk = sql(
            db,
            """SELECT substr(created_at,1,10) AS day,risk_category,COUNT(*) AS n
          FROM prediction_history WHERE workspace_id=? AND substr(created_at,5,1)='-'
          GROUP BY substr(created_at,1,10),risk_category ORDER BY day""",
            owner,
        )
        actions = sql(
            db,
            """SELECT substr(created,1,10) AS day,category,outcome,SUM(quantity) AS n
          FROM activity WHERE workspace_id=? AND category IN ('Plans','Outcomes')
          GROUP BY substr(created,1,10),category,outcome ORDER BY day""",
            owner,
        )
        return dict(
            counts=[dict(r) for r in counts],
            risk=[dict(r) for r in risk],
            actions=[dict(r) for r in actions],
        )

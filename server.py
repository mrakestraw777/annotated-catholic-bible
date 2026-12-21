import json
import sqlite3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).parent.resolve()
DB_PATH = ROOT / "data" / "bible.db"
JSON_EXPORT_PATH = ROOT / "data" / "annotations.json"


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS annotations (
                id TEXT PRIMARY KEY,
                canonical_id INTEGER NOT NULL,
                source TEXT NOT NULL DEFAULT 'Personal',
                selected_text TEXT NOT NULL,
                expanded_gloss TEXT DEFAULT '',
                commentary TEXT DEFAULT '',
                meta_notes TEXT DEFAULT '',
                cross_refs TEXT DEFAULT '[]'
            )
            """
        )
        count = conn.execute("SELECT COUNT(*) FROM annotations").fetchone()[0]
        if count == 0 and JSON_EXPORT_PATH.exists():
            seed = json.loads(JSON_EXPORT_PATH.read_text(encoding="utf-8"))
            for a in seed:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO annotations
                    (id, canonical_id, source, selected_text, expanded_gloss, commentary, meta_notes, cross_refs)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        a["id"],
                        int(a["canonical_id"]),
                        a.get("source", "Personal"),
                        a["selected_text"],
                        a.get("expanded_gloss", ""),
                        a.get("commentary", ""),
                        a.get("meta_notes", ""),
                        json.dumps(a.get("cross_refs", []), ensure_ascii=False),
                    ),
                )
        conn.commit()


def fetch_all_annotations():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM annotations ORDER BY canonical_id ASC, id ASC"
        ).fetchall()
    result = []
    for r in rows:
        result.append(
            {
                "id": r["id"],
                "canonical_id": r["canonical_id"],
                "source": r["source"],
                "selected_text": r["selected_text"],
                "expanded_gloss": r["expanded_gloss"],
                "commentary": r["commentary"],
                "meta_notes": r["meta_notes"],
                "cross_refs": json.loads(r["cross_refs"] or "[]"),
            }
        )
    return result


def export_json_snapshot():
    data = fetch_all_annotations()
    JSON_EXPORT_PATH.write_text(
        json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return data


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def _send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", 0))
        return json.loads(self.rfile.read(length).decode("utf-8")) if length else {}

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/annotations":
            self._send_json(200, fetch_all_annotations())
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/annotations":
            data = self._read_json()
            ann_id = data.get("id") or f"ann-{int(__import__('time').time() * 1000)}"
            with get_conn() as conn:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO annotations
                    (id, canonical_id, source, selected_text, expanded_gloss, commentary, meta_notes, cross_refs)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        ann_id,
                        int(data["canonical_id"]),
                        data.get("source", "Personal").strip() or "Personal",
                        data.get("selected_text", "").strip(),
                        data.get("expanded_gloss", "").strip(),
                        data.get("commentary", "").strip(),
                        data.get("meta_notes", "").strip(),
                        json.dumps(data.get("cross_refs", []), ensure_ascii=False),
                    ),
                )
                conn.commit()
            updated = export_json_snapshot()
            self._send_json(200, {"ok": True, "id": ann_id, "annotations": updated})
            return
        self._send_json(404, {"error": "Not found"})

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/annotations/"):
            ann_id = parsed.path.split("/")[-1]
            with get_conn() as conn:
                conn.execute("DELETE FROM annotations WHERE id = ?", (ann_id,))
                conn.commit()
            updated = export_json_snapshot()
            self._send_json(200, {"ok": True, "annotations": updated})
            return
        self._send_json(404, {"error": "Not found"})


if __name__ == "__main__":
    init_db()
    export_json_snapshot()
    port = 8000
    print(f"Serving Annotated Catholic Bible (SQLite) at http://localhost:{port}")
    ThreadingHTTPServer(("127.0.0.1", port), AppHandler).serve_forever()

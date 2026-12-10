#!/usr/bin/env python3
"""
Lightweight, zero-dependency MoPet Character Pack & Redeem Code Server.
Runs on 127.0.0.1:8788 behind Nginx (/mopet/api/).
Stores codes and device activations in SQLite (max_devices default = 2).
Private character packs live in DATA_DIR/packs/<pack_id>/pack.json (never publicly browsable).
"""
import datetime
import json
import os
import sqlite3
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DATA_DIR = os.environ.get("MOPET_DATA_DIR", "/var/www/mopet-api/data")
DB_PATH = os.path.join(DATA_DIR, "mopet.db")
PACKS_DIR = os.path.join(DATA_DIR, "packs")
PORT = int(os.environ.get("MOPET_API_PORT", "8788"))


def init_db():
    os.makedirs(PACKS_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS codes (
            code TEXT PRIMARY KEY,
            pack_id TEXT NOT NULL,
            client_name TEXT DEFAULT '',
            max_devices INTEGER NOT NULL DEFAULT 2,
            status TEXT NOT NULL DEFAULT 'active',
            created_at TEXT NOT NULL,
            notes TEXT DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS activations (
            code TEXT NOT NULL,
            device_id TEXT NOT NULL,
            device_name TEXT DEFAULT '',
            activated_at TEXT NOT NULL,
            last_seen_at TEXT NOT NULL,
            PRIMARY KEY (code, device_id)
        );
        """
    )
    conn.commit()
    conn.close()


def now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        sys.stdout.write(f"[{now_iso()}] {self.address_string()} {fmt % args}\n")
        sys.stdout.flush()

    def _send_json(self, status: int, payload: dict):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = self.path.split("?", 1)[0].rstrip("/")
        if path.endswith("/health"):
            self._send_json(200, {"ok": True, "service": "mopet-pack-api"})
            return
        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self):
        path = self.path.split("?", 1)[0].rstrip("/")
        if not path.endswith("/redeem"):
            self._send_json(404, {"ok": False, "error": "Not found"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 65536:
                self._send_json(400, {"ok": False, "error": "请求参数异常"})
                return
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            self._send_json(400, {"ok": False, "error": "JSON 格式错误"})
            return

        code = str(body.get("code", "")).strip().upper()
        device_id = str(body.get("deviceId", "")).strip()
        device_name = str(body.get("deviceName", "")).strip()[:80]

        if not code or len(code) < 4:
            self._send_json(400, {"ok": False, "error": "请输入正确的兑换码"})
            return
        if not device_id or len(device_id) < 8:
            self._send_json(400, {"ok": False, "error": "设备标识无效，请重启软件重试"})
            return

        conn = get_db()
        try:
            row = conn.execute("SELECT * FROM codes WHERE code = ?", (code,)).fetchone()
            if not row:
                self._send_json(404, {"ok": False, "error": "兑换码不存在，请核对后重试"})
                return
            if row["status"] != "active":
                self._send_json(403, {"ok": False, "error": "该兑换码已停用，请联系作者 Ethan"})
                return

            pack_id = row["pack_id"]
            max_devices = int(row["max_devices"])
            client_name = row["client_name"] or pack_id

            existing = conn.execute(
                "SELECT 1 FROM activations WHERE code = ? AND device_id = ?",
                (code, device_id),
            ).fetchone()

            ts = now_iso()
            if existing:
                conn.execute(
                    "UPDATE activations SET last_seen_at = ?, device_name = ? WHERE code = ? AND device_id = ?",
                    (ts, device_name, code, device_id),
                )
                conn.commit()
            else:
                used = conn.execute(
                    "SELECT COUNT(*) AS cnt FROM activations WHERE code = ?",
                    (code,),
                ).fetchone()["cnt"]
                if used >= max_devices:
                    self._send_json(
                        403,
                        {
                            "ok": False,
                            "error": f"该兑换码已绑定 {used}/{max_devices} 台电脑，达到设备上限。如需换绑新电脑请联系作者 Ethan~",
                        },
                    )
                    return
                conn.execute(
                    "INSERT INTO activations (code, device_id, device_name, activated_at, last_seen_at) VALUES (?, ?, ?, ?, ?)",
                    (code, device_id, device_name, ts, ts),
                )
                conn.commit()

            used_now = conn.execute(
                "SELECT COUNT(*) AS cnt FROM activations WHERE code = ?",
                (code,),
            ).fetchone()["cnt"]
        finally:
            conn.close()

        pack_path = os.path.join(PACKS_DIR, pack_id, "pack.json")
        if not os.path.isfile(pack_path):
            self._send_json(500, {"ok": False, "error": "形象素材包尚未准备就绪，请联系作者"})
            return

        with open(pack_path, "r", encoding="utf-8") as fp:
            pack_data = json.load(fp)

        self._send_json(
            200,
            {
                "ok": True,
                "code": code,
                "packId": pack_id,
                "clientName": client_name,
                "usedDevices": used_now,
                "maxDevices": max_devices,
                "pack": pack_data,
            },
        )


def main():
    init_db()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    print(f"MoPet Pack API listening on http://127.0.0.1:{PORT} (db={DB_PATH})", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
